import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAdminInvitationOrchestration, consumeAdministrativeInvitationDispatch, invitationBinding, parseInvitationReceipt } from '../server/cms/adminInvitationOrchestration.ts';
import type { InvitationDependencies, InvitationAttempt, InvitationWrite, InvitationReceipt, AdministrativeInvitationDispatch } from '../server/cms/adminInvitationOrchestration.ts';
import { createPostgresAdminInvitationPersistence, INVITATION_RUNTIME_ROLE } from '../server/cms/postgresAdminInvitationPersistence.ts';
import type { PostgresSession, PostgresResult } from '../server/als/postgresRevocation.ts';
const actor='11111111-1111-4111-8111-111111111111', regId='22222222-2222-4222-8222-222222222222', uid='33333333-3333-4333-8333-333333333333';
const id=(n:number)=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const registration={registrationId:regId,originActorUserId:actor,email:'New+tag@Example.invalid',displayName:'Ana Maria',intendedRole:'student' as const};
const input={command:'invite',registrationId:regId};
const account={userId:actor,role:'administrator' as const,status:'active' as const};
const clone=<T>(x:T):T=>structuredClone(x);
function model() {
  let current:InvitationAttempt|null=null, count=0, dispatchCount=0;
  const writes:InvitationWrite[]=[];
  const receipt=(w:InvitationWrite):InvitationReceipt=>clone({action:w.action,actorUserId:w.actorUserId,registration,current});
  // Synthetic atomic persistence model, NOT evidence of PostgreSQL locks/ACLs.
  const persist:InvitationDependencies['persist']=async w=>{
    writes.push(w);
    if(w.registrationId!==regId)return {kind:'rejected',rollback:'confirmed',reason:'not-found'};
    if(w.actorUserId!==actor)return {kind:'rejected',rollback:'confirmed',reason:'unauthorized'};
    if(w.action==='reserve') {
      if((current?.attemptId??null)!==w.previousAttemptId||current&&!['failed','expired'].includes(current.state))return {kind:'rejected',rollback:'confirmed',reason:'conflict'};
      current={registrationId:regId,email:registration.email,intendedRole:registration.intendedRole,actorUserId:actor,attemptId:w.attemptId!,version:(current?.version??0)+1,state:'processing',authUserId:current?.authUserId??null};
    } else if(w.action!=='inspect') {
      if(!current||current.attemptId!==w.attemptId||current.version!==w.version)return {kind:'rejected',rollback:'confirmed',reason:'conflict'};
      current={...current,state:w.observation!.kind,authUserId:w.observation!.authUserId};
    }
    return {kind:'committed',receipt:receipt(w)};
  };
  const deps:InvitationDependencies={deadlineMs:500,currentAccount:{query:async()=>({kind:'current',account})},persist,newAttemptId:()=>id(++count),
    inspectIdentity:async (r,owned)=>({registrationId:r.registrationId,email:r.email,kind:owned?'owned':'absent',authUserId:owned}),
    external:{execute:async(d,s)=>{assert.ok(consumeAdministrativeInvitationDispatch(d,s));dispatchCount++;return {synthetic:true};}},
    evidence:async(p,a)=>({binding:invitationBinding(a),outcome:{kind:p==='expire'?'expired':'confirmed',authUserId:a.authUserId??uid}}),
  };
  return {deps,writes,get:()=>clone(current),set:(a:InvitationAttempt|null)=>{current=clone(a);},dispatches:()=>dispatchCount,receipt};
}
function runner(m:ReturnType<typeof model>, overrides:Partial<InvitationDependencies>={}) {return createAdminInvitationOrchestration({...m.deps,...overrides});}
for(const role of ['student','administrator'] as const)test(`${role} invitation commits reservation before external and receipt before confirmed`,async()=>{
  const m=model();const inspect=m.deps.persist;
  const p=async(w:InvitationWrite,s:AbortSignal)=>{const result=await inspect(w,s);if(result.kind==='committed')return {...result,receipt:{...result.receipt as InvitationReceipt,registration:{...registration,intendedRole:role},current:m.get()?{...m.get(),intendedRole:role}:null}};return result;};
  const r=await runner(m,{persist:p}).execute([],input);
  assert.equal(r.kind,'confirmed');assert.deepEqual(m.writes.map(w=>w.action),['inspect','reserve','record']);assert.equal(m.dispatches(),1);
  assert.equal(m.get()?.state,'confirmed');assert.ok(!('status' in m.get()!));
});
test('default stays unavailable; unknown/client authority/proof fields rejected',async()=>{
  assert.deepEqual(await createAdminInvitationOrchestration().execute([],input),{kind:'unavailable'});
  for(const patch of [{actorUserId:actor},{proof:uid},{registrationId:'bad'},{command:'activate'},{authUserId:uid}])assert.equal((await runner(model()).execute([],{...input,...patch})).kind,'invalid-data');
});
for(const auth of [{kind:'forbidden'},{kind:'unauthenticated'},{kind:'unavailable'},...['student','pending','disabled','inconsistent'].map(kind=>({kind:'current',account:kind==='student'?{...account,role:'student'}:kind==='inconsistent'?{...account,userId:'bad'}:{...account,status:kind==='pending'?'pending_invitation':'disabled'}}))])test(`ineligible executor ${JSON.stringify(auth)}`,async()=>{
  const m=model();assert.notEqual((await runner(m,{currentAccount:{query:async()=>auth} as InvitationDependencies['currentAccount']}).execute([],input)).kind,'confirmed');assert.equal(m.writes.length,0);assert.equal(m.dispatches(),0);
});
test('unknown registration, incompatible snapshot and transaction authority refusal never dispatch',async()=>{
  const m=model();assert.equal((await runner(m).execute([],{...input,registrationId:uid})).kind,'not-found');
  const p=m.deps.persist;
  assert.equal((await runner(m,{persist:async(w,s)=>{const r=await p(w,s);return r.kind==='committed'?{...r,receipt:{...r.receipt as InvitationReceipt,actorUserId:uid}}:r;}}).execute([],input)).kind,'unavailable');
  assert.equal((await runner(m,{persist:async()=>({kind:'rejected',rollback:'confirmed',reason:'unauthorized'})}).execute([],input)).kind,'unauthorized');assert.equal(m.dispatches(),0);
});
for(const kind of ['preexisting','inconclusive','failed'])test(`identity lookup ${kind} never grants dispatch`,async()=>{
  const m=model();const result=await runner(m,{inspectIdentity:async r=>({registrationId:r.registrationId,email:r.email,kind,authUserId:null})}).execute([],input);
  assert.equal(result.kind,kind==='preexisting'?'auth-reconciliation-required':'unavailable');assert.equal(m.dispatches(),0);assert.equal(m.get(),null);
});
for(const outcome of [{kind:'failed',authUserId:null},{kind:'partial',authUserId:uid},{kind:'uncertain',authUserId:null},{kind:'blocked',authUserId:null}] as const)test(`qualified external ${outcome.kind} persists without implicit retry`,async()=>{
  const m=model();const result=await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome})}).execute([],input);
  assert.equal(result.kind,outcome.kind);assert.equal(m.get()?.state,outcome.kind);assert.equal(m.dispatches(),1);
});
test('identity created concurrently/by someone else is blocked; matching email/SDK result is not proof',async()=>{
  const m=model();const r=await runner(m,{external:{execute:async(d,s)=>{assert.ok(consumeAdministrativeInvitationDispatch(d,s));return {user:{id:uid,email:registration.email}};}},evidence:async()=>null}).execute([],input);
  assert.equal(r.kind,'uncertain');assert.equal(m.get()?.authUserId,null);
});
for(const patch of [{attemptId:id(99)},{version:77},{actorUserId:uid},{registrationId:uid},{email:'other@example.invalid'},{intendedRole:'administrator'}])test(`old/incompatible evidence ${JSON.stringify(patch)} stays uncertain`,async()=>{
  const m=model();const r=await runner(m,{evidence:async(_p,a)=>({binding:{...invitationBinding(a),...patch},outcome:{kind:'confirmed',authUserId:uid}})}).execute([],input);
  assert.equal(r.kind,'uncertain');assert.equal(m.get()?.authUserId,null);
});
test('concurrent callers have only one synthetic durable dispatch owner',async()=>{
  const m=model(),r=runner(m);const out=await Promise.all([r.execute([],input),r.execute([],input)]);
  assert.equal(out.filter(x=>x.kind==='confirmed').length,1);assert.equal(m.dispatches(),1);
});
test('lost reservation ACK and interruption after reservation leave processing blocked',async()=>{
  const m=model(),p=m.deps.persist;
  const r=await runner(m,{persist:async(w,s)=>{const out=await p(w,s);return w.action==='reserve'?{kind:'uncertain'}:out;}}).execute([],input);
  assert.equal(r.kind,'uncertain');assert.equal(m.get()?.state,'processing');assert.equal(m.dispatches(),0);
  assert.equal((await runner(m).execute([],input)).kind,'reconciliation-required');assert.equal(m.dispatches(),0);
});
test('timeout after external dispatch leaves processing; no late local confirmation or automatic retry',async()=>{
  const m=model();const r=await runner(m,{deadlineMs:25,external:{execute:async(d,s)=>{assert.ok(consumeAdministrativeInvitationDispatch(d,s));return new Promise(()=>{});}}}).execute([],input);
  assert.equal(r.kind,'uncertain');assert.equal(m.get()?.state,'processing');assert.equal(m.writes.length,2);
});
test('external exception records uncertain, not known failure',async()=>{
  const m=model();assert.equal((await runner(m,{external:{execute:async()=>{throw Error('lost response');}}}).execute([],input)).kind,'uncertain');assert.equal(m.get()?.state,'uncertain');
});
test('external success with local save failure or incompatible receipt cannot confirm',async()=>{
  for(const invalid of [false,true]) {
    const m=model(),p=m.deps.persist;
    const r=await runner(m,{persist:async(w,s)=>{if(w.action==='record'&&!invalid)return {kind:'uncertain'};const out=await p(w,s);return w.action==='record'&&out.kind==='committed'?{...out,receipt:{...out.receipt as InvitationReceipt,actorUserId:uid}}:out;}}).execute([],input);
    assert.equal(r.kind,'uncertain');assert.equal(m.dispatches(),1);
  }
});
test('proof of expiry enables a fresh authorized resend on the retained identity',async()=>{
  const m=model(),r=runner(m);assert.equal((await r.execute([],input)).kind,'confirmed');
  assert.equal((await r.execute([],{...input,command:'resend'})).kind,'reconciliation-required');
  assert.equal((await r.execute([],{...input,command:'expire'})).kind,'expired');
  assert.equal((await r.execute([],{...input,command:'resend'})).kind,'confirmed');
  assert.equal(m.get()?.version,2);assert.equal(m.get()?.authUserId,uid);assert.equal(m.dispatches(),2);
});
test('no local-clock expiry or unproven reconciliation can free an attempt',async()=>{
  const m=model(),r=runner(m);await r.execute([],input);
  assert.equal((await runner(m,{evidence:async()=>null}).execute([],{...input,command:'expire'})).kind,'reconciliation-required');assert.equal(m.get()?.state,'confirmed');
  m.set({...m.get()!,state:'uncertain',authUserId:null});
  assert.equal((await runner(m,{evidence:async()=>null}).execute([],{...input,command:'reconcile'})).kind,'reconciliation-required');
  assert.equal((await r.execute([],{...input,command:'resend'})).kind,'reconciliation-required');
});
test('qualified terminal no-effect reconciliation permits explicit admin retry, never automatic',async()=>{
  const m=model(),r=runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:'uncertain',authUserId:null}})});await r.execute([],input);
  assert.equal((await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:'failed',authUserId:null}})}).execute([],{...input,command:'reconcile'})).kind,'failed');
  assert.equal(m.dispatches(),1);assert.equal((await runner(m).execute([],{...input,command:'resend'})).kind,'confirmed');assert.equal(m.get()?.version,2);
});
test('partial identity cannot be replaced or erased by reconciliation',async()=>{
  const m=model();await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:'partial',authUserId:uid}})}).execute([],input);
  for(const o of [{kind:'failed',authUserId:null},{kind:'confirmed',authUserId:actor}])assert.equal((await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:o})}).execute([],{...input,command:'reconcile'})).kind,'reconciliation-required');
  assert.equal(m.get()?.state,'partial');
});
test('dispatch is one-shot, exact-signal bound and cannot be fabricated',async()=>{
  assert.equal(consumeAdministrativeInvitationDispatch({},new AbortController().signal),null);
  const m=model();let cap:AdministrativeInvitationDispatch|undefined;
  const result=await runner(m,{external:{execute:async(d,s)=>{cap=d;assert.equal(consumeAdministrativeInvitationDispatch(d,new AbortController().signal),null);assert.ok(consumeAdministrativeInvitationDispatch(d,s));assert.equal(consumeAdministrativeInvitationDispatch(d,s),null);return {};}}}).execute([],input);
  assert.equal(result.kind,'confirmed');assert.equal(consumeAdministrativeInvitationDispatch(cap,new AbortController().signal),null);
});
test('unconsumed capability cannot produce confirmed result',async()=>{
  const m=model();assert.equal((await runner(m,{external:{execute:async()=>({})}}).execute([],input)).kind,'uncertain');
});
test('static SQL only coordinates history; never inserts account/Auth, grants or activates revoked account',()=>{
  const sql=readFileSync('supabase/migrations/20261208020000_admin_invitation_orchestration.sql','utf8');
  assert.match(sql,/unique\(registration_id,version\)/);assert.match(sql,/admin_invitation_one_live/);assert.match(sql,/for update nowait/);assert.match(sql,/prior is distinct from prior_id/);
  assert.match(sql,/public.cms_admins,public.accounts in share row exclusive mode nowait/);assert.match(sql,/x.status='active'/);assert.match(sql,/exists\(select 1 from public.accounts where user_id=who\)/);
  assert.doesNotMatch(sql,/\bgrant\s+(?:all|execute|usage|select)|create policy|create role|(?:insert into|update|delete from) (?:auth\.users|public\.accounts|public\.cms_admins)|disable trigger|no force row level security/i);
  for(const f of ['api/cms.ts','server/cms/currentAccountPreview.ts'])assert.doesNotMatch(readFileSync(f,'utf8'),/adminInvitationOrchestration|coordinate_admin_invitation/);
  const service=readFileSync('server/cms/adminInvitationOrchestration.ts','utf8');assert.doesNotMatch(service,/inviteUserByEmail|createUser\(|fetch\(|sendEmail|setPassword/);
});

const wireWrite:InvitationWrite={action:'reserve',registrationId:regId,actorUserId:actor,attemptId:id(1),previousAttemptId:null};
const wireReceipt:InvitationReceipt={action:'reserve',actorUserId:actor,registration,current:{registrationId:regId,email:registration.email,intendedRole:'student',actorUserId:actor,attemptId:id(1),version:1,state:'processing',authUserId:null}};
function wire(fail?:{at:string;code?:string;state?:PostgresResult['transactionStatus']}) {
 const calls:string[]=[];let discarded=0;
 const session:PostgresSession={initialTransactionStatus:'idle',discard:()=>{discarded++;},query:async sql=>{
  calls.push(sql);if(fail&&sql.startsWith(fail.at)&&fail.code)throw Object.assign(Error('synthetic refusal'),{code:fail.code});
  const command=sql.startsWith('BEGIN')?'BEGIN':sql==='COMMIT'?'COMMIT':sql==='ROLLBACK'?'ROLLBACK':'SELECT';
  const transactionStatus=fail&&sql.startsWith(fail.at)&&fail.state?fail.state:sql==='COMMIT'||sql==='ROLLBACK'?'idle':'transaction';
  const rows=sql.includes('AS role, session_user')?[{role:INVITATION_RUNTIME_ROLE,login:INVITATION_RUNTIME_ROLE,database:'postgres',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,rolinherit:false,memberships:false,read_only:false,isolation:'read committed',search_path:'pg_catalog',statement_timeout_ms:100}]:sql.includes('coordinate_admin_invitation')?[{receipt:wireReceipt}]:[];
  return {command,transactionStatus,rows,rowCount:rows.length};
 }};return {session,calls,discarded:()=>discarded};
}
test('adapter requires acknowledged COMMIT before dispatch receipt is available',async()=>{
 const x=wire();const r=await createPostgresAdminInvitationPersistence({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.equal(r.kind,'committed');assert.equal(x.calls.at(-1),'COMMIT');assert.equal(x.discarded(),1);
});
for(const [code,reason] of [['42501','unauthorized'],['55000','unavailable'],['55P03','conflict'],['P0002','not-found'],['23514','conflict']] as const)test(`adapter refusal ${code} requires rollback`,async()=>{
 const x=wire({at:'SELECT cms_private.coordinate_admin_invitation',code});
 const r=await createPostgresAdminInvitationPersistence({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.deepEqual(r,{kind:'rejected',rollback:'confirmed',reason});assert.equal(x.calls.at(-1),'ROLLBACK');
});
for(const fail of [{at:'COMMIT',code:'08006'},{at:'COMMIT',state:'transaction' as const},{at:'SELECT cms_private.coordinate_admin_invitation',code:'23505'}])test(`adapter uncertain acknowledgement ${JSON.stringify(fail)}`,async()=>{
 const x=wire(fail);const r=await createPostgresAdminInvitationPersistence({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.deepEqual(r,{kind:'uncertain'});assert.equal(x.calls.filter(s=>s.includes('coordinate_admin_invitation')).length,1);
});
test('receipt validator snapshots immutable data and rejects mutation/provenance mismatch',()=>{
 const raw=clone(wireReceipt),parsed=parseInvitationReceipt(raw,wireWrite);assert.ok(parsed);assert.ok(Object.isFrozen(parsed.current));
 (raw.current as {email:string}).email='different@example.invalid';assert.equal(parsed.current?.email,registration.email);
 assert.equal(parseInvitationReceipt(raw,wireWrite),null);
});

test('result cannot confirm another persisted actor/registration binding',async()=>{
 const m=model(),persist=m.deps.persist;
 const out=await runner(m,{persist:async(w,s)=>{
  const r=await persist(w,s);if(w.action!=='record'||r.kind!=='committed')return r;
  const receipt=r.receipt as InvitationReceipt;return {...r,receipt:{...receipt,current:{...receipt.current,actorUserId:uid}}};
 }}).execute([],input);assert.equal(out.kind,'uncertain');
});
test('expiry evidence from version one cannot expire version two',async()=>{
 const m=model(),r=runner(m);await r.execute([],input);const first=m.get()!;
 await r.execute([],{...input,command:'expire'});await r.execute([],{...input,command:'resend'});
 const out=await runner(m,{evidence:async()=>({binding:invitationBinding(first),outcome:{kind:'expired',authUserId:uid}})}).execute([],{...input,command:'expire'});
 assert.equal(out.kind,'reconciliation-required');assert.equal(m.get()?.state,'confirmed');assert.equal(m.get()?.version,2);
});
test('known failed resend retains the previously proven identity and requires explicit next action',async()=>{
 const m=model(),r=runner(m);await r.execute([],input);await r.execute([],{...input,command:'expire'});
 const out=await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:'failed',authUserId:a.authUserId}})}).execute([],{...input,command:'resend'});
 assert.equal(out.kind,'failed');assert.equal(m.get()?.authUserId,uid);assert.equal(m.dispatches(),2);
});

test('known partial effect cannot become a no-effect failure even without a known identity',async()=>{
 const m=model();await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:'partial',authUserId:null}})}).execute([],input);
 const result=await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:'failed',authUserId:null}})}).execute([],{...input,command:'reconcile'});
 assert.equal(result.kind,'reconciliation-required');assert.equal(m.get()?.state,'partial');assert.equal(m.dispatches(),1);
});

