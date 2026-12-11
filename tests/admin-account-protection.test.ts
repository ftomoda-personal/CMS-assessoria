import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCurrentAccountService } from '../server/cms/currentAccount.ts';
import type { ExplicitTokenAuth } from '../server/cms/supabaseAccountAuthority.ts';
import { createAdminAccountProtection, managementEditOutcome } from '../server/cms/adminAccountProtection.ts';
import type { ManagementDependencies, ManagementWrite } from '../server/cms/adminAccountProtection.ts';
import { createPostgresAdminAccountProtection, MANAGEMENT_RUNTIME_ROLE } from '../server/cms/postgresAdminAccountProtection.ts';
import type { PostgresSession,PostgresResult } from '../server/als/postgresRevocation.ts';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',op='33333333-3333-4333-8333-333333333333';
const account={userId:a,role:'administrator' as const,status:'active' as const};
const intent={command:'change-role' as const,targetUserId:b,role:'student' as const};
const write:ManagementWrite={operationId:op,actorUserId:a,targetUserId:b,command:'change-role',role:'student'};
const receipt=(w:ManagementWrite)=>({operation_id:w.operationId,actor_user_id:w.actorUserId,target_user_id:w.targetUserId,command:w.command,requested_role:w.role,role:w.role??'student',status:w.command==='disable'?'disabled':'active',changed:true});
function service(overrides:Partial<ManagementDependencies>={}) {
 return createAdminAccountProtection({deadlineMs:500,newOperationId:()=>op,currentAccount:{query:async()=>({kind:'current',account})},execute:async w=>({kind:'committed',receipt:receipt(w)}),...overrides});
}
for(const command of ['change-role','disable'] as const)test(`active admin ${command} binds verified actor and receipt`,async()=>{
 let sent:ManagementWrite|undefined;
 const result=await service({execute:async w=>{sent=w;return {kind:'committed',receipt:receipt(w)};}}).execute([],command==='disable'?{command,targetUserId:b}:intent);
 assert.equal(result.kind,'confirmed');assert.equal(sent?.actorUserId,a);assert.equal(sent?.targetUserId,b);assert.ok(Object.isFrozen(sent));
 assert.equal(managementEditOutcome(result),'confirmed');
});
test('default no binding fails closed',async()=>assert.deepEqual(await createAdminAccountProtection().execute([],intent),{kind:'unavailable'}));
for(const [name,input] of [
 ['client actor',{...intent,actorUserId:a}],['client status',{...intent,status:'active'}],['unknown role',{...intent,role:'owner'}],
 ['reactivation',{command:'reactivate',targetUserId:b}],['pending activation',{command:'activate',targetUserId:b}],['deletion',{command:'delete',targetUserId:b}],
 ['email',{...intent,email:'example@invalid'}],['invalid target',{...intent,targetUserId:'wrong'}],['disable with role',{command:'disable',targetUserId:b,role:'administrator'}],
] as const)test(`${name} intent rejected before authorization`,async()=>{
 let auth=0;const r=service({currentAccount:{query:async()=>{auth++;throw Error();}}});assert.deepEqual(await r.execute([],input),{kind:'rejected'});assert.equal(auth,0);
});
for(const kind of ['unauthenticated','forbidden','unavailable'] as const)test(`authority ${kind} prevents dispatch`,async()=>{
 let calls=0;const r=service({currentAccount:{query:async()=>({kind})},execute:async()=>{calls++;return {kind:'uncertain'};}});
 assert.deepEqual(await r.execute([],intent),{kind:kind==='unavailable'?'unavailable':'rejected'});assert.equal(calls,0);
});
for(const [name,value] of [
 ['student',{...account,role:'student'}],['pending',{...account,status:'pending_invitation'}],['revoked',{...account,status:'disabled'}],['unknown',{...account,status:'unknown'}],['missing',null],['invalid identity',{...account,userId:'wrong'}],
] as const)test(`${name} executor never dispatches`,async()=>{
 let calls=0;const r=service({currentAccount:{query:async()=>({kind:'current',account:value})} as ManagementDependencies['currentAccount'],execute:async()=>{calls++;return {kind:'uncertain'};}});
 assert.notEqual((await r.execute([],intent)).kind,'confirmed');assert.equal(calls,0);
});
for(const command of ['disable','change-role'] as const)test(`${command} own account denied independently of UI`,async()=>{
 let calls=0;const r=service({execute:async()=>{calls++;return {kind:'uncertain'};}});
 assert.deepEqual(await r.execute([],command==='disable'?{command,targetUserId:a}:{...intent,targetUserId:a}),{kind:'rejected'});assert.equal(calls,0);
});
test('current account failure is unavailable without dispatch',async()=>assert.deepEqual(await service({currentAccount:{query:async()=>{throw Error('private');}}}).execute([],intent),{kind:'unavailable'}));
test('confirmed SQL refusal stays rejected, including last-admin/target/revocation failures',async()=>{
 const r=service({execute:async()=>({kind:'rejected',rollback:'confirmed'})});assert.deepEqual(await r.execute([],intent),{kind:'rejected'});
});
for(const [name,patch] of [
 ['actor mismatch',{actor_user_id:b}],['target mismatch',{target_user_id:a}],['operation mismatch',{operation_id:b}],['reactivation',{status:'active',command:'disable'}],['unknown role',{role:'owner'}],
] as const)test(`committed but malformed ${name} is uncertain, never success`,async()=>{
 const result=await service({execute:async w=>({kind:'committed',receipt:{...receipt(w),...patch}})}).execute([],intent);
 assert.deepEqual(result,{kind:'uncertain',operationId:op});assert.equal(managementEditOutcome(result),'uncertain');
});
test('exception after dispatch is uncertain and no automatic replay',async()=>{
 let calls=0;const result=await service({execute:async()=>{calls++;throw Error('password');}}).execute([],intent);
 assert.deepEqual(result,{kind:'uncertain',operationId:op});assert.equal(calls,1);
});
test('cancelled prior to dispatch is unavailable',async()=>{
 const c=new AbortController();c.abort();assert.deepEqual(await service().execute([],intent,c.signal),{kind:'unavailable'});
});
test('deadline after dispatch is uncertain, late effect cannot publish success',async()=>{
 let release!:(v:{kind:'committed';receipt:unknown})=>void;let calls=0;
 const r=service({deadlineMs:25,execute:()=>{calls++;return new Promise(resolve=>release=resolve);}});
 const pending=r.execute([],intent);assert.deepEqual(await pending,{kind:'uncertain',operationId:op});release({kind:'committed',receipt:receipt(write)});assert.equal(calls,1);
});
function session(fail?:{at:string;code?:string;command?:string;state?:PostgresResult['transactionStatus']}) {
 const calls:string[]=[];let disposed=0;
 const s:PostgresSession={initialTransactionStatus:'idle',discard:()=>{disposed++;},query:async sql=>{
  calls.push(sql);
  if(fail&&sql.startsWith(fail.at)&&!fail.command)throw Object.assign(Error('private'),{code:fail.code});
  const command=sql.startsWith('BEGIN')?'BEGIN':sql==='COMMIT'?'COMMIT':sql==='ROLLBACK'?'ROLLBACK':'SELECT';
  const state=sql==='COMMIT'||sql==='ROLLBACK'?'idle':'transaction';
  const rows=sql.includes('AS role, session_user')?[{role:MANAGEMENT_RUNTIME_ROLE,login:MANAGEMENT_RUNTIME_ROLE,database:'postgres',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,rolinherit:false,memberships:false,read_only:false,isolation:'read committed',search_path:'pg_catalog',statement_timeout_ms:100}]:sql.includes('manage_account_contained')?[{receipt:receipt(write)}]:[];
  return {command:fail&&sql.startsWith(fail.at)?fail.command??command:command,transactionStatus:fail&&sql.startsWith(fail.at)?fail.state??state:state,rows,rowCount:rows.length};
 }};
 return {s,calls,disposed:()=>disposed};
}
test('adapter requires actual COMMIT command and idle before committed',async()=>{
 const x=session();const r=await createPostgresAdminAccountProtection({connector:{connect:async()=>x.s},statementTimeoutMs:100}).execute(write,new AbortController().signal);
 assert.equal(r.kind,'committed');assert.equal(x.calls.at(-1),'COMMIT');assert.equal(x.disposed(),1);
});
for(const code of ['42501','23514','55P03','40P01','22023','P0002'])test(`SQL ${code} needs confirmed rollback to reject`,async()=>{
 const x=session({at:'SELECT cms_private.manage_account',code});const r=await createPostgresAdminAccountProtection({connector:{connect:async()=>x.s},statementTimeoutMs:100}).execute(write,new AbortController().signal);
 assert.deepEqual(r,{kind:'rejected',rollback:'confirmed'});assert.equal(x.calls.at(-1),'ROLLBACK');assert.equal(x.disposed(),1);
});
for(const fail of [{at:'COMMIT',code:'08006'},{at:'COMMIT',command:'COMMIT',state:'transaction' as const},{at:'SELECT cms_private.manage_account',code:'23505'}])test(`unconfirmed effect ${JSON.stringify(fail)} uncertain`,async()=>{
 const x=session(fail);const r=await createPostgresAdminAccountProtection({connector:{connect:async()=>x.s},statementTimeoutMs:100}).execute(write,new AbortController().signal);assert.deepEqual(r,{kind:'uncertain'});
});
test('static SQL protects last-admin count after locks, active-only membership count, no grants or external effects',()=>{
 const sql=readFileSync('supabase/migrations/20261208000000_admin_account_protection.sql','utf8');
 assert.ok(sql.indexOf('lock table public.cms_admins,public.accounts')<sql.indexOf('select * into actor'));
 assert.match(sql,/where a.role='administrator' and a.status='active'/);assert.match(sql,/join public.cms_admins m using\(user_id\)/);
 assert.match(sql,/admin_count <= 1/);assert.match(sql,/if p_actor=p_target/);assert.match(sql,/target.status <> 'active'/);
 assert.match(sql,/for update nowait/);assert.match(sql,/delete from public.cms_admins/);assert.doesNotMatch(sql,/\bgrant\s+(?:execute|select|usage|all|connect)\b/i);
 assert.match(sql,/revoke all on function/);assert.doesNotMatch(sql,/create policy|create role|http_request|auth\.admin|disable trigger/i);
 for(const f of ['api/cms.ts','server/cms/administrativeOperationAuthority.ts','src/features/user-edit/UserEdit.tsx'].filter(f=>{try{readFileSync(f);return true;}catch{return false;}}))assert.doesNotMatch(readFileSync(f,'utf8'),/createAdminAccountProtection|manage_account_contained/);
});

