import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInvitationChallenge,takeSyntheticChallenge,discardInvitationChallenge,challengeDigest,matchesChallenge } from '../server/cms/invitationChallenge.ts';
import { createSyntheticIdentityAuthority,consumeSyntheticEvidence,createContainedIdentityInvitations,parseProvenanceSnapshot,parseProvenanceReceipt } from '../server/cms/authIdentityProvenance.ts';
import type { ProvenanceSnapshot,ProvenanceCommand,ProvenanceDependencies,SyntheticObservation,ObservationContext } from '../server/cms/authIdentityProvenance.ts';
import { createPostgresIdentityProvenance,IDENTITY_PROVENANCE_ROLE,IDENTITY_PROVENANCE_SQL } from '../server/cms/postgresAuthIdentityProvenance.ts';
import type { PostgresSession,PostgresResult } from '../server/als/postgresRevocation.ts';
const id=(n:number)=>`dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12,'0')}`;
const scope={cycleId:id(1),registrationId:id(2),attemptId:id(3),version:1},actor=id(4),subject=id(5),now=1900000000000;
const account={userId:actor,role:'administrator' as const,status:'active' as const};
const initial:ProvenanceSnapshot={cycleId:scope.cycleId,registrationId:scope.registrationId,profileVersion:1,intendedRole:'student',subjectId:null,terminal:false,linked:false,currentAttempt:null};
const observation=(patch:Partial<SyntheticObservation>={}):SyntheticObservation=>({case:'absent',subjectId:null,reference:id(8),observedAtMs:now,validUntilMs:now+10000,effect:'none',...patch});
const ctx:ObservationContext={...scope,subjectId:null,purpose:'inspect'};
test('256-bit challenge is unique, opaque, single-handoff and never JSON serialized',()=>{
 const seen=new Set<string>();for(let n=0;n<32;n++){const c=createInvitationChallenge(scope,now,5000);assert.deepEqual(JSON.parse(JSON.stringify(c.secret)),{});const raw=takeSyntheticChallenge(c.secret);assert.ok(raw&&raw.length===43);assert.equal(Buffer.from(raw,'base64url').length,32);assert.ok(!JSON.stringify(c).includes(raw));assert.ok(takeSyntheticChallenge(c.secret)===null);assert.ok(!seen.has(raw));seen.add(raw);assert.equal(challengeDigest(scope,raw),c.digest);}
});
test('discarded challenge cannot later be dispatched',()=>{const c=createInvitationChallenge(scope,now,5000);discardInvitationChallenge(c.secret);assert.ok(takeSyntheticChallenge(c.secret)===null);});
test('all scope dimensions bind digest, with strict validity boundaries',()=>{
 const c=createInvitationChallenge(scope,now,5000),raw=takeSyntheticChallenge(c.secret)!;assert.equal(matchesChallenge(scope,raw,c.digest,now,now,now+5000),true);
 for(const patch of [{cycleId:id(6)},{registrationId:id(6)},{attemptId:id(6)},{version:2}])assert.equal(matchesChallenge({...scope,...patch},raw,c.digest,now,now,now+5000),false);
 for(const t of [now-1,now+5000,NaN,Infinity])assert.equal(matchesChallenge(scope,raw,c.digest,t,now,now+5000),false);
 assert.equal(matchesChallenge(scope,raw,'f'.repeat(64),now,now,now+5000),false);
});
for(const ttl of [0,999,86400001,NaN,1.5])test(`invalid contract TTL ${ttl}`,()=>assert.throws(()=>createInvitationChallenge(scope,now,ttl)));
for(const raw of ['', 'x'.repeat(42),'x'.repeat(44),'='.repeat(43),'a'.repeat(42)+'B'])test('noncanonical challenge material rejected '+raw.length,()=>assert.equal(challengeDigest(scope,raw),null));
test('raw SDK-shaped/client proof cannot qualify identity',()=>assert.equal(consumeSyntheticEvidence({user:{id:subject}},ctx,new AbortController().signal,now),null));
test('synthetic authority proof is opaque, exact-scope and one-use',async()=>{
 const signal=new AbortController().signal,a=createSyntheticIdentityAuthority(async()=>observation()),p=await a.observe(ctx,signal);
 assert.deepEqual(JSON.parse(JSON.stringify(p)),{});assert.ok(consumeSyntheticEvidence(p,ctx,signal,now));assert.equal(consumeSyntheticEvidence(p,ctx,signal,now),null);
});
for(const change of [{cycleId:id(9)},{attemptId:id(9)},{registrationId:id(9)},{version:2},{purpose:'verify' as const}])test(`proof rejects substituted context ${JSON.stringify(change)}`,async()=>{const signal=new AbortController().signal,a=createSyntheticIdentityAuthority(async()=>observation()),p=await a.observe(ctx,signal);assert.equal(consumeSyntheticEvidence(p,{...ctx,...change},signal,now),null);});
for(const patch of [{validUntilMs:now},{observedAtMs:now+1},{subjectId:subject},{effect:'confirmed' as const},{case:'verification' as const}])test('contradictory/expired absence '+JSON.stringify(patch),async()=>{const signal=new AbortController().signal,a=createSyntheticIdentityAuthority(async()=>observation(patch));assert.equal(consumeSyntheticEvidence(await a.observe(ctx,signal),ctx,signal,now),null);});
test('other request signal or abort cannot reuse proof',async()=>{let reference=300;const c=new AbortController(),a=createSyntheticIdentityAuthority(async()=>observation({reference:id(++reference)}));const p=await a.observe(ctx,c.signal);assert.equal(consumeSyntheticEvidence(p,ctx,new AbortController().signal,now),null);const q=await a.observe(ctx,c.signal);c.abort();assert.equal(consumeSyntheticEvidence(q,ctx,c.signal,now),null);});
function model(overrides:Partial<ProvenanceDependencies>={}){
 let s:ProvenanceSnapshot=structuredClone(initial),dispatches=0,secret='',clock=now,evidenceSequence=100;const writes:ProvenanceCommand[]=[];
 const persist:ProvenanceDependencies['persist']=async w=>{writes.push(w);if(w.action==='reserve')s={...s,currentAttempt:{attemptId:w.attemptId!,version:w.version!,state:'processing',challengeState:'reserved',digest:w.digest!,issuedAtMs:w.issuedAtMs!,expiresAtMs:w.expiresAtMs!}};
 else if(w.action==='record'||w.action==='resolve')s={...s,subjectId:w.observation?.subjectId??null,currentAttempt:{...s.currentAttempt!,state:w.observation?.case==='identity-only'?'partial':w.observation?.effect==='confirmed'?'confirmed':'uncertain',challengeState:w.observation?.case==='identity-only'?'uncertain':w.observation?.effect==='confirmed'?'issued':'uncertain'}};
 else if(w.action==='bind')s={...s,linked:true};else if(w.action==='verify')s={...s,currentAttempt:{...s.currentAttempt!,challengeState:'verified'}};else if(w.action==='revoke')s={...s,currentAttempt:{...s.currentAttempt!,challengeState:'revoked'}};
 return {kind:'committed',receipt:{action:w.action,actorUserId:w.actorUserId,operationId:w.operationId,snapshot:structuredClone(s)}};};
 const authority=createSyntheticIdentityAuthority(async(context,_signal,capsule)=>{if(context.purpose==='dispatch'){dispatches++;assert.ok(capsule);secret=takeSyntheticChallenge(capsule)!;return observation({case:'created-by-attempt',subjectId:subject,effect:'confirmed',reference:id(++evidenceSequence)});}
 return context.purpose==='inspect'?observation({reference:id(++evidenceSequence)}):observation({case:context.purpose==='verify'?'verification':'created-by-attempt',subjectId:subject,effect:'confirmed',reference:id(++evidenceSequence)});});
 const deps:ProvenanceDependencies={currentAccount:{query:async()=>({kind:'current',account})},persist,authority,nowMs:()=>clock,challengeTtlMs:5000,deadlineMs:1000,...overrides};
 return {deps,service:createContainedIdentityInvitations(deps),writes,get:()=>structuredClone(s),set:(v:ProvenanceSnapshot)=>{s=structuredClone(v);},dispatches:()=>dispatches,secret:()=>secret,clock:(v:number)=>{clock=v;}};
}
const invite={action:'invite',cycleId:scope.cycleId,expectedVersion:1,previousAttemptId:null,reconciliationConfirmed:false};
test('committed reservation precedes synthetic dispatch, then pending link and verification without consumption',async()=>{
 const m=model(),r=await m.service.execute([],invite);assert.equal(r.kind,'prepared');assert.deepEqual(m.writes.map(w=>w.action),['inspect','reserve','record']);assert.equal(m.dispatches(),1);
 const a=m.get().currentAttempt!;assert.ok(!JSON.stringify(r).includes(a.digest));assert.ok(!JSON.stringify(r).includes(m.secret()));
 assert.equal((await m.service.execute([],{action:'bind',cycleId:scope.cycleId,expectedVersion:1,attemptId:a.attemptId})).kind,'bound-pending');
 assert.equal((await m.service.execute([],{action:'verify',cycleId:scope.cycleId,expectedVersion:1,attemptId:a.attemptId,secret:m.secret()})).kind,'verified');
 assert.equal(m.get().currentAttempt!.challengeState,'verified');assert.ok(!m.writes.some(w=>String(w.action)==='consume'));assert.ok(!JSON.stringify(m.writes).includes(m.secret()));
 assert.equal((await m.service.execute([],{action:'verify',cycleId:scope.cycleId,expectedVersion:1,attemptId:a.attemptId,secret:m.secret()})).kind,'conflict');
});
for(const auth of [{kind:'forbidden'},{kind:'unavailable'},{kind:'current',account:{...account,role:'student' as const}},{kind:'current',account:{...account,status:'disabled' as const}}])test('authority gate '+JSON.stringify(auth),async()=>{const m=model({currentAccount:{query:async()=>auth} as ProvenanceDependencies['currentAccount']});assert.notEqual((await m.service.execute([],invite)).kind,'prepared');assert.equal(m.writes.length,0);});
for(const patch of [{terminal:true},{profileVersion:2}])test('terminal/version gate '+JSON.stringify(patch),async()=>{const m=model();m.set({...initial,...patch});assert.notEqual((await m.service.execute([],invite)).kind,'prepared');assert.equal(m.dispatches(),0);});
test('absence of commit ACK prohibits dispatch, no retry',async()=>{const m=model();const persist=m.deps.persist;const x=model({persist:async(w,s)=>w.action==='reserve'?{kind:'indeterminate'}:persist(w,s)});assert.equal((await x.service.execute([],invite)).kind,'indeterminate');assert.equal(x.dispatches(),0);});
test('refusal after confirmed external effect requires reconciliation, not failure/no-effect',async()=>{
 const m=model(),persist=m.deps.persist;const x=model({persist:async(w,s)=>w.action==='record'?{kind:'refused',reason:'terminal',rollback:'confirmed'}:persist(w,s)});
 const r=await x.service.execute([],invite);assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect==='confirmed');assert.equal(x.dispatches(),1);
});
test('uncertain/partial attempt never resends even with confirmation',async()=>{const m=model();await m.service.execute([],invite);const s=m.get();for(const state of ['uncertain','partial','processing','blocked']){m.set({...s,currentAttempt:{...s.currentAttempt!,state}});assert.equal((await m.service.execute([],{...invite,previousAttemptId:s.currentAttempt!.attemptId,reconciliationConfirmed:true})).kind,'conflict');}assert.equal(m.dispatches(),1);});
test('expiry, substituted attempt and malformed secrets deny before Auth evidence',async()=>{const m=model();await m.service.execute([],invite);const s=m.get();m.set({...s,linked:true});m.clock(now+5000);assert.equal((await m.service.execute([],{action:'verify',cycleId:s.cycleId,expectedVersion:1,attemptId:s.currentAttempt!.attemptId,secret:m.secret()})).kind,'conflict');});
test('raw object authority and client evidence are never accepted',async()=>{const m=model({authority:{observe:async()=>({})} as unknown as ProvenanceDependencies['authority']});assert.equal((await m.service.execute([],invite)).kind,'unavailable');assert.equal((await model().service.execute([],{...invite,evidence:{case:'absent'}})).kind,'invalid-data');});
for(const patch of [{linked:true},{currentAttempt:{}},{subjectId:'bad'},{cycleId:id(99)},{extra:true}])test('incomplete snapshot denied '+JSON.stringify(patch),()=>assert.equal(parseProvenanceSnapshot({...initial,...patch},scope.cycleId),null));
test('receipt must echo operation, actor and stage, not merely matching UUID/email',()=>{const w:ProvenanceCommand={action:'inspect',actorUserId:actor,cycleId:scope.cycleId,operationId:id(7),mode:'synthetic-only'};const r={action:w.action,actorUserId:actor,operationId:w.operationId,snapshot:initial};assert.ok(parseProvenanceReceipt(r,w));for(const patch of [{action:'bind'},{actorUserId:subject},{operationId:id(8)},{extra:true}])assert.equal(parseProvenanceReceipt({...r,...patch},w),null);});
const write:ProvenanceCommand={action:'inspect',actorUserId:actor,cycleId:scope.cycleId,operationId:id(7),mode:'synthetic-only'};
function wire(fault?:{at:string;code?:string;state?:PostgresResult['transactionStatus']},inherited=false){const calls:string[]=[];const session:PostgresSession={initialTransactionStatus:inherited?'transaction':'idle',discard:()=>{},query:async(sql,params)=>{calls.push(sql);if(fault&&sql.startsWith(fault.at)&&fault.code)throw Object.assign(Error('synthetic'),{code:fault.code});const command=sql.startsWith('BEGIN')?'BEGIN':['COMMIT','ROLLBACK'].includes(sql)?sql:'SELECT';const rows=sql.includes('AS role, session_user')?[{role:IDENTITY_PROVENANCE_ROLE,login:IDENTITY_PROVENANCE_ROLE,database:'postgres',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,rolinherit:false,memberships:false,read_only:false,isolation:'read committed',search_path:'pg_catalog',statement_timeout_ms:100}]:sql===IDENTITY_PROVENANCE_SQL?[{receipt:{...JSON.parse(params[0] as string),snapshot:initial}}]:[];if(rows.length&&sql===IDENTITY_PROVENANCE_SQL)rows[0]={receipt:{action:write.action,actorUserId:actor,operationId:write.operationId,snapshot:initial}} as typeof rows[0];return {command,rows,rowCount:rows.length,transactionStatus:fault&&sql.startsWith(fault.at)&&fault.state?fault.state:['COMMIT','ROLLBACK'].includes(sql)?'idle':'transaction'};}};return {calls,session};}
test('adapter success requires exact receipt and COMMIT idle',async()=>{const w=wire();assert.equal((await createPostgresIdentityProvenance({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(write,new AbortController().signal)).kind,'committed');assert.equal(w.calls.at(-1),'COMMIT');});
for(const code of ['22024','42501','40001','55000'])test('adapter acknowledged refusal '+code,async()=>{const w=wire({at:IDENTITY_PROVENANCE_SQL,code});assert.equal((await createPostgresIdentityProvenance({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(write,new AbortController().signal)).kind,'refused');assert.equal(w.calls.at(-1),'ROLLBACK');});
for(const f of [{at:'COMMIT',code:'08006'},{at:'COMMIT',code:'22024'},{at:'COMMIT',state:'transaction' as const},{at:IDENTITY_PROVENANCE_SQL,code:'23505'}])test('adapter uncertain is not success '+JSON.stringify(f),async()=>{const w=wire(f);assert.equal((await createPostgresIdentityProvenance({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(write,new AbortController().signal)).kind,'indeterminate');});
test('inherited session never begins or rolls back',async()=>{const w=wire(undefined,true);assert.equal((await createPostgresIdentityProvenance({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(write,new AbortController().signal)).kind,'indeterminate');assert.deepEqual(w.calls,[]);});
test('incremental source preserves old PK/FKs and prepares gated consumption, no operational grants/Auth mutation',()=>{const s=readFileSync('supabase/migrations/20261210010000_auth_identity_provenance.sql','utf8');assert.match(s,/unique index cycle_one_current_subject[\s\S]*where is_current/);assert.match(s,/subject_id uuid not null references auth.users\(id\) on delete restrict/);assert.match(s,/Final qualified activation transaction required/);assert.match(s,/cycle_accounts/);assert.doesNotMatch(s,/drop constraint|alter table public.accounts|grant\s+(select|execute|usage)|update auth\.users|insert into auth\.users|delete from auth\.users/i);assert.match(s,/cms_superseded/);assert.match(s,/No-effect contradicts known effect/);});

test('new proof wrapper cannot reuse the same evidence reference',async()=>{const a=createSyntheticIdentityAuthority(async()=>observation()),signal=new AbortController().signal;await a.observe(ctx,signal);await assert.rejects(a.observe({...ctx,purpose:'verify'},signal));});
for(const c of ['nonterminal','divergent','indeterminate'] as const)test('identity classification '+c+' is never absence',async()=>{const m=model({authority:createSyntheticIdentityAuthority(async()=>observation({case:c,subjectId:subject,effect:'indeterminate'}))});assert.equal((await m.service.execute([],invite)).kind,'conflict');assert.equal(m.writes.length,1);});
for(const c of ['terminal-owned','unmanaged-qualified'] as const)test('reconciliation '+c+' needs explicit intent and trusted evidence',async()=>{
 let ref=200;const authority=createSyntheticIdentityAuthority(async(context,_signal,secret)=>{if(context.purpose==='dispatch'){assert.ok(secret);takeSyntheticChallenge(secret);}return observation({case:c,subjectId:subject,effect:'confirmed',reference:id(++ref)});});const m=model({authority});m.set({...initial,subjectId:subject});assert.equal((await m.service.execute([],invite)).kind,'conflict');assert.equal((await m.service.execute([],{...invite,reconciliationConfirmed:true})).kind,'prepared');assert.equal(m.get().linked,false);
});
test('confirmed external processing without one-shot challenge handoff is not issued',async()=>{let ref=200;const authority=createSyntheticIdentityAuthority(async c=>c.purpose==='inspect'?observation({reference:id(++ref)}):observation({case:'created-by-attempt',subjectId:subject,effect:'confirmed',reference:id(++ref)}));const m=model({authority});const r=await m.service.execute([],invite);assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect==='confirmed');assert.equal(m.get().currentAttempt?.challengeState,'reserved');});
test('identity-only effect is not accepted invitation or delivery',async()=>{let ref=200;const authority=createSyntheticIdentityAuthority(async(c,_s,secret)=>{if(c.purpose==='inspect')return observation({reference:id(++ref)});assert.ok(secret);takeSyntheticChallenge(secret);return observation({case:'identity-only',subjectId:subject,effect:'confirmed',reference:id(++ref)});});const m=model({authority});const r=await m.service.execute([],invite);assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect==='confirmed');assert.equal(m.get().currentAttempt?.state,'partial');assert.equal(m.get().currentAttempt?.challengeState,'uncertain');});
test('revoke denies subsequent verification without consumption',async()=>{const m=model();await m.service.execute([],invite);const a=m.get().currentAttempt!;await m.service.execute([],{action:'bind',cycleId:scope.cycleId,expectedVersion:1,attemptId:a.attemptId});assert.equal((await m.service.execute([],{action:'revoke',cycleId:scope.cycleId,expectedVersion:1,attemptId:a.attemptId})).kind,'revoked');assert.equal((await m.service.execute([],{action:'verify',cycleId:scope.cycleId,expectedVersion:1,attemptId:a.attemptId,secret:m.secret()})).kind,'conflict');});

test('partial known effect cannot be erased by a no-effect reconciliation assertion',async()=>{const m=model({authority:createSyntheticIdentityAuthority(async()=>observation({case:'no-effect'}))});m.set({...initial,subjectId:subject,currentAttempt:{attemptId:scope.attemptId,version:1,state:'partial',challengeState:'uncertain',digest:'a'.repeat(64),issuedAtMs:now,expiresAtMs:now+5000}});const r=await m.service.execute([],{action:'resolve',cycleId:scope.cycleId,expectedVersion:1,attemptId:scope.attemptId});assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect==='confirmed');assert.equal(m.writes.length,1);});
test('divergent binding evidence never reaches a binding write',async()=>{const m=model({authority:createSyntheticIdentityAuthority(async()=>observation({case:'divergent',subjectId:subject,effect:'confirmed'}))});m.set({...initial,subjectId:subject,currentAttempt:{attemptId:scope.attemptId,version:1,state:'confirmed',challengeState:'issued',digest:'a'.repeat(64),issuedAtMs:now,expiresAtMs:now+5000}});assert.equal((await m.service.execute([],{action:'bind',cycleId:scope.cycleId,expectedVersion:1,attemptId:scope.attemptId})).kind,'conflict');assert.equal(m.writes.length,1);});

// I02-M1 service contract against synthetic persistence, NOT PostgreSQL execution.
for(const state of ['expired','revoked'] as const)test(`I02-M1 resolved effect stays ${state}, never prepared`,async()=>{
 const m=model();m.set({...initial,currentAttempt:{attemptId:scope.attemptId,version:1,state:'uncertain',challengeState:state,digest:'a'.repeat(64),issuedAtMs:now-6000,expiresAtMs:now-1000}});
 const original=m.deps.persist;
 const service=createContainedIdentityInvitations({...m.deps,persist:async(w,s)=>{const r=await original(w,s);if(w.action==='resolve'){m.set({...m.get(),currentAttempt:{...m.get().currentAttempt!,challengeState:state}});return {kind:'committed',receipt:{action:w.action,actorUserId:w.actorUserId,operationId:w.operationId,snapshot:m.get()}};}return r;}});
 const r=await service.execute([],{action:'resolve',cycleId:scope.cycleId,expectedVersion:1,attemptId:scope.attemptId});
 assert.equal(r.kind,'reconciled');assert.equal(m.get().currentAttempt?.state,'confirmed');assert.equal(m.get().currentAttempt?.challengeState,state);assert.equal(m.get().linked,false);assert.equal(m.dispatches(),0);
});
test('I02-M1 source separates audit record/resolve from challenge eligibility',()=>{
 const s=readFileSync('supabase/migrations/20261210010000_auth_identity_provenance.sql','utf8');
 assert.match(s,/action not in \('record','resolve'\) and \(c.state/);
 assert.match(s,/next_challenge_state:=case when c.state='revoked' then 'revoked' when c.expires_at_ms<=now_ms or c.state='expired' then 'expired'/);
});

function auditModel(challengeState:'expired'|'revoked',o:Partial<SyntheticObservation>,prior:'uncertain'|'partial'='uncertain'){
 let seq=700;const m=model({authority:createSyntheticIdentityAuthority(async()=>observation({...o,reference:id(++seq)}))});
 m.set({...initial,subjectId:prior==='partial'?subject:null,currentAttempt:{attemptId:scope.attemptId,version:1,state:prior,challengeState,digest:'a'.repeat(64),issuedAtMs:now-6000,expiresAtMs:challengeState==='expired'?now-1000:now+1000}});
 const persist:ProvenanceDependencies['persist']=async w=>{m.writes.push(w);let s=m.get();if(w.action!=='inspect'){
  if(w.attemptId!==scope.attemptId||w.version!==1||w.expectedVersion!==1)return {kind:'refused',reason:'conflict',rollback:'confirmed'};
  if(w.action!=='resolve')return {kind:'refused',reason:'unavailable',rollback:'confirmed'};
  const state=w.observation?.case==='no-effect'?'failed':w.observation?.case==='identity-only'?'partial':w.observation?.effect==='confirmed'?'confirmed':'uncertain';
  s={...s,subjectId:w.observation?.subjectId??s.subjectId,currentAttempt:{...s.currentAttempt!,state}};m.set(s);
 }return {kind:'committed',receipt:{action:w.action,actorUserId:w.actorUserId,operationId:w.operationId,snapshot:s}};};
 return {...m,service:createContainedIdentityInvitations({...m.deps,persist})};
}
const resolve={action:'resolve',cycleId:scope.cycleId,expectedVersion:1,attemptId:scope.attemptId};
for(const challenge of ['expired','revoked'] as const){
 for(const kind of ['no-effect','created-by-attempt','identity-only','indeterminate'] as const)test(`I02-M1 ${challenge} audit observation ${kind}`,async()=>{
  const known=kind==='created-by-attempt'||kind==='identity-only',m=auditModel(challenge,{case:kind,subjectId:known?subject:null,effect:known?'confirmed':kind==='no-effect'?'none':'indeterminate'});
  const before=m.get().currentAttempt!,r=await m.service.execute([],resolve);
  assert.equal(r.kind,['no-effect','created-by-attempt'].includes(kind)?'reconciled':'reconciliation-required');
  const after=m.get().currentAttempt!;assert.equal(after.challengeState,challenge);assert.equal(after.digest,before.digest);assert.equal(after.expiresAtMs,before.expiresAtMs);assert.equal(m.get().linked,false);assert.equal(m.dispatches(),0);
  assert.deepEqual(m.writes.map(w=>w.action),['inspect','resolve']);assert.ok(!m.writes.some(w=>['bind','verify','reserve'].includes(w.action)));
 });
 for(const action of ['bind','verify'] as const)test(`I02-M1 ${challenge} denies ${action} despite known effect`,async()=>{
  const m=auditModel(challenge,{case:'created-by-attempt',subjectId:subject,effect:'confirmed'});m.set({...m.get(),linked:true,subjectId:subject,currentAttempt:{...m.get().currentAttempt!,state:'confirmed'}});
  const r=await m.service.execute([],{...resolve,action,...(action==='verify'?{secret:'a'.repeat(43)}:{})});assert.equal(r.kind,'conflict');assert.deepEqual(m.writes.map(w=>w.action),['inspect']);
 });
 test(`I02-M1 ${challenge} contradiction cannot erase partial`,async()=>{
  const m=auditModel(challenge,{case:'no-effect',subjectId:null,effect:'none'},'partial');const r=await m.service.execute([],resolve);
  assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect==='confirmed');assert.equal(m.get().currentAttempt?.state,'partial');assert.equal(m.writes.length,1);
 });
}
for(const o of [{case:'indeterminate' as const,effect:'indeterminate' as const,validUntilMs:now},{case:'divergent' as const,subjectId:id(800),effect:'confirmed' as const}])test('I02-M1 insufficient/divergent audit never qualifies '+o.case,async()=>{
 const m=auditModel('expired',o,'partial');assert.notEqual((await m.service.execute([],resolve)).kind,'reconciled');assert.equal(m.writes.length,1);
});
for(const patch of [{attemptId:id(801)},{expectedVersion:2},{cycleId:id(802)}])test('I02-M1 rejects mismatched audit target '+JSON.stringify(patch),async()=>{
 const m=auditModel('expired',{case:'no-effect',subjectId:null,effect:'none'});assert.notEqual((await m.service.execute([],{...resolve,...patch})).kind,'reconciled');assert.equal(m.writes.length,1);
});
test('I02-M1 terminal cycle refuses mutation and keeps its current snapshot',async()=>{
 const m=auditModel('revoked',{case:'no-effect',subjectId:null,effect:'none'});m.set({...m.get(),terminal:true});assert.equal((await m.service.execute([],resolve)).kind,'terminal');assert.equal(m.writes.length,1);assert.equal(m.get().terminal,true);
});
test('I02-M1 unresolved effect cannot authorize a new reservation',async()=>{
 const m=auditModel('expired',{case:'indeterminate',subjectId:null,effect:'indeterminate'});await m.service.execute([],resolve);
 assert.equal((await m.service.execute([],{...invite,previousAttemptId:scope.attemptId,reconciliationConfirmed:true})).kind,'conflict');assert.equal(m.dispatches(),0);assert.ok(!m.writes.some(w=>w.action==='reserve'));
});
test('I02-M1 absent administrator never invokes audit persistence',async()=>{
 const m=auditModel('expired',{case:'no-effect',subjectId:null,effect:'none'});const service=createContainedIdentityInvitations({...m.deps,currentAccount:{query:async()=>({kind:'forbidden'})}});
 assert.equal((await service.execute([],resolve)).kind,'unauthorized');assert.equal(m.writes.length,0);
});

test('I02-M1 expiry during reservation ACK prevents challenge handoff',async()=>{
 const m=model(),original=m.deps.persist;
 const service=createContainedIdentityInvitations({...m.deps,persist:async(w,s)=>{const r=await original(w,s);if(w.action==='reserve')m.clock(now+5000);return r;}});
 const r=await service.execute([],invite);assert.equal(r.kind,'reconciliation-required');assert.ok('externalEffect'in r&&r.externalEffect==='none');assert.equal(m.dispatches(),0);assert.equal(m.get().currentAttempt?.state,'processing');
});
test('I02-M1 late qualified record acknowledges audit without preparing expired challenge',async()=>{
 let ref=900;const m=model();const original=m.deps.persist;
 const authority=createSyntheticIdentityAuthority(async(c,_s,capsule)=>{if(c.purpose==='inspect')return observation({reference:id(++ref)});assert.ok(capsule);takeSyntheticChallenge(capsule);m.clock(now+5000);return observation({case:'created-by-attempt',subjectId:subject,effect:'confirmed',reference:id(++ref)});});
 const service=createContainedIdentityInvitations({...m.deps,authority,persist:async(w,s)=>{const r=await original(w,s);if(w.action==='record'){m.set({...m.get(),currentAttempt:{...m.get().currentAttempt!,challengeState:'expired'}});return {kind:'committed',receipt:{action:w.action,actorUserId:w.actorUserId,operationId:w.operationId,snapshot:m.get()}};}return r;}});
 const r=await service.execute([],invite);assert.equal(r.kind,'reconciled');assert.equal(m.get().currentAttempt?.challengeState,'expired');assert.equal(m.get().linked,false);assert.deepEqual(m.writes.map(w=>w.action),['inspect','reserve','record']);
});
test('I02-M1 contradictory classification with matching subject never reaches resolution write',async()=>{
 const m=auditModel('expired',{case:'divergent',subjectId:subject,effect:'confirmed'},'partial');const r=await m.service.execute([],resolve);assert.equal(r.kind,'reconciliation-required');assert.equal(m.writes.length,1);
});

test('I02-M1 direct binding guard requires an issued unexpired challenge independently of audit effect',()=>{
 const s=readFileSync('supabase/migrations/20261210010000_auth_identity_provenance.sql','utf8');
 const guard=s.slice(s.indexOf('create function cms_private.guard_cycle_subject_link'),s.indexOf('create trigger cycle_subject_guard'));
 assert.match(guard,/join cms_private.cycle_invitation_challenges c using\(attempt_id\)/);assert.match(guard,/c.state='issued' and c.expires_at_ms>floor\(extract\(epoch from clock_timestamp\(\)\)\*1000\)::bigint/);
});
