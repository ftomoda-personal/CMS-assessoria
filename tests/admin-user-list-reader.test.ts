import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAdminUserListReader,adminUserListStatement,adminUserListPresentation,parseAdminUserListSnapshot,normalizeAdminUserListSearch,ADMIN_USER_LIST_SQL } from '../server/cms/adminUserListReader.ts';
import type { AdminUserListRow,AdminUserListDependencies,AdminUserListStatement } from '../server/cms/adminUserListReader.ts';
import { deriveUserList,userListReducer } from '../src/features/user-list/list.ts';
import { createPostgresAdminUserListReader,USER_LIST_RUNTIME_ROLE } from '../server/cms/postgresAdminUserListReader.ts';
import type { PostgresSession,PostgresResult } from '../server/als/postgresRevocation.ts';
const actor='11111111-1111-4111-8111-111111111111';
const uuid=(n:number)=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const account={userId:actor,role:'administrator' as const,status:'active' as const};
const request={query:'',filter:'all' as const,page:1};
function row(n:number,patch:Partial<AdminUserListRow>={}):AdminUserListRow {
 return {presentation:{id:'intent:'+uuid(n),email:`person${n}@example.invalid`,displayName:'João Pedro da Conceição',firstName:'João Pedro',lastName:'da Conceição',role:'student',status:'pending_invitation'},entity:{kind:'intent',id:uuid(n)},profileId:uuid(n+1000),roleNature:'intended',invitationState:'awaiting',namesComplete:true,
  photo:{state:'not-requested',availability:'unavailable',storedUnassociated:'not-evidenced',fallback:true},...patch};
}
function linked(n:number,status:'pending_invitation'|'active'|'disabled'='active',role:'student'|'administrator'='student'):AdminUserListRow {
 const r=row(n);return {...r,presentation:{...r.presentation,id:'account:'+uuid(n),status,role},entity:{kind:'account',id:uuid(n)},roleNature:status==='pending_invitation'?'intended':'effective',invitationState:'confirmed'};
}
// SQL-response oracle for synthetic tests only. No production memory filtering.
function snapshot(s:AdminUserListStatement,rows:readonly AdminUserListRow[]){
 const sorted=[...rows].sort((a,b)=>a.presentation.id<b.presentation.id?-1:1);
 const result=deriveUserList(sorted.map(x=>x.presentation),{query:s.values[1],filter:s.values[2],page:s.values[3]},10);
 return {kind:'page',actor:{...account,membership:true},request:{normalizedQuery:s.values[1],filter:s.values[2],requestedPage:s.values[3]},
  page:{items:result.visible.map(v=>sorted.find(x=>x.presentation.id===v.id)!),counts:result.counts,total:result.total,totalPages:result.totalPages,currentPage:result.currentPage,pageSize:10,start:result.start,end:result.end}};
}
function setup(rows:readonly AdminUserListRow[]=[row(1)],overrides:Partial<AdminUserListDependencies>={}){
 const calls:AdminUserListStatement[]=[];let checks=0;
 const deps:AdminUserListDependencies={deadlineMs:500,currentAccount:{query:async()=>{checks++;return {kind:'current',account};}},readSnapshot:async(s)=>{calls.push(s);return {kind:'read',value:snapshot(s,rows)};},...overrides};
 return {reader:createAdminUserListReader(deps),calls,checks:()=>checks,deps};
}
test('active administrator, persistent actor and final current authority required',async()=>{
 const m=setup();const r=await m.reader.query([],request);assert.equal(r.kind,'ready');assert.equal(m.calls.length,1);assert.equal(m.checks(),2);assert.equal(m.calls[0].text,ADMIN_USER_LIST_SQL);assert.equal(m.calls[0].values[0],actor);
});
for(const auth of [{kind:'unauthenticated'},{kind:'forbidden'},{kind:'unavailable'},{kind:'current',account:{...account,role:'student'}},{kind:'current',account:{...account,status:'pending_invitation'}},{kind:'current',account:{...account,status:'disabled'}},{kind:'current',account:{...account,userId:'bad'}}])test(`authority rejected ${JSON.stringify(auth)}`,async()=>{
 const m=setup([],{currentAccount:{query:async()=>auth} as AdminUserListDependencies['currentAccount']});assert.notEqual((await m.reader.query([],request)).kind,'ready');assert.equal(m.calls.length,0);
});
test('persistent denial and integrity failure never become empty pages',async()=>{
 for(const kind of ['denied','inconsistent']){const m=setup([],{readSnapshot:async()=>({kind:'read',value:{kind}})});assert.equal((await m.reader.query([],request)).kind,kind==='denied'?'forbidden':'inconsistent');}
});
test('actor mismatch or missing/incoherent membership in read proof discards whole response',async()=>{
 for(const patch of [{userId:uuid(99)},{membership:false},{role:'student'},{status:'disabled'}]){
  const m=setup([],{readSnapshot:async s=>({kind:'read',value:{...snapshot(s,[row(1)]),actor:{...account,membership:true,...patch}}})});assert.equal((await m.reader.query([],request)).kind,'unavailable');
 }
});
test('revocation or changed identity during read is caught by final authority check',async()=>{
 for(const end of [{kind:'forbidden'},{kind:'unauthenticated'},{kind:'unavailable'},{kind:'current',account:{...account,userId:uuid(99)}},{kind:'current',account:{...account,role:'student'}}]){
  let checks=0;const m=setup([row(1)],{currentAccount:{query:async()=>++checks===1?{kind:'current',account}:end} as AdminUserListDependencies['currentAccount']});assert.notEqual((await m.reader.query([],request)).kind,'ready');assert.equal(checks,2);
 }
});
test('original header iterable is captured once and reused for both checks',async()=>{
 const values:unknown[]=[];function* headers(){yield ['Authorization','Bearer e30.e30.c2ln'] as const;}
 const m=setup([row(1)],{currentAccount:{query:async h=>{values.push([...h]);return {kind:'current',account};}}});assert.equal((await m.reader.query(headers(),request)).kind,'ready');assert.deepEqual(values[0],values[1]);
});
for(const patch of [{actorUserId:actor},{role:'administrator'},{page:0},{page:-1},{page:1.5},{page:2147483648},{query:'x'.repeat(513)},{filter:'student'},{page:'1'},{pageSize:20}])test(`invalid request ${JSON.stringify(patch).slice(0,70)}`,async()=>{
 const m=setup();assert.equal((await m.reader.query([],{...request,...patch})).kind,'invalid-data');assert.equal(m.calls.length,0);
});
test('default is unavailable, never fixture fallback',async()=>assert.deepEqual(await createAdminUserListReader().query([],request),{kind:'unavailable'}));
for(const term of ['joao','JOÃO','conceicao','CONCEIÇÃO','person1@EXAMPLE.invalid','   ',''])test(`approved search semantics ${JSON.stringify(term)}`,async()=>{
 const m=setup([row(1)]);const r=await m.reader.query([],{...request,query:term});assert.equal(r.kind,'ready');if(r.kind==='ready')assert.equal(r.page.total,1);
});
test('search terms are parameters, wildcard/SQL characters are literal data',async()=>{
 const term="%' OR 1=1 --_";const m=setup();const r=await m.reader.query([],{...request,query:term});assert.equal(r.kind,'ready');if(r.kind==='ready')assert.equal(r.page.total,0);assert.equal(m.calls[0].text,ADMIN_USER_LIST_SQL);assert.equal(m.calls[0].values[1],normalizeAdminUserListSearch(term));assert.ok(!m.calls[0].text.includes(term));
});
for(const filter of ['all','active','disabled'] as const)test(`search-dependent counters precede ${filter} filter and page`,async()=>{
 const rows=[row(1),linked(2),linked(3,'disabled')];const r=await setup(rows).reader.query([],{query:'joao',filter,page:1});assert.equal(r.kind,'ready');if(r.kind==='ready'){assert.deepEqual(r.page.counts,{all:3,active:1,disabled:2});assert.equal(r.page.total,filter==='all'?3:filter==='active'?1:2);}
});
for(const size of [0,1,10,11,31])test(`pagination ${size} results`,async()=>{
 const m=setup(Array.from({length:size},(_,n)=>row(n+1)));const first=await m.reader.query([],request),last=await m.reader.query([],{...request,page:2147483647});assert.equal(first.kind,'ready');assert.equal(last.kind,'ready');
 if(first.kind==='ready'&&last.kind==='ready'){assert.equal(first.page.items.length,Math.min(10,size));assert.equal(last.page.currentPage,Math.max(1,Math.ceil(size/10)));assert.equal(last.page.end,size);assert.equal(last.page.total,size);}
});
test('deterministic ID tie-break and clamp after shrink; existing reducer resets on search/filter',async()=>{
 const rows=[row(12),row(1),row(5)];const r=await setup(rows).reader.query([],{...request,page:99});assert.equal(r.kind,'ready');if(r.kind==='ready')assert.deepEqual(r.page.items.map(x=>x.entity.id),[uuid(1),uuid(5),uuid(12)]);
 assert.equal(userListReducer({...request,page:9},{type:'query',value:'Ana'}).page,1);assert.equal(userListReducer({...request,page:9},{type:'filter',value:'active'}).page,1);
});
test('different entities with same email are not deduplicated',async()=>{
 const a=row(1),original=row(2),b={...original,presentation:{...original.presentation,email:a.presentation.email}};
 const r=await setup([a,b]).reader.query([],request);assert.equal(r.kind,'ready');if(r.kind==='ready')assert.equal(r.page.total,2);
});
test('canonical linked pending/account active/disabled and intended role remain distinct',async()=>{
 const rows=[row(1),linked(2,'pending_invitation','administrator'),linked(3,'active','administrator'),linked(4,'disabled')];const r=await setup(rows).reader.query([],request);assert.equal(r.kind,'ready');
 if(r.kind==='ready'){assert.deepEqual(r.page.counts,{all:4,active:1,disabled:3});assert.equal(r.page.items.find(x=>x.entity.id===uuid(2))?.roleNature,'intended');assert.equal(r.page.items.find(x=>x.entity.id===uuid(3))?.roleNature,'effective');}
});
test('historical names remain unknown, displayName preserved, no split/empty surname invention',async()=>{
 const original=row(1),r:AdminUserListRow={...original,namesComplete:false,presentation:{id:original.presentation.id,email:original.presentation.email,displayName:'Nome Antigo Sem Partes',role:'student',status:'pending_invitation'}};
 const out=await setup([r]).reader.query([],request);assert.equal(out.kind,'ready');if(out.kind==='ready'){assert.ok(!('firstName' in out.page.items[0].presentation));assert.ok(!('lastName' in out.page.items[0].presentation));assert.equal(out.page.items[0].namesComplete,false);}
});
for(const state of ['awaiting','processing','confirmed','failed','partial','uncertain','expired','blocked'] as const)test(`intent invitation ${state} stays internally distinct and inactive`,async()=>{
 const out=await setup([row(1,{invitationState:state})]).reader.query([],request);assert.equal(out.kind,'ready');if(out.kind==='ready'){assert.equal(out.page.items[0].invitationState,state);assert.equal(out.page.items[0].presentation.status,'pending_invitation');}
});
for(const state of ['not-requested','requested','associated','failed','indeterminate','reconciliation-required'] as const)test(`photo ${state} never exposes Storage key or proves live availability`,async()=>{
 const r=row(1,{photo:{state,availability:state==='associated'?'not-checked':'unavailable',storedUnassociated:state==='indeterminate'?'possible':'not-evidenced',fallback:true}});
 const out=await setup([r]).reader.query([],request);assert.equal(out.kind,'ready');if(out.kind==='ready'){assert.ok(!JSON.stringify(out).includes('objectKey'));assert.equal(out.page.items[0].photo.availability,state==='associated'?'not-checked':'unavailable');assert.equal(out.page.total,1);}
});
for(const mutate of [
 (v:ReturnType<typeof snapshot>)=>({...v,page:{...v.page,counts:{all:99,active:0,disabled:99}}}),
 (v:ReturnType<typeof snapshot>)=>({...v,page:{...v.page,items:[{...row(1),presentation:{...row(1).presentation,status:'unknown'}}]}}),
 (v:ReturnType<typeof snapshot>)=>({...v,page:{...v.page,items:[{...row(1),photo:{...row(1).photo,objectKey:'private/key'}}]}}),
 (v:ReturnType<typeof snapshot>)=>({...v,page:{...v.page,items:[{...row(1),profileId:'bad'}]}}),
 (v:ReturnType<typeof snapshot>)=>({...v,request:{...v.request,normalizedQuery:'different'}}),
])test('malformed/partial/unknown/private-data response is never a ready page',async()=>{
 const m=setup([],{readSnapshot:async s=>({kind:'read',value:mutate(snapshot(s,[row(1)]))})});assert.equal((await m.reader.query([],request)).kind,'unavailable');
});
for(const kind of ['failed','indeterminate','unavailable'] as const)test(`read ${kind} does not become an empty success`,async()=>{
 const m=setup([],{readSnapshot:async()=>({kind})});const r=await m.reader.query([],request);assert.equal(r.kind,kind);assert.equal(adminUserListPresentation(r).kind,'error');assert.equal(m.calls.length,0);
});
test('unexpected exception/deadline does not retry or publish rows',async()=>{
 for(const timeout of [true,false]){let calls=0;const m=setup([],{deadlineMs:25,readSnapshot:async()=>{calls++;if(timeout)return new Promise(()=>{});throw Error('transport');}});assert.equal((await m.reader.query([],request)).kind,'indeterminate');assert.equal(calls,1);}
});
test('static query suppresses canonically before search/count/page; no DML or operational grants',()=>{
 const sql=readFileSync('supabase/migrations/20261209020000_admin_user_list_reader.sql','utf8');
 assert.ok(sql.indexOf('canonical as materialized')<sql.indexOf('searched as materialized'));assert.ok(sql.indexOf('searched as materialized')<sql.indexOf('filtered as materialized'));assert.match(sql,/auth.users u on u.id=a.user_id/);assert.match(sql,/left join cms_private.account_registration_links/);
 assert.match(sql,/language sql stable security definer/);assert.match(sql,/pt-BR-x-icu/);assert.match(sql,/strpos\(/);assert.match(sql,/visibility as materialized/);assert.match(sql,/row_security_active\(table_id\)/);assert.doesNotMatch(sql,/\bgrant\s+(?:all|select|execute|usage)|create policy|create role|\b(?:insert into|update public|delete from|for update)\b/i);
 for(const f of ['api/cms.ts','server/cms/currentAccountPreview.ts'])assert.doesNotMatch(readFileSync(f,'utf8'),/adminUserListReader|read_admin_user_list/);
});

const wireStatement=adminUserListStatement(actor,request);
function wire(fail?:{at:string;code?:string;state?:PostgresResult['transactionStatus']}){
 const calls:string[]=[];let discarded=0;
 const session:PostgresSession={initialTransactionStatus:'idle',discard:()=>{discarded++;},query:async sql=>{
  calls.push(sql);if(fail&&sql.startsWith(fail.at)&&fail.code)throw Object.assign(Error('synthetic refusal'),{code:fail.code});
  const command=sql.startsWith('BEGIN')?'BEGIN':sql==='COMMIT'?'COMMIT':sql==='ROLLBACK'?'ROLLBACK':'SELECT';
  const transactionStatus=fail&&sql.startsWith(fail.at)&&fail.state?fail.state:sql==='COMMIT'||sql==='ROLLBACK'?'idle':'transaction';
  const rows=sql.includes('AS role, session_user')?[{role:USER_LIST_RUNTIME_ROLE,login:USER_LIST_RUNTIME_ROLE,database:'postgres',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,rolinherit:false,memberships:false,read_only:true,isolation:'read committed',search_path:'pg_catalog',statement_timeout_ms:100}]:sql===ADMIN_USER_LIST_SQL?[{result:snapshot(wireStatement,[row(1)])}]:[];
  return {command,transactionStatus,rows,rowCount:rows.length};
 }};return {session,calls,discarded:()=>discarded};
}
test('private adapter uses one read-only business SELECT and requires COMMIT/idle',async()=>{
 const x=wire();const out=await createPostgresAdminUserListReader({connector:{connect:async()=>x.session},statementTimeoutMs:100}).readSnapshot(wireStatement,new AbortController().signal);
 assert.equal(out.kind,'read');assert.equal(x.calls[0],'BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY');assert.equal(x.calls.filter(s=>s===ADMIN_USER_LIST_SQL).length,1);assert.equal(x.calls.at(-1),'COMMIT');assert.equal(x.discarded(),1);
});
for(const code of ['42501','55000','57014','40P01'])test(`SQL read ${code} needs acknowledged rollback, never empty page`,async()=>{
 const x=wire({at:ADMIN_USER_LIST_SQL,code});const out=await createPostgresAdminUserListReader({connector:{connect:async()=>x.session},statementTimeoutMs:100}).readSnapshot(wireStatement,new AbortController().signal);
 assert.equal(out.kind,'failed');assert.equal(x.calls.at(-1),'ROLLBACK');assert.equal(x.calls.filter(s=>s===ADMIN_USER_LIST_SQL).length,1);
});
for(const fail of [{at:'COMMIT',code:'08006'},{at:'COMMIT',state:'transaction' as const},{at:ADMIN_USER_LIST_SQL,code:'08006'}])test(`read indeterminate protocol ${JSON.stringify(fail)}`,async()=>{
 const x=wire(fail);const out=await createPostgresAdminUserListReader({connector:{connect:async()=>x.session},statementTimeoutMs:100}).readSnapshot(wireStatement,new AbortController().signal);assert.equal(out.kind,'indeterminate');
});
test('adapter refuses inherited transaction without issuing rollback or business query',async()=>{
 const x=wire();const out=await createPostgresAdminUserListReader({connector:{connect:async()=>({...x.session,initialTransactionStatus:'transaction'})},statementTimeoutMs:100}).readSnapshot(wireStatement,new AbortController().signal);
 assert.equal(out.kind,'unavailable');assert.deepEqual(x.calls,[]);assert.equal(x.discarded(),1);
});
test('snapshot parser and presentation mapping retain immutable safe fields only',async()=>{
 const raw=snapshot(wireStatement,[row(1)]),parsed=parseAdminUserListSnapshot(raw,wireStatement);assert.equal(parsed?.kind,'page');
 const r=await setup([row(1)]).reader.query([],request);assert.equal(r.kind,'ready');if(r.kind==='ready'){assert.ok(Object.isFrozen(r.page.items[0].photo));assert.deepEqual(adminUserListPresentation(r),{kind:'ready',users:[row(1).presentation]});}
});

import { createCurrentAccountService } from '../server/cms/currentAccount.ts';
import type { ExplicitTokenAuth } from '../server/cms/supabaseAccountAuthority.ts';
for(const [userId,membership] of [[uuid(99),{user_id:actor}],[actor,null],[actor,{user_id:uuid(99)}]] as const)test('real currentAccount boundary rejects identity/membership mismatch before list SQL',async()=>{
 const authority=createCurrentAccountService({issuer:'https://auth.synthetic.invalid/auth/v1',audience:'authenticated',deadlineMs:500,nowSeconds:()=>1000,
  createAuth:()=>({getClaims:async()=>({error:null,data:{claims:{session_id:'90000000-0000-4000-8000-000000000009',sub:actor,iss:'https://auth.synthetic.invalid/auth/v1',aud:'authenticated',exp:1100}}}),getUser:async()=>({error:null,data:{user:{id:userId}}})}) as unknown as ExplicitTokenAuth,
  readCurrentAccount:async()=>({admission:{cycleId:'80000000-0000-4000-8000-000000000008',subjectId:actor,sessionId:'90000000-0000-4000-8000-000000000009',epoch:'1',generation:'1'},account:{user_id:actor,role:'administrator',status:'active'},membership}),
 });const m=setup([row(1)],{currentAccount:authority});const result=await m.reader.query([['Authorization','Bearer e30.e30.c2ln']],request);assert.notEqual(result.kind,'ready');assert.equal(m.calls.length,0);
});
test('failed header enumeration cannot authorize or return any rows',async()=>{
 const m=setup();const fields={[Symbol.iterator]():Iterator<readonly [string,string]>{throw Error('bad headers');}};
 assert.equal((await m.reader.query(fields,request)).kind,'unavailable');assert.equal(m.calls.length,0);
});