test('real existing authority boundary rejects incompatible Auth identity before management dispatch',async()=>{
 let mutations=0;
 const authority=createCurrentAccountService({issuer:'https://auth.synthetic.invalid/auth/v1',audience:'authenticated',deadlineMs:500,nowSeconds:()=>1000,
  createAuth:()=>({getClaims:async()=>({error:null,data:{claims:{session_id:'90000000-0000-4000-8000-000000000009',sub:a,iss:'https://auth.synthetic.invalid/auth/v1',aud:'authenticated',exp:1100}}}),getUser:async()=>({error:null,data:{user:{id:b}}})}) as unknown as ExplicitTokenAuth,
  readCurrentAccount:async()=>({admission:{cycleId:'80000000-0000-4000-8000-000000000008',subjectId:a,sessionId:'90000000-0000-4000-8000-000000000009',epoch:'1',generation:'1'},account:{user_id:a,role:'administrator',status:'active'},membership:{user_id:a}}),
 });
 const result=await service({currentAccount:authority,execute:async()=>{mutations++;return {kind:'uncertain'};}}).execute([['Authorization','Bearer e30.e30.c2ln']],intent);
 assert.deepEqual(result,{kind:'rejected'});assert.equal(mutations,0);
});
test('SQL refusal without acknowledged rollback stays uncertain',async()=>{
 const x=session({at:'SELECT cms_private.manage_account',code:'23514'});const query=x.s.query;
 const s:PostgresSession={...x.s,query:async(sql,args,signal)=>{if(sql==='ROLLBACK')throw Error('lost rollback');return query(sql,args,signal);}};
 const result=await createPostgresAdminAccountProtection({connector:{connect:async()=>s},statementTimeoutMs:100}).execute(write,new AbortController().signal);
 assert.deepEqual(result,{kind:'uncertain'});assert.equal(x.disposed(),1);
});
test('runtime with excess privileges cannot execute mutation',async()=>{
 const x=session();const query=x.s.query;
 const s:PostgresSession={...x.s,query:async(sql,args,signal)=>{
  const r=await query(sql,args,signal);if(sql.includes('AS role, session_user'))return {...r,rows:[{...r.rows[0],rolbypassrls:true}]};return r;
 }};
 const result=await createPostgresAdminAccountProtection({connector:{connect:async()=>s},statementTimeoutMs:100}).execute(write,new AbortController().signal);
 assert.deepEqual(result,{kind:'rejected',rollback:'confirmed'});assert.ok(!x.calls.some(sql=>sql.includes('manage_account_contained')));
});
