import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAdminUserRegistration, registrationEmailKey, registrationMessages } from '../server/cms/adminUserRegistration.ts';
import type { RegistrationDependencies,RegistrationWrite } from '../server/cms/adminUserRegistration.ts';
const a='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
const fields={firstName:' Ana ',lastName:' Maria ',email:' Ana.Silva+Aluno@Example.invalid ',role:'student' as const};
const account={userId:a,role:'administrator' as const,status:'active' as const};
const receipt=(w:RegistrationWrite,decision='accepted')=>({registration_id:w.registrationId,actor_user_id:w.actorUserId,email:w.email,email_key:registrationEmailKey(w.email),display_name:w.displayName,first_name:w.firstName,last_name:w.lastName,profile_id:decision==='accepted'?id:null,role:w.role,photo_requested:w.photoRequested,status:'pending_invitation',version:1,decision});
function setup(overrides:Partial<RegistrationDependencies>={}){
 const writes:RegistrationWrite[]=[];
 const r=createAdminUserRegistration({deadlineMs:1000,currentAccount:{query:async()=>({kind:'current',account})},newRegistrationId:()=>id,inspectIdentity:async emailKey=>({kind:'absent',emailKey}),persist:async w=>{writes.push(w);return {kind:'committed',receipt:receipt(w)};},...overrides});return {r,writes};
}
for(const role of ['student','administrator'] as const)test(`authorized ${role} registration creates only pending intent`,async()=>{
 const {r,writes}=setup();const out=await r.register([],{...fields,role});
 assert.deepEqual(out,{kind:'accepted',registrationId:id,profileId:id,role,status:'pending_invitation',photoPersisted:false});
 assert.equal(writes[0].displayName,'Ana Maria');assert.equal(writes[0].email,'Ana.Silva+Aluno@Example.invalid');assert.equal(writes[0].actorUserId,a);assert.ok(Object.isFrozen(writes[0]));
 assert.ok(!('authUserId' in writes[0]));assert.match(registrationMessages.accepted,/ainda não enviado/);
});
test('no default binding',async()=>assert.deepEqual(await createAdminUserRegistration().register([],fields),{kind:'unavailable'}));
test('surname optional, first name required, no displayName split',async()=>{
 const {r,writes}=setup();assert.equal((await r.register([],{...fields,lastName:''})).kind,'accepted');assert.equal(writes[0].displayName,'Ana');assert.equal((await r.register([],{...fields,firstName:''})).kind,'invalid-data');
});
for(const [name,patch] of [
 ['bad email',{email:'wrong'}],['invalid role',{role:'owner'}],['password',{password:'do not accept'}],['actor injection',{actorUserId:a}],['status injection',{status:'active'}],['Auth ID injection',{authUserId:id}],['blank name',{firstName:' '}],['control in name',{firstName:'A\u0001'}],['long name',{firstName:'A'.repeat(201)}],['photo path',{photo:'/private/photo.png'}],
] as const)test(`${name} rejected without persistence`,async()=>{
 const {r,writes}=setup();assert.deepEqual(await r.register([],{...fields,...patch}),{kind:'invalid-data'});assert.equal(writes.length,0);
});
for(const [name,auth] of [
 ['student',{kind:'current',account:{...account,role:'student'}}],['pending',{kind:'current',account:{...account,status:'pending_invitation'}}],['disabled',{kind:'current',account:{...account,status:'disabled'}}],['missing',{kind:'forbidden'}],['incompatible ID',{kind:'current',account:{...account,userId:'invalid'}}],['unauthenticated',{kind:'unauthenticated'}],['inconclusive',{kind:'unavailable'}],
] as const)test(`${name} executor cannot reserve`,async()=>{
 const {r,writes}=setup({currentAccount:{query:async()=>auth} as RegistrationDependencies['currentAccount']});assert.notEqual((await r.register([],fields)).kind,'accepted');assert.equal(writes.length,0);
});
test('normalization is conservative conflict blocking, preserving aliases/dots/Unicode',()=>{
 assert.equal(registrationEmailKey(' A.B+Alias@EXAMPLE.invalid '),'a.b+alias@example.invalid');assert.notEqual(registrationEmailKey('a.b@x.invalid'),registrationEmailKey('ab@x.invalid'));assert.notEqual(registrationEmailKey('a+x@x.invalid'),registrationEmailKey('a@x.invalid'));assert.equal(registrationEmailKey('Ü@X.invalid'),'Ü@x.invalid');
});
for(const state of ['active','pending_invitation','disabled'])test(`existing CMS ${state} represented by authoritative lookup blocks duplicate`,async()=>{
 const {r,writes}=setup({inspectIdentity:async emailKey=>({kind:'cms-existing',emailKey})});assert.deepEqual(await r.register([],fields),{kind:'duplicate-email'});assert.equal(writes.length,0);
});
for(const kind of ['auth-existing','inconclusive','unavailable'])test(`Auth ${kind} never treated as absent or automatically associated`,async()=>{
 const {r,writes}=setup({inspectIdentity:async emailKey=>({kind,emailKey})});assert.deepEqual(await r.register([],fields),{kind:kind==='auth-existing'?'auth-reconciliation-required':'unavailable'});assert.equal(writes.length,0);
});
test('Auth query failure and mismatched observation do not establish absence',async()=>{
 for(const inspectIdentity of [async()=>{throw Error('secret Auth error');},async()=>({kind:'absent',emailKey:'different'})]){
  const {r,writes}=setup({inspectIdentity});assert.deepEqual(await r.register([],fields),{kind:'unavailable'});assert.equal(writes.length,0);
 }
});
for(const decision of ['duplicate-email','auth-reconciliation-required'])test(`DB authoritative recheck ${decision} overrides preliminary absence`,async()=>{
 const {r}=setup({persist:async w=>({kind:'committed',receipt:receipt(w,decision)})});assert.deepEqual(await r.register([],fields),{kind:decision});
});
test('invalid committed receipt and timeout after dispatch remain uncertain without replay',async()=>{
 let calls=0;const {r}=setup({persist:async w=>{calls++;return {kind:'committed',receipt:{...receipt(w),actor_user_id:id}};}});
 assert.deepEqual(await r.register([],fields),{kind:'uncertain',registrationId:id});assert.equal(calls,1);
 const slow=setup({deadlineMs:20,persist:()=>new Promise(()=>{})});assert.deepEqual(await slow.r.register([],fields),{kind:'uncertain',registrationId:id});
});
test('conflict/authorization require rollback confirmation',async()=>{
 for(const reason of ['conflict','unauthorized'] as const){const {r}=setup({persist:async()=>({kind:'rejected',rollback:'confirmed',reason})});assert.deepEqual(await r.register([],fields),{kind:reason});}
});
test('transport failure after dispatch remains uncertain',async()=>{
 const {r}=setup({persist:async()=>{throw Error('lost COMMIT');}});assert.deepEqual(await r.register([],fields),{kind:'uncertain',registrationId:id});
});
test('optional PNG/JPEG validated locally and never persisted as file bytes',async()=>{
 const png=new File([new Uint8Array([137,80,78,71,13,10,26,10])],'photo.png',{type:'image/png'});
 const jpg=new File([new Uint8Array([255,216,255])],'photo.jpg',{type:'image/jpeg'});
 for(const photo of [png,jpg]){const {r,writes}=setup();assert.equal((await r.register([],{...fields,photo})).kind,'accepted');assert.equal(writes[0].photoRequested,true);assert.ok(!('photo' in writes[0]));}
 for(const photo of [new File(['bad'],'photo.png',{type:'image/png'}),new File(['svg'],'photo.svg',{type:'image/svg+xml'}),new File([new Uint8Array(2*1024*1024+1)],'photo.jpg',{type:'image/jpeg'})]){
  const {r,writes}=setup();assert.deepEqual(await r.register([],{...fields,photo}),{kind:'invalid-data'});assert.equal(writes.length,0);
 }
});
test('caller role mutation during await cannot change intended role',async()=>{
 const input:{firstName:string;lastName:string;email:string;role:string}={...fields};const {r,writes}=setup({inspectIdentity:async emailKey=>{input.role='administrator';return {kind:'absent',emailKey};}});
 assert.equal((await r.register([],input)).kind,'accepted');assert.equal(writes[0].role,'student');
});
test('static pending schema never grants admission, membership, account/Auth creation or public execution',()=>{
 const sql=readFileSync('supabase/migrations/20261208010000_admin_user_registration.sql','utf8');
 assert.match(sql,/stored unique/);assert.match(sql,/on conflict\(email_key\) do nothing/);assert.match(sql,/state='pending_invitation'/);
 assert.doesNotMatch(sql,/insert into (?:public\.(?:accounts|cms_admins)|auth\.users)|\bgrant\s+(?:all|select|execute|usage)|create policy|create role/i);
 assert.match(sql,/public.cms_admins,public.accounts in share row exclusive mode nowait/);assert.match(sql,/a.role='administrator' and a.status='active'/);assert.match(sql,/row_security_active\('auth.users'::regclass\)/);
 assert.match(sql,/revoke all on function/);assert.match(sql,/email_conflict_key/);
 const source=readFileSync('server/cms/adminUserRegistration.ts','utf8');assert.doesNotMatch(source,/inviteUserByEmail|createUser\(|fetch\(|sendEmail|setPassword/);
 assert.doesNotMatch(readFileSync('api/cms.ts','utf8'),/adminUserRegistration|reserve_user_registration/);
});

// Wire-protocol simulation only; never opens a PostgreSQL connection.
import { createPostgresAdminUserRegistration, REGISTRATION_RUNTIME_ROLE } from '../server/cms/postgresAdminUserRegistration.ts';
import type { PostgresSession, PostgresResult } from '../server/als/postgresRevocation.ts';
const wireWrite:RegistrationWrite={registrationId:id,actorUserId:a,email:'New@Example.invalid',displayName:'Name',firstName:'Name',lastName:'',role:'administrator',photoRequested:false};
function wire(fail?:{at:string;code?:string;state?:PostgresResult['transactionStatus']}) {
 const calls:string[]=[];let discarded=0;
 const session:PostgresSession={initialTransactionStatus:'idle',discard:()=>{discarded++;},query:async sql=>{
  calls.push(sql);if(fail&&sql.startsWith(fail.at)&&fail.code)throw Object.assign(Error('synthetic refusal'),{code:fail.code});
  const command=sql.startsWith('BEGIN')?'BEGIN':sql==='COMMIT'?'COMMIT':sql==='ROLLBACK'?'ROLLBACK':'SELECT';
  const transactionStatus=fail&&sql.startsWith(fail.at)&&fail.state?fail.state:sql==='COMMIT'||sql==='ROLLBACK'?'idle':'transaction';
  const rows=sql.includes('AS role, session_user')?[{role:REGISTRATION_RUNTIME_ROLE,login:REGISTRATION_RUNTIME_ROLE,database:'postgres',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,rolinherit:false,memberships:false,read_only:false,isolation:'read committed',search_path:'pg_catalog',statement_timeout_ms:100}]:sql.includes('reserve_user_registration')?[{receipt:receipt(wireWrite)}]:[];
  return {command,transactionStatus,rows,rowCount:rows.length};
 }};
 return {session,calls,discarded:()=>discarded};
}
test('wire adapter commits only after COMMIT and idle acknowledgement',async()=>{
 const x=wire();const result=await createPostgresAdminUserRegistration({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.equal(result.kind,'committed');assert.equal(x.calls.at(-1),'COMMIT');assert.equal(x.discarded(),1);
});
for(const [code,reason] of [['42501','unauthorized'],['55000','unavailable'],['55P03','conflict'],['22023','invalid-data']] as const)test(`wire SQL ${code} requires acknowledged rollback`,async()=>{
 const x=wire({at:'SELECT cms_private.reserve_user_registration',code});
 const result=await createPostgresAdminUserRegistration({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.deepEqual(result,{kind:'rejected',rollback:'confirmed',reason});assert.equal(x.calls.at(-1),'ROLLBACK');
});
for(const fail of [{at:'COMMIT',code:'08006'},{at:'COMMIT',state:'transaction' as const},{at:'SELECT cms_private.reserve_user_registration',code:'23505'}])test(`wire uncertain effect ${JSON.stringify(fail)} has no retry`,async()=>{
 const x=wire(fail);const result=await createPostgresAdminUserRegistration({connector:{connect:async()=>x.session},statementTimeoutMs:100}).persist(wireWrite,new AbortController().signal);
 assert.deepEqual(result,{kind:'uncertain'});assert.equal(x.calls.filter(s=>s.includes('reserve_user_registration')).length,1);assert.equal(x.discarded(),1);
});
