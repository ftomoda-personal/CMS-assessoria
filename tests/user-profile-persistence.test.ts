import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createUserProfilePersistence,validatePersistentPhoto,parseProfileReceipt,photoObjectKey } from '../server/cms/userProfilePersistence.ts';
import type { CanonicalUserProfile,ProfileDependencies,PhotoBinding,ProfileWrite,ProfileReceipt } from '../server/cms/userProfilePersistence.ts';
import { createRegistrationWithProfile } from '../server/cms/registrationWithProfile.ts';
import { createAdminUserRegistration } from '../server/cms/adminUserRegistration.ts';
import { createPostgresUserProfilePersistence, PROFILE_RUNTIME_ROLE } from '../server/cms/postgresUserProfilePersistence.ts';
import type { PostgresSession,PostgresResult } from '../server/als/postgresRevocation.ts';
const actor='11111111-1111-4111-8111-111111111111',pid='22222222-2222-4222-8222-222222222222',rid='33333333-3333-4333-8333-333333333333',uid='44444444-4444-4444-8444-444444444444';
const id=(n:number)=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const copy=<T>(v:T):T=>structuredClone(v);
// Structural fragments only; not decoded real PNG/JPEG or personal photos.
function png(size=58){const a=new Uint8Array(size);a.set([137,80,78,71,13,10,26,10]);const d=new DataView(a.buffer);d.setUint32(8,13);a.set([73,72,68,82],12);d.setUint32(16,1);d.setUint32(20,1);d.setUint32(33,size-57);a.set([73,68,65,84],37);a.set([73,69,78,68],size-8);return new File([a],'f.png',{type:'image/png'});}
const jpeg=()=>new File([new Uint8Array([255,216,255,192,0,11,8,0,1,0,1,1,1,17,0,255,218,0,8,1,1,0,0,63,0,0,255,217])],'f.jpg',{type:'image/jpeg'});
function model() {
 let profile:CanonicalUserProfile={profileId:pid,registrationId:rid,accountUserId:null,version:1,firstName:'João Pedro',lastName:'da Conceição',legacyDisplayName:'João Pedro da Conceição',namesComplete:true,photoState:'none',photo:null};
 let operation:ProfileReceipt['operation']=null,n=0,puts=0;const writes:ProfileWrite[]=[];const objects=new Map<string,Uint8Array>();
 const receipt=(w:ProfileWrite):ProfileReceipt=>copy({action:w.action,actorUserId:w.actorUserId,profile,operation});
 const persist:ProfileDependencies['persist']=async w=>{
  writes.push(w);if(w.actorUserId!==actor)return {kind:'rejected',rollback:'confirmed',reason:'unauthorized'};if(w.profileId!==pid)return {kind:'rejected',rollback:'confirmed',reason:'not-found'};
  if(w.action==='reserve'){
   if(profile.photoState==='confirmed'||w.binding?.expectedVersion!==profile.version||operation&&operation.state!=='failed')return {kind:'rejected',rollback:'confirmed',reason:'conflict'};
   operation={binding:w.binding,state:'processing'};profile={...profile,version:profile.version+1,photoState:'reconciliation-required'};
  } else if(w.action==='finish'){
   if(!operation||operation.state!=='processing'||w.binding?.operationId!==operation.binding.operationId||profile.version!==operation.binding.expectedVersion+1)return {kind:'rejected',rollback:'confirmed',reason:'conflict'};
   operation={...operation,state:w.outcome==='stored'?'confirmed':w.outcome!};
   profile={...profile,version:profile.version+1,photoState:w.outcome==='stored'?'confirmed':'reconciliation-required',photo:w.outcome==='stored'?{...operation.binding,container:'cms-profile-private'}:null};
  }
  return {kind:'committed',receipt:receipt(w)};
 };
 const deps:ProfileDependencies={deadlineMs:500,newOperationId:()=>id(++n),currentAccount:{query:async()=>({kind:'current',account:{userId:actor,role:'administrator',status:'active'}})},persist,
  storage:{put:async(b,bytes)=>{assert.ok(!objects.has(b.objectKey));objects.set(b.objectKey,new Uint8Array(bytes));puts++;return {kind:'stored',binding:b};}}};
 return {deps,writes,objects,get:()=>copy(profile),set:(p:Partial<CanonicalUserProfile>)=>{profile={...profile,...copy(p)};},puts:()=>puts,receipt};
}
const run=(m:ReturnType<typeof model>,overrides:Partial<ProfileDependencies>={})=>createUserProfilePersistence({...m.deps,...overrides});
const input=(photo:File|null=png())=>({profileId:pid,photo});
test('absence is valid, performs no upload and does not manufacture a reference',async()=>{
 const m=model();assert.deepEqual(await run(m).photo([],input(null)),{kind:'absent'});assert.equal(m.puts(),0);assert.equal(m.get().photo,null);
});
for(const file of [png(),jpeg(),png(2*1024*1024)])test(`partial structural validation accepts ${file.type} ${file.size}`,async()=>{
 const p=await validatePersistentPhoto(file);assert.ok(p);assert.equal(p.size,file.size);assert.equal(p.sha256.length,64);
});
for(const file of [new File([],'f.png',{type:'image/png'}),png(2*1024*1024+1),new File(['bad'],'f.png',{type:'image/png'}),new File([new Uint8Array([137,80,78,71,13,10,26,10])],'f.png',{type:'image/png'}),new File(['svg'],'f.svg',{type:'image/svg+xml'}),new File([new Uint8Array([255,216,255])],'f.jpg',{type:'image/jpeg'}),new File([new Uint8Array([255,216,255,224,0,200,255,217])],'f.jpg',{type:'image/jpeg'}),new File([await png().arrayBuffer()],'f.jpg',{type:'image/jpeg'})])test(`invalid/empty/oversize/mismatched photo ${file.type}/${file.size} blocked`,async()=>{
 const m=model();assert.equal(await validatePersistentPhoto(file),null);assert.equal((await run(m).photo([],input(file))).kind,'invalid-data');assert.equal(m.writes.length,0);assert.equal(m.puts(),0);
});
test('zero PNG dimensions and missing terminator are evident invalidity, not dimension policy',async()=>{
 const bytes=new Uint8Array(await png().arrayBuffer());new DataView(bytes.buffer).setUint32(16,0);assert.equal(await validatePersistentPhoto(new File([bytes],'f.png',{type:'image/png'})),null);
 const j=new Uint8Array(await jpeg().arrayBuffer());j[j.length-1]=0;assert.equal(await validatePersistentPhoto(new File([j],'f.jpg',{type:'image/jpeg'})),null);
});
test('default no binding; client reference/URL/actor fields invalid',async()=>{
 assert.equal((await createUserProfilePersistence().photo([],input())).kind,'unavailable');
 for(const patch of [{actorUserId:actor},{objectKey:'public/photo.png'},{url:'https://synthetic.invalid/public/f.png'},{profileId:'bad'},{photo:'base64'}])assert.equal((await run(model()).photo([],{...input(),...patch})).kind,'invalid-data');
});
for(const auth of [{kind:'forbidden'},{kind:'unavailable'},{kind:'current',account:{userId:actor,role:'student',status:'active'}},{kind:'current',account:{userId:actor,role:'administrator',status:'disabled'}}])test(`photo persistence authorization ${JSON.stringify(auth)}`,async()=>{
 const m=model();assert.notEqual((await run(m,{currentAccount:{query:async()=>auth} as ProfileDependencies['currentAccount']}).photo([],input())).kind,'confirmed');assert.equal(m.puts(),0);
});
test('confirmed private object is associated only after persistent reference receipt',async()=>{
 const m=model();const result=await run(m).photo([],input());assert.equal(result.kind,'confirmed');assert.deepEqual(m.writes.map(w=>w.action),['inspect','reserve','finish']);
 assert.equal(m.get().photoState,'confirmed');assert.equal(m.objects.size,1);assert.ok(m.get().photo?.objectKey.startsWith('profiles/'+pid+'/'));assert.ok(!('url' in m.get().photo!));
});
for(const kind of ['failed-no-effect','uncertain','partial'])test(`storage ${kind} remains unavailable as photo`,async()=>{
 const m=model();let calls=0;const result=await run(m,{storage:{put:async b=>{calls++;return {kind,binding:b};}}}).photo([],input());
 assert.equal(result.kind,kind==='failed-no-effect'?'failed':'uncertain');assert.equal(m.get().photo,null);assert.equal(m.get().photoState,'reconciliation-required');assert.equal(calls,1);
});
for(const patch of [{profileId:uid},{objectKey:'profiles/other/image.png'},{size:99},{mediaType:'image/jpeg'},{sha256:'0'.repeat(64)},{operationId:uid}])test(`mismatched object/metadata ${JSON.stringify(patch)} never confirms`,async()=>{
 const m=model();const result=await run(m,{storage:{put:async b=>({kind:'stored',binding:{...b,...patch}})}}).photo([],input());assert.equal(result.kind,'uncertain');assert.equal(m.get().photo,null);
});
test('storage exception and timeout do not mean failed without effect, and never retry',async()=>{
 for(const timeout of [false,true]) {const m=model();let calls=0;
  const result=await run(m,{deadlineMs:25,storage:{put:async()=>{calls++;if(timeout)return new Promise(()=>{});throw Error('lost storage response');}}}).photo([],input());
  assert.equal(result.kind,'uncertain');assert.equal(calls,1);assert.equal(m.get().photo,null);
 }
});
test('known stored object with local persistence failure is unassociated, never auto-deleted',async()=>{
 const m=model(),p=m.deps.persist;const result=await run(m,{persist:async(w,s)=>w.action==='finish'?{kind:'uncertain'}:p(w,s)}).photo([],input());
 assert.equal(result.kind,'stored-unassociated');assert.equal(m.objects.size,1);assert.equal(m.get().photo,null);assert.equal(m.puts(),1);assert.ok(!('delete' in m.deps.storage));
});
test('lost reservation ACK prevents storage; result/metadata mismatch prevents reference success',async()=>{
 const m=model(),p=m.deps.persist;
 assert.equal((await run(m,{persist:async(w,s)=>{const result=await p(w,s);return w.action==='reserve'?{kind:'uncertain'}:result;}}).photo([],input())).kind,'uncertain');assert.equal(m.puts(),0);
 const n=model(),q=n.deps.persist;
 const result=await run(n,{persist:async(w,s)=>{const r=await q(w,s);return w.action==='finish'&&r.kind==='committed'?{...r,receipt:{...r.receipt as ProfileReceipt,actorUserId:uid}}:r;}}).photo([],input());
 assert.equal(result.kind,'stored-unassociated');
});
test('uncertain upload blocks another upload; known no-effect failure permits only explicit new command',async()=>{
 const m=model();await run(m,{storage:{put:async b=>({kind:'uncertain',binding:b})}}).photo([],input());assert.equal((await run(m).photo([],input())).kind,'conflict');assert.equal(m.puts(),0);
 const n=model();await run(n,{storage:{put:async b=>({kind:'failed-no-effect',binding:b})}}).photo([],input());assert.equal(n.puts(),0);assert.equal((await run(n).photo([],input())).kind,'confirmed');assert.equal(n.puts(),1);
});
test('null input cannot silently discard a previous photo request',async()=>{
 const m=model();m.set({photoState:'requested'});assert.equal((await run(m).photo([],input(null))).kind,'reconciliation-required');assert.equal(m.get().photoState,'requested');
});
test('concurrent initial uploads yield one owned key; a confirmed photo requires future explicit replacement',async()=>{
 const m=model(),r=run(m);const results=await Promise.all([r.photo([],input()),r.photo([],input())]);assert.equal(results.filter(x=>x.kind==='confirmed').length,1);assert.equal(m.puts(),1);
 assert.equal((await r.photo([],input())).kind,'conflict');assert.equal(m.puts(),1);
});
test('linking during storage keeps names but forces reconciliation on version conflict',async()=>{
 const m=model(),original=m.deps.storage;
 const result=await run(m,{storage:{put:async(b,bytes,s)=>{const out=await original.put(b,bytes,s);m.set({accountUserId:uid,version:m.get().version+1});return out;}}}).photo([],input());
 assert.equal(result.kind,'stored-unassociated');assert.equal(m.get().firstName,'João Pedro');assert.equal(m.get().lastName,'da Conceição');assert.equal(m.get().accountUserId,uid);
});
function registration(m:ReturnType<typeof model>){
 return createAdminUserRegistration({deadlineMs:500,currentAccount:m.deps.currentAccount,newRegistrationId:()=>rid,inspectIdentity:async emailKey=>({kind:'absent',emailKey}),persist:async w=>{
  m.set({firstName:w.firstName,lastName:w.lastName,legacyDisplayName:w.displayName,namesComplete:true,photoState:w.photoRequested?'requested':'none'});
  return {kind:'committed',receipt:{registration_id:w.registrationId,actor_user_id:w.actorUserId,email:w.email,email_key:w.email.toLowerCase(),display_name:w.displayName,first_name:w.firstName,last_name:w.lastName,profile_id:pid,role:w.role,photo_requested:w.photoRequested,status:'pending_invitation',version:1,decision:'accepted'}};
 }});
}
for(const [firstName,lastName] of [['João Pedro','da Conceição'],['Ana',''],['山田 太郎','Silva Ç']])test(`registration preserves separate name parts ${firstName}/${lastName}`,async()=>{
 const m=model();const result=await registration(m).register([],{firstName,lastName,email:'new@example.invalid',role:'student'});assert.equal(result.kind,'accepted');assert.equal(m.get().firstName,firstName);assert.equal(m.get().lastName,lastName);
});
test('first name remains required; old incomplete profile preserves display name without speculation',async()=>{
 const m=model();assert.equal((await registration(m).register([],{firstName:' ',lastName:'Silva',email:'new@example.invalid',role:'student'})).kind,'invalid-data');
 m.set({firstName:null,lastName:null,namesComplete:false,legacyDisplayName:'Nome Composto Sem Partes'});const w:ProfileWrite={action:'inspect',profileId:pid,actorUserId:actor};
 const p=parseProfileReceipt(m.receipt(w),w);assert.ok(p);assert.equal(p.profile.firstName,null);assert.equal(p.profile.lastName,null);assert.equal(p.profile.legacyDisplayName,'Nome Composto Sem Partes');
});
test('registration composition preserves committed names on photo failure and invokes no invitation policy',async()=>{
 const m=model(),composition=createRegistrationWithProfile({registration:registration(m),profiles:run(m,{storage:{put:async b=>({kind:'failed-no-effect',binding:b})}})});
 const result=await composition.register([],{firstName:'Ana Maria',lastName:'de Souza',email:'new@example.invalid',role:'administrator',photo:png()});
 assert.equal(result.registration.kind,'accepted');assert.equal(result.photo?.kind,'failed');assert.equal(result.invitation,'not-orchestrated');assert.equal(m.get().firstName,'Ana Maria');assert.equal(m.get().lastName,'de Souza');
});
test('composition without photo confirms absence and preserves optional surname',async()=>{
 const m=model();const result=await createRegistrationWithProfile({registration:registration(m),profiles:run(m)}).register([],{firstName:'Ana',lastName:'',email:'new@example.invalid',role:'student'});
 assert.equal(result.registration.kind,'accepted');assert.equal(result.photo?.kind,'absent');assert.equal(m.puts(),0);
});
test('canonical profile survives synthetic pending/active/resend/replay/revocation transitions without copying',async()=>{
 const m=model();await run(m).photo([],input());const original=m.get();
 // Model the new link trigger; activation/resend/replay/revocation write no profile.
 m.set({accountUserId:uid,version:original.version+1});
 for(const state of ['pending_invitation','active','resend','replay','disabled']){
  assert.equal(m.get().profileId,original.profileId,state);assert.equal(m.get().firstName,original.firstName,state);assert.equal(m.get().lastName,original.lastName,state);assert.deepEqual(m.get().photo,original.photo,state);
 }
});
test('SQL uses canonical profile and non-speculative history, preserves eligibility and private Storage boundary',()=>{
 const sql=readFileSync('supabase/migrations/20261209010000_user_profile_persistence.sql','utf8');
 assert.match(sql,/first_name text/);assert.match(sql,/last_name text/);assert.match(sql,/select a.user_id,null,null,a.display_name,false,'none'/);
 assert.match(sql,/after insert on cms_private.user_registration_intents/);assert.match(sql,/after insert or update of account_user_id/);
 assert.match(sql,/version<>o.expected_version\+1/);assert.match(sql,/foreign key\(photo_operation_id,profile_id\)/);
 assert.doesNotMatch(sql,/split_part|regexp_split|\bgrant\s+(?:all|select|execute|usage)|create policy|create role|insert into storage\.|create bucket|base64|https:\/\//i);
 assert.doesNotMatch(sql,/update public.accounts|delete from public.accounts|insert into public.cms_admins|delete from auth.users/i);
 for(const f of ['api/cms.ts','server/cms/currentAccountPreview.ts'])assert.doesNotMatch(readFileSync(f,'utf8'),/userProfilePersistence|registrationWithProfile|coordinate_user_profile/);
});
const wireBinding:PhotoBinding={operationId:id(1),profileId:pid,expectedVersion:1,objectKey:photoObjectKey(pid,id(1),'image/png'),mediaType:'image/png',size:58,sha256:'a'.repeat(64)};
const wireWrite:ProfileWrite={action:'reserve',profileId:pid,actorUserId:actor,binding:wireBinding};
function wire(fail?:{at:string;code?:string;state?:PostgresResult['transactionStatus']}) {
 const calls:string[]=[];let discarded=0;
 const m=model();m.set({version:2,photoState:'reconciliation-required'});
 const receipt:ProfileReceipt={action:'reserve',actorUserId:actor,profile:m.get(),operation:{binding:wireBinding,state:'processing'}};
 const session:PostgresSession={initialTransactionStatus:'idle',discard:()=>{discarded++;},query:async sql=>{
  calls.push(sql);if(fail&&sql.startsWith(fail.at)&&fail.code)throw Object.assign(Error('synthetic refusal'),{code:fail.code});
  const command=sql.startsWith('BEGIN')?'BEGIN':sql==='COMMIT'?'COMMIT':sql==='ROLLBACK'?'ROLLBACK':'SELECT';
  const transactionStatus=fail&&sql.startsWith(fail.at)&&fail.state?fail.state:sql==='COMMIT'||sql==='ROLLBACK'?'idle':'transaction';
  const rows=sql.includes('AS role, session_user')?[{role:PROFILE_RUNTIME_ROLE,login:PROFILE_RUNTIME_ROLE,database:'postgres',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,rolinherit:false,memberships:false,read_only:false,isolation:'read committed',search_path:'pg_catalog',statement_timeout_ms:100}]:sql.includes('coordinate_user_profile')?[{receipt}]:[];
  return {command,transactionStatus,rows,rowCount:rows.length};
 }};return {session,calls,discarded:()=>discarded};
}
test('profile adapter requires COMMIT acknowledgement and idle',async()=>{
 const x=wire();const result=await createPostgresUserProfilePersistence({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.equal(result.kind,'committed');assert.equal(x.calls.at(-1),'COMMIT');assert.equal(x.discarded(),1);
});
for(const [code,reason] of [['42501','unauthorized'],['55000','unavailable'],['55P03','conflict'],['23514','conflict'],['P0002','not-found']] as const)test(`profile SQL ${code} requires rollback`,async()=>{
 const x=wire({at:'SELECT cms_private.coordinate_user_profile',code});const result=await createPostgresUserProfilePersistence({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.deepEqual(result,{kind:'rejected',rollback:'confirmed',reason});assert.equal(x.calls.at(-1),'ROLLBACK');
});
for(const fail of [{at:'COMMIT',code:'08006'},{at:'COMMIT',state:'transaction' as const},{at:'SELECT cms_private.coordinate_user_profile',code:'23505'}])test(`profile uncertain ${JSON.stringify(fail)} no retry`,async()=>{
 const x=wire(fail);const result=await createPostgresUserProfilePersistence({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.deepEqual(result,{kind:'uncertain'});assert.equal(x.calls.filter(s=>s.includes('coordinate_user_profile')).length,1);
});
test('format signature alone and header without image data are insufficient',async()=>{
 const a=new Uint8Array(45);a.set([137,80,78,71,13,10,26,10]);const v=new DataView(a.buffer);v.setUint32(8,13);a.set([73,72,68,82],12);v.setUint32(16,1);v.setUint32(20,1);a.set([73,69,78,68],37);
 assert.equal(await validatePersistentPhoto(new File([a],'f.png',{type:'image/png'})),null);
 assert.equal(await validatePersistentPhoto(new File([new Uint8Array([255,216,255,224,0,2,255,217])],'f.jpg',{type:'image/jpeg'})),null);
});

test('composition never loses a committed registration when photo boundary throws',async()=>{
 const m=model();const composition=createRegistrationWithProfile({registration:registration(m),profiles:{photo:async()=>{throw Error('unavailable');}}});
 const result=await composition.register([],{firstName:'Ana',lastName:'',email:'new@example.invalid',role:'student',photo:png()});
 assert.equal(result.registration.kind,'accepted');assert.equal(result.photo?.kind,'uncertain');assert.equal(m.get().firstName,'Ana');
});

for(const action of ['inspect','reserve','finish'] as const)test(`L02 profile ${action} terminal refusal proves only current SQL rollback`,async()=>{const x=wire({at:'SELECT cms_private.coordinate_user_profile',code:'22024'});assert.deepEqual(await createPostgresUserProfilePersistence({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist({...wireWrite,action},new AbortController().signal),{kind:'terminal-refusal',rollback:'confirmed',currentTransactionEffect:'none'});assert.equal(x.calls.at(-1),'ROLLBACK');});
test('L02 profile unexpected COMMIT 22024 stays uncertain',async()=>{const x=wire({at:'COMMIT',code:'22024'});assert.equal((await createPostgresUserProfilePersistence({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal)).kind,'uncertain');});
for(const stage of ['inspect','reserve'] as const)test(`L02 profile terminal ${stage} occurs before put`,async()=>{const m=model(),persist=m.deps.persist;assert.equal((await run(m,{persist:async(w,s)=>w.action===stage?{kind:'terminal-refusal',rollback:'confirmed',currentTransactionEffect:'none'}:persist(w,s)}).photo([],input())).kind,'conflict');assert.equal(m.puts(),0);});
for(const outcome of ['stored','uncertain','failed-no-effect'] as const)test(`L02 terminal finish preserves Storage ${outcome}`,async()=>{
 const m=model(),persist=m.deps.persist;const r=await run(m,{persist:async(w,s)=>w.action==='finish'?{kind:'terminal-refusal',rollback:'confirmed',currentTransactionEffect:'none'}:persist(w,s),storage:{put:async b=>({kind:outcome,binding:b})}}).photo([],input());
 assert.equal(r.kind,outcome==='stored'?'stored-unassociated':outcome==='uncertain'?'uncertain':'reconciliation-required');assert.ok('operationId'in r&&r.operationId);assert.equal(m.get().photo,null);
});
test('L02 profile rollback ACK loss preserves uncertainty',async()=>{const x=wire({at:'SELECT cms_private.coordinate_user_profile',code:'22024'}),original=x.session.query;const session:PostgresSession={...x.session,query:async(sql,p,s)=>{if(sql==='ROLLBACK')throw Error('lost rollback');return original(sql,p,s);}};assert.equal((await createPostgresUserProfilePersistence({connector:{connect:async()=>session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal)).kind,'uncertain');});