for(const action of ['inspect','reserve','record','resolve','expire'] as const)test(`L02 22024 during ${action} is scoped to acknowledged transaction refusal`,async()=>{
 const x=wire({at:'SELECT cms_private.coordinate_admin_invitation',code:'22024'});
 const r=await createPostgresAdminInvitationPersistence({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist({...wireWrite,action},new AbortController().signal);
 assert.deepEqual(r,{kind:'terminal-refusal',rollback:'confirmed',currentTransactionEffect:'none'});assert.equal(x.calls.at(-1),'ROLLBACK');
});
test('L02 unexpected 22024 during COMMIT is indeterminate, not no-effect proof',async()=>{const x=wire({at:'COMMIT',code:'22024'});assert.equal((await createPostgresAdminInvitationPersistence({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal)).kind,'uncertain');});
test('L02 invitation inherited session is never rolled back',async()=>{const x=wire();const session={...x.session,initialTransactionStatus:'transaction' as const};assert.equal((await createPostgresAdminInvitationPersistence({connector:{connect:async()=>session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal)).kind,'uncertain');assert.deepEqual(x.calls,[]);});
for(const stage of ['inspect','reserve'] as const)test(`L02 terminal refusal before ${stage} never dispatches`,async()=>{const m=model(),persist=m.deps.persist;assert.equal((await runner(m,{persist:async(w,s)=>w.action===stage?{kind:'terminal-refusal',rollback:'confirmed',currentTransactionEffect:'none'}:persist(w,s)}).execute([],input)).kind,'conflict');assert.equal(m.dispatches(),0);});
for(const outcome of ['confirmed','partial','uncertain','failed'] as const)test(`L02 terminal record refusal preserves external ${outcome}`,async()=>{
 const m=model(),persist=m.deps.persist;const r=await runner(m,{persist:async(w,s)=>w.action==='record'?{kind:'terminal-refusal',rollback:'confirmed',currentTransactionEffect:'none'}:persist(w,s),evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:outcome,authUserId:['confirmed','partial'].includes(outcome)?uid:null}})}).execute([],input);
 assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect===(outcome==='confirmed'?'confirmed-effect':outcome==='partial'?'partial-effect':outcome==='failed'?'proven-no-effect':'indeterminate'));assert.equal(m.dispatches(),1);assert.equal(m.get()?.state,'processing');
});
test('L02 failed rollback after terminal refusal is never classified as known rejection',async()=>{const x=wire({at:'SELECT cms_private.coordinate_admin_invitation',code:'22024'});const original=x.session.query;const session:PostgresSession={...x.session,query:async(sql,p,s)=>{if(sql==='ROLLBACK')throw Error('lost rollback');return original(sql,p,s);}};assert.equal((await createPostgresAdminInvitationPersistence({connector:{connect:async()=>session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal)).kind,'uncertain');});

// I02-M2 reproduction: no SQL, gateway or real identity.
for(const refusal of ['terminal-refusal','uncertain'] as const)test(`I02-M2 partial NULL survives blocked NULL and ${refusal}`,async()=>{
 const m=model();m.set({registrationId:regId,email:registration.email,intendedRole:registration.intendedRole,actorUserId:actor,attemptId:id(40),version:1,state:'partial',authUserId:null});
 const p=m.deps.persist;
 const r=await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:'blocked',authUserId:null}}),persist:async(w,s)=>w.action==='resolve'?refusal==='terminal-refusal'?{kind:refusal,rollback:'confirmed',currentTransactionEffect:'none'}:{kind:refusal}:p(w,s)}).execute([],{...input,command:'reconcile'});
 assert.ok('externalEffect'in r);assert.equal(r.externalEffect,'partial-effect');assert.ok('attemptId'in r&&r.attemptId===id(40));assert.equal(m.get()?.state,'partial');assert.equal(m.dispatches(),0);
});
test('I02-M2 contradictory no-effect cannot erase partial knowledge',async()=>{
 const m=model();m.set({registrationId:regId,email:registration.email,intendedRole:registration.intendedRole,actorUserId:actor,attemptId:id(41),version:1,state:'partial',authUserId:null});
 const r=await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:'failed',authUserId:null}})}).execute([],{...input,command:'reconcile'});
 assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect==='partial-effect');assert.ok('evidenceConflict'in r&&r.evidenceConflict===true);assert.equal(m.writes.length,1);assert.equal(m.dispatches(),0);
});

