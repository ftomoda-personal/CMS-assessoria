import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAccountActivation, parseActivationReceipt, parseActivationSnapshot } from '../server/cms/accountActivation.ts';
import type { ActivationDependencies, ActivationWrite, ActivationSnapshot, ActivationEvidence, ActivationReceipt } from '../server/cms/accountActivation.ts';
import { createCurrentAccountService } from '../server/cms/currentAccount.ts';
import type { ExplicitTokenAuth } from '../server/cms/supabaseAccountAuthority.ts';
import { createPostgresAccountActivation, ACTIVATION_RUNTIME_ROLE } from '../server/cms/postgresAccountActivation.ts';
import type { PostgresSession, PostgresResult } from '../server/als/postgresRevocation.ts';
const admin='11111111-1111-4111-8111-111111111111',rid='22222222-2222-4222-8222-222222222222',uid='33333333-3333-4333-8333-333333333333';
const attempt='44444444-4444-4444-8444-444444444444',provenance='55555555-5555-4555-8555-555555555555',completion='66666666-6666-4666-8666-666666666666';
const input={registrationId:rid},headers=[['Authorization','Bearer e30.e30.c2ln']] as const;
const copy=<T>(x:T):T=>structuredClone(x);
function model(role:'student'|'administrator'='student') {
 const s:ActivationSnapshot={registration:{registrationId:rid,originActorUserId:admin,email:'New+Alias@Example.invalid',displayName:'Ana Maria',intendedRole:role},
  current:{registrationId:rid,attemptId:attempt,version:1,actorUserId:admin,email:'New+Alias@Example.invalid',intendedRole:role,state:'confirmed',authUserId:uid},link:null,account:null,membership:false};
 let state=copy(s),links=0,activations=0;let receipt:ActivationReceipt|null=null,linkEvidence='';const writes:ActivationWrite[]=[];
 const evidence=(purpose:'link'|'complete'):ActivationEvidence=>({kind:purpose==='link'?'identity-provenance':'initial-invitation-completed',evidenceId:purpose==='link'?provenance:completion,
  registrationId:rid,attemptId:state.current!.attemptId,version:state.current!.version,authUserId:uid,email:state.registration.email,intendedRole:role,passwordStep:purpose==='link'?'not-applicable':'completed'});
 const make=(w:ActivationWrite):ActivationReceipt=>({action:w.action as 'link'|'activate',evidenceId:w.evidence!.evidenceId,registrationId:rid,attemptId:w.evidence!.attemptId,version:w.evidence!.version,authUserId:uid,intendedRole:role,status:w.action==='link'?'pending_invitation':'active',membership:w.action==='activate'&&role==='administrator',profileComplete:false,photoPersisted:false});
 const refuse=(reason:'conflict'|'not-found'|'unauthorized')=>({kind:'rejected' as const,rollback:'confirmed' as const,reason});
 // Synthetic atomic state model; not a PostgreSQL/ACL/lock proof.
 const persist:ActivationDependencies['persist']=async w=>{
  writes.push(w);if(w.registrationId!==rid)return refuse('not-found');if(w.actorUserId!==null&&w.actorUserId!==admin)return refuse('unauthorized');
  if(w.action==='inspect')return {kind:'committed',value:copy(state)};
  const e=w.evidence!;
  if(state.current?.state!=='confirmed'||e.attemptId!==state.current.attemptId||e.version!==state.current.version||e.authUserId!==state.current.authUserId||e.intendedRole!==role||state.account?.status==='disabled'||state.account&&state.account.role!==role)return refuse('conflict');
  if(w.action==='link') {
   if(state.link) {if(state.link.accountUserId!==uid||state.account?.status!=='pending_invitation'||linkEvidence!==e.evidenceId)return refuse('conflict');}
   else {
    if(state.account||state.membership)return refuse('conflict');links++;linkEvidence=e.evidenceId;
    state={...state,link:{authUserId:uid,accountUserId:uid,originAttemptId:state.current.attemptId,originVersion:state.current.version},account:{userId:uid,role,status:'pending_invitation'}};
   }
  } else {
   if(!state.link||state.link.accountUserId!==uid||!state.account)return refuse('conflict');
   if(receipt) {if(receipt.evidenceId!==e.evidenceId||state.account.status!=='active'||state.membership!==(role==='administrator'))return refuse('conflict');return {kind:'committed',value:copy(receipt)};}
   if(state.account.status!=='pending_invitation'||state.membership)return refuse('conflict');
   activations++;state={...state,account:{...state.account,status:'active'},membership:role==='administrator'};receipt=make(w);
  }
  return {kind:'committed',value:make(w)};
 };
 const deps:ActivationDependencies={deadlineMs:500,currentAccount:{query:async()=>({kind:'current',account:{userId:admin,role:'administrator',status:'active'}})},persist,verify:async p=>evidence(p)};
 return {deps,writes,evidence,get:()=>copy(state),set:(patch:Partial<ActivationSnapshot>)=>{state={...state,...copy(patch)};},counts:()=>({links,activations}),make};
}
const runner=(m:ReturnType<typeof model>,overrides:Partial<ActivationDependencies>={})=>createAccountActivation({...m.deps,...overrides});
for(const role of ['student','administrator'] as const)test(`link ${role} creates only pending; trusted completion activates intended role`,async()=>{
 const m=model(role),r=runner(m);const link=await r.link(headers,input);
 assert.equal(link.kind,'confirmed');assert.equal(m.get().account?.status,'pending_invitation');assert.equal(m.get().membership,false);
 const active=await r.complete(input);assert.equal(active.kind,'confirmed');assert.equal(m.get().account?.status,'active');assert.equal(m.get().membership,role==='administrator');
 assert.deepEqual(m.counts(),{links:1,activations:1});assert.equal(m.writes.at(-1)?.actorUserId,null);
 if(active.kind==='confirmed'){assert.equal(active.receipt.profileComplete,false);assert.equal(active.receipt.photoPersisted,false);}
});
test('default bindings absent; client role, identity, proof, password/reset or status refused',async()=>{
 const r=createAccountActivation();assert.equal((await r.link(headers,input)).kind,'unavailable');assert.equal((await r.complete(input)).kind,'unavailable');
 for(const patch of [{role:'administrator'},{authUserId:uid},{evidenceId:completion},{password:'synthetic not accepted'},{event:'PASSWORD_RECOVERY'},{status:'active'},{registrationId:'bad'}]) {
  assert.equal((await runner(model()).link(headers,{...input,...patch})).kind,'invalid-data');assert.equal((await runner(model()).complete({...input,...patch})).kind,'invalid-data');
 }
});
for(const auth of [{kind:'forbidden'},{kind:'unauthenticated'},{kind:'unavailable'},{kind:'current',account:{userId:admin,role:'student',status:'active'}},{kind:'current',account:{userId:admin,role:'administrator',status:'disabled'}}])test(`link requires eligible administrator ${JSON.stringify(auth)}`,async()=>{
 const m=model();const result=await runner(m,{currentAccount:{query:async()=>auth} as ActivationDependencies['currentAccount']}).link(headers,input);assert.notEqual(result.kind,'confirmed');assert.equal(m.writes.length,0);
});
test('missing intent and identity-only preexisting account cannot link',async()=>{
 const m=model();assert.equal((await runner(m).link(headers,{registrationId:uid})).kind,'not-found');
 assert.equal((await runner(m,{verify:async()=>({kind:'identity-found-by-email',authUserId:uid})}).link(headers,input)).kind,'evidence-required');
 m.set({account:{userId:uid,role:'student',status:'pending_invitation'}});assert.notEqual((await runner(m).link(headers,input)).kind,'confirmed');assert.equal(m.counts().links,0);
});
for(const state of ['processing','failed','partial','uncertain','expired','blocked'] as const)test(`invitation ${state} cannot link or activate`,async()=>{
 const m=model();m.set({current:{...m.get().current!,state}});assert.notEqual((await runner(m).link(headers,input)).kind,'confirmed');assert.notEqual((await runner(m).complete(input)).kind,'confirmed');assert.equal(m.counts().links,0);
});
for(const patch of [{attemptId:uid},{version:2},{authUserId:admin},{registrationId:uid},{email:'other@example.invalid'},{intendedRole:'administrator'}])test(`provenance must match ${JSON.stringify(patch)}`,async()=>{
 const m=model();assert.equal((await runner(m,{verify:async()=>({...m.evidence('link'),...patch})}).link(headers,input)).kind,'evidence-required');assert.equal(m.counts().links,0);
});
for(const value of [{session:{user:{id:uid}}},{email_confirmed_at:'2026-12-09'},{event:'USER_UPDATED'},{passwordChanged:true},{event:'PASSWORD_RECOVERY'},{redirect:'/success'},null])test(`isolated Auth/client signal is insufficient: ${JSON.stringify(value)}`,async()=>{
 const m=model();await runner(m).link(headers,input);assert.equal((await runner(m,{verify:async()=>value}).complete(input)).kind,'evidence-required');assert.equal(m.get().account?.status,'pending_invitation');
});
test('completion must prove password setting as part of INITIAL invitation',async()=>{
 const m=model();await runner(m).link(headers,input);
 for(const patch of [{passwordStep:'not-applicable'},{kind:'password-reset-completed'},{kind:'identity-provenance'},{extra:'client'}])assert.equal((await runner(m,{verify:async()=>({...m.evidence('complete'),...patch})}).complete(input)).kind,'evidence-required');
});
test('duplicate concurrent linking is idempotent only for the same canonical association',async()=>{
 const m=model(),r=runner(m);const out=await Promise.all([r.link(headers,input),r.link(headers,input)]);assert.ok(out.every(x=>x.kind==='confirmed'));assert.equal(m.counts().links,1);
 assert.equal((await runner(m,{verify:async()=>({...m.evidence('link'),evidenceId:uid})}).link(headers,input)).kind,'conflict');assert.equal(m.counts().links,1);
});
test('concurrent completion consumes evidence once and cannot grant membership twice',async()=>{
 const m=model('administrator'),r=runner(m);await r.link(headers,input);const out=await Promise.all([r.complete(input),r.complete(input)]);
 assert.ok(out.every(x=>x.kind==='confirmed'));assert.equal(m.counts().activations,1);assert.equal(m.get().membership,true);
 assert.equal((await runner(m,{verify:async()=>({...m.evidence('complete'),evidenceId:uid})}).complete(input)).kind,'conflict');assert.equal(m.counts().activations,1);
});
test('old completion after attempt substitution is refused even if Auth accepts the link',async()=>{
 const m=model(),r=runner(m);await r.link(headers,input);const old=m.evidence('complete');m.set({current:{...m.get().current!,attemptId:admin,version:2}});
 assert.equal((await runner(m,{verify:async()=>old}).complete(input)).kind,'evidence-required');assert.equal(m.get().account?.status,'pending_invitation');
 assert.equal((await r.complete(input)).kind,'confirmed');
});
test('substitution/revocation during evidence verification is rechecked at persistence boundary',async()=>{
 for(const revoke of [true,false]) {
  const m=model(),r=runner(m);await r.link(headers,input);
  const out=await runner(m,{verify:async()=>{const e=m.evidence('complete');if(revoke)m.set({account:{...m.get().account!,status:'disabled'}});else m.set({current:{...m.get().current!,version:2,attemptId:admin}});return e;}}).complete(input);
  assert.equal(out.kind,'conflict');assert.equal(m.counts().activations,0);
 }
});
test('revoked account rejects old completion and reset, including replay of a once-valid receipt',async()=>{
 const m=model('administrator'),r=runner(m);await r.link(headers,input);await r.complete(input);m.set({account:{...m.get().account!,status:'disabled'},membership:false});
 assert.equal((await r.complete(input)).kind,'conflict');assert.equal((await r.complete({...input,event:'PASSWORD_RECOVERY'})).kind,'invalid-data');assert.equal(m.get().membership,false);assert.equal(m.counts().activations,1);
});
test('old activation cannot restore a role changed by administrative protection',async()=>{
 const m=model('administrator'),r=runner(m);await r.link(headers,input);await r.complete(input);m.set({account:{...m.get().account!,role:'student'},membership:false});
 assert.equal((await r.complete(input)).kind,'conflict');assert.equal(m.get().account?.role,'student');assert.equal(m.get().membership,false);
});
test('deleted-account tombstone cannot relink or activate historical Auth identity',async()=>{
 const m=model(),r=runner(m);await r.link(headers,input);m.set({link:{...m.get().link!,accountUserId:null},account:null,membership:false});
 assert.notEqual((await r.complete(input)).kind,'confirmed');assert.equal((await r.link(headers,input)).kind,'conflict');assert.equal(m.counts().links,1);
});
for(const action of ['link','activate'] as const)test(`lost ${action} persistence ACK is uncertain, with no retry`,async()=>{
 const m=model(),r=runner(m);if(action==='activate')await r.link(headers,input);const p=m.deps.persist;let calls=0;
 const special=runner(m,{persist:async(w,s)=>{const out=await p(w,s);if(w.action===action){calls++;return {kind:'uncertain'};}return out;}});
 const result=action==='link'?await special.link(headers,input):await special.complete(input);assert.equal(result.kind,'uncertain');assert.equal(calls,1);
});
test('incompatible receipt and transport interruption cannot confirm',async()=>{
 for(const fail of ['receipt','transport','timeout']) {
  const m=model(),r=runner(m);await r.link(headers,input);const p=m.deps.persist;let calls=0;
  const out=await runner(m,{deadlineMs:25,persist:async(w,s)=>{if(w.action!=='activate')return p(w,s);calls++;if(fail==='transport')throw Error('lost COMMIT');if(fail==='timeout')return new Promise(()=>{});const saved=await p(w,s);return saved.kind==='committed'?{...saved,value:{...saved.value as ActivationReceipt,authUserId:admin}}:saved;}}).complete(input);
  assert.equal(out.kind,'uncertain');assert.equal(calls,1);
 }
});
// Existing authority service and eligibility contract, not a parallel auth path.
for(const [role,status,member,allowed] of [
 ['student','pending_invitation',false,false],['administrator','pending_invitation',false,false],['student','active',false,true],['administrator','active',true,true],
 ['student','disabled',false,false],['administrator','disabled',false,false],['administrator','active',false,false],['student','active',true,false],['student','unknown',false,false],
] as const)test(`currentAccount admission ${role}/${status}/membership=${member}`,async()=>{
 const service=createCurrentAccountService({issuer:'https://auth.synthetic.invalid/auth/v1',audience:'authenticated',deadlineMs:500,nowSeconds:()=>1000,
  createAuth:()=>({getClaims:async()=>({error:null,data:{claims:{session_id:'90000000-0000-4000-8000-000000000009',sub:uid,iss:'https://auth.synthetic.invalid/auth/v1',aud:'authenticated',exp:1100}}}),getUser:async()=>({error:null,data:{user:{id:uid}}})}) as unknown as ExplicitTokenAuth,
  readCurrentAccount:async()=>({admission:{cycleId:'80000000-0000-4000-8000-000000000008',subjectId:uid,sessionId:'90000000-0000-4000-8000-000000000009',epoch:'1',generation:'1'},account:{user_id:uid,role,status},membership:member?{user_id:uid}:null}),
 });assert.equal((await service.query(headers)).kind==='current',allowed);
});
test('currentAccount rejects an Auth identity without CMS account',async()=>{
 const service=createCurrentAccountService({issuer:'https://auth.synthetic.invalid/auth/v1',audience:'authenticated',deadlineMs:500,nowSeconds:()=>1000,
  createAuth:()=>({getClaims:async()=>({error:null,data:{claims:{session_id:'90000000-0000-4000-8000-000000000009',sub:uid,iss:'https://auth.synthetic.invalid/auth/v1',aud:'authenticated',exp:1100}}}),getUser:async()=>({error:null,data:{user:{id:uid}}})}) as unknown as ExplicitTokenAuth,
  readCurrentAccount:async()=>({admission:null,account:null,membership:null}),
 });assert.equal((await service.query(headers)).kind,'forbidden');
});
test('source containment: incremental atomic transition, hooks, no Auth creation or public binding',()=>{
 const sql=readFileSync('supabase/migrations/20261209000000_account_activation_and_admission.sql','utf8');
 assert.match(sql,/references public.accounts\(user_id\) on delete set null/);assert.match(sql,/registration_id uuid not null unique references/);
 assert.match(sql,/target.status='disabled'/);assert.match(sql,/initial-invitation-completed/);assert.match(sql,/insert into public.cms_admins/);assert.match(sql,/insert into cms_private.account_activation_receipts/);
 assert.match(sql,/create or replace function cms_private.coordinate_admin_invitation/);assert.match(sql,/x.status='pending_invitation'/);
 assert.doesNotMatch(sql,/create role|\bgrant\s+(?:all|execute|usage|select)|create policy|insert into auth\.users|update auth\.users|delete from auth\.users|disable trigger|no force row level security/i);
 for(const f of ['api/cms.ts','server/cms/currentAccountPreview.ts'])assert.doesNotMatch(readFileSync(f,'utf8'),/accountActivation|coordinate_account_activation/);
 assert.doesNotMatch(readFileSync('server/cms/accountActivation.ts','utf8'),/inviteUserByEmail|createUser\(|fetch\(|sendEmail|setPassword/);
});
const wireEvidence:ActivationEvidence={kind:'initial-invitation-completed',evidenceId:completion,registrationId:rid,attemptId:attempt,version:1,authUserId:uid,email:'New+Alias@Example.invalid',intendedRole:'student',passwordStep:'completed'};
const wireWrite:ActivationWrite={action:'activate',registrationId:rid,actorUserId:null,evidence:wireEvidence};
const wireReceipt:ActivationReceipt={action:'activate',evidenceId:completion,registrationId:rid,attemptId:attempt,version:1,authUserId:uid,intendedRole:'student',status:'active',membership:false,profileComplete:false,photoPersisted:false};
function wire(fail?:{at:string;code?:string;state?:PostgresResult['transactionStatus']}) {
 const calls:string[]=[];let discarded=0;
 const session:PostgresSession={initialTransactionStatus:'idle',discard:()=>{discarded++;},query:async sql=>{
  calls.push(sql);if(fail&&sql.startsWith(fail.at)&&fail.code)throw Object.assign(Error('synthetic refusal'),{code:fail.code});
  const command=sql.startsWith('BEGIN')?'BEGIN':sql==='COMMIT'?'COMMIT':sql==='ROLLBACK'?'ROLLBACK':'SELECT';
  const transactionStatus=fail&&sql.startsWith(fail.at)&&fail.state?fail.state:sql==='COMMIT'||sql==='ROLLBACK'?'idle':'transaction';
  const rows=sql.includes('AS role, session_user')?[{role:ACTIVATION_RUNTIME_ROLE,login:ACTIVATION_RUNTIME_ROLE,database:'postgres',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,rolinherit:false,memberships:false,read_only:false,isolation:'read committed',search_path:'pg_catalog',statement_timeout_ms:100}]:sql.includes('coordinate_account_activation')?[{receipt:wireReceipt}]:[];
  return {command,transactionStatus,rows,rowCount:rows.length};
 }};return {session,calls,discarded:()=>discarded};
}
test('adapter confirms only COMMIT acknowledged and idle',async()=>{
 const x=wire();const result=await createPostgresAccountActivation({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.equal(result.kind,'committed');assert.equal(x.calls.at(-1),'COMMIT');assert.equal(x.discarded(),1);
});
for(const [code,reason] of [['42501','unauthorized'],['55000','unavailable'],['55P03','conflict'],['23514','conflict'],['P0002','not-found']] as const)test(`adapter SQL ${code} needs rollback ACK`,async()=>{
 const x=wire({at:'SELECT cms_private.coordinate_account_activation',code});const result=await createPostgresAccountActivation({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.deepEqual(result,{kind:'rejected',rollback:'confirmed',reason});assert.equal(x.calls.at(-1),'ROLLBACK');
});
for(const fail of [{at:'COMMIT',code:'08006'},{at:'COMMIT',state:'transaction' as const},{at:'SELECT cms_private.coordinate_account_activation',code:'23505'}])test(`adapter uncertain ${JSON.stringify(fail)} never retries`,async()=>{
 const x=wire(fail);const result=await createPostgresAccountActivation({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.deepEqual(result,{kind:'uncertain'});assert.equal(x.calls.filter(s=>s.includes('coordinate_account_activation')).length,1);
});
test('new adapter discards an inherited transaction without rolling it back',async()=>{
 const x=wire();const result=await createPostgresAccountActivation({connector:{connect:async()=>({...x.session,initialTransactionStatus:'transaction'})},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.deepEqual(result,{kind:'uncertain'});assert.deepEqual(x.calls,[]);assert.equal(x.discarded(),1);
});
test('snapshot and receipt parsing reject inconsistent identities and freeze data',async()=>{
 const m=model();await runner(m).link(headers,input);const raw=m.get();const snapshot=parseActivationSnapshot(raw,rid);assert.ok(snapshot);assert.ok(Object.isFrozen(snapshot.link));
 assert.equal(parseActivationSnapshot({...raw,account:{...raw.account,userId:admin}},rid),null);
 assert.equal(parseActivationReceipt({...wireReceipt,membership:true},wireWrite),null);
 assert.ok(Object.isFrozen(parseActivationReceipt(wireReceipt,wireWrite)));
});
test('trusted completion activates automatically without another administrator approval',async()=>{
 const m=model();await runner(m).link(headers,input);let consulted=0;
 const result=await runner(m,{currentAccount:{query:async()=>{consulted++;return {kind:'forbidden'};}}}).complete(input);
 assert.equal(result.kind,'confirmed');assert.equal(consulted,0);assert.equal(m.counts().activations,1);
});