test('I02-M2 confirmed effect survives terminal refusal while expiring',async()=>{
 const m=model();m.set({registrationId:regId,email:registration.email,intendedRole:registration.intendedRole,actorUserId:actor,attemptId:id(42),version:1,state:'confirmed',authUserId:uid});
 const p=m.deps.persist;const r=await runner(m,{persist:async(w,s)=>w.action==='expire'?{kind:'terminal-refusal',rollback:'confirmed',currentTransactionEffect:'none'}:p(w,s)}).execute([],{...input,command:'expire'});
 assert.ok('externalEffect'in r&&r.externalEffect==='confirmed-effect');assert.ok('attemptId'in r&&r.attemptId===id(42));assert.equal(m.get()?.state,'confirmed');assert.equal(m.dispatches(),0);
});
for(const state of ['partial','uncertain'] as const)test(`I02-M2 absent observation preserves ${state} knowledge`,async()=>{
 const m=model();m.set({registrationId:regId,email:registration.email,intendedRole:registration.intendedRole,actorUserId:actor,attemptId:id(43),version:1,state,authUserId:null});
 const r=await runner(m,{evidence:async()=>null}).execute([],{...input,command:'reconcile'});
 assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect===(state==='partial'?'partial-effect':'indeterminate'));assert.equal(m.writes.length,1);assert.equal(m.dispatches(),0);
});
test('I02-M2 proven no-effect resolves uncertainty without implying missing evidence',async()=>{
 const m=model();m.set({registrationId:regId,email:registration.email,intendedRole:registration.intendedRole,actorUserId:actor,attemptId:id(44),version:1,state:'uncertain',authUserId:null});
 const r=await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:'failed',authUserId:null}})}).execute([],{...input,command:'reconcile'});
 assert.equal(r.kind,'failed');assert.ok('externalEffect'in r&&r.externalEffect==='proven-no-effect');assert.equal(m.get()?.state,'failed');assert.equal(m.dispatches(),0);
});
test('I02-M2 fresh qualified confirmation can refine partial while preserving identity',async()=>{
 const m=model();m.set({registrationId:regId,email:registration.email,intendedRole:registration.intendedRole,actorUserId:actor,attemptId:id(45),version:1,state:'partial',authUserId:uid});
 const r=await runner(m).execute([],{...input,command:'reconcile'});
 assert.equal(r.kind,'confirmed');assert.ok('externalEffect'in r&&r.externalEffect==='confirmed-effect');assert.equal(m.get()?.authUserId,uid);assert.equal(m.dispatches(),0);
});
test('I02-M2 unavailable observation retains known partial and correlation',async()=>{
 const m=model();m.set({registrationId:regId,email:registration.email,intendedRole:registration.intendedRole,actorUserId:actor,attemptId:id(46),version:1,state:'partial',authUserId:null});
 const r=await runner(m,{evidence:async()=>{throw Error('synthetic unavailable');}}).execute([],{...input,command:'reconcile'});
 assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect==='partial-effect');assert.ok('attemptId'in r&&r.attemptId===id(46));assert.equal(m.writes.length,1);
});

test('I02-M2 unknown prior effect stays unknown after inconclusive blocked and refusal',async()=>{
 const m=model();m.set({registrationId:regId,email:registration.email,intendedRole:registration.intendedRole,actorUserId:actor,attemptId:id(47),version:1,state:'uncertain',authUserId:null});const p=m.deps.persist;
 const r=await runner(m,{evidence:async(_p,a)=>({binding:invitationBinding(a),outcome:{kind:'blocked',authUserId:null}}),persist:async(w,s)=>w.action==='resolve'?{kind:'terminal-refusal',rollback:'confirmed',currentTransactionEffect:'none'}:p(w,s)}).execute([],{...input,command:'reconcile'});
 assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect==='indeterminate');assert.equal(m.get()?.state,'uncertain');assert.equal(m.dispatches(),0);
});
