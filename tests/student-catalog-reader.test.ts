import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createStudentCatalogReader, studentCatalogPresentation } from '../server/cms/studentCatalog.ts';
import { createCurrentAccountService } from '../server/cms/currentAccount.ts';
import type { ExplicitTokenAuth } from '../server/cms/supabaseAccountAuthority.ts';
import { STUDENT_CATALOG_SQL } from '../server/cms/studentCatalogQuery.ts';
import type { StudentCatalogDependencies } from '../server/cms/studentCatalog.ts';
const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222';
const id='33333333-3333-4333-8333-333333333333';
const sid='99999999-9999-4999-8999-999999999999',cycle='88888888-8888-4888-8888-888888888888';
const admission=(userId=a)=>({cycleId:cycle,subjectId:userId,sessionId:sid,generation:'1',epoch:'1'});
async function verifiedAccount(userId=a){return createCurrentAccountService({issuer:'https://auth.synthetic.invalid/auth/v1',audience:'authenticated',deadlineMs:1000,nowSeconds:()=>1000,createAuth:()=>({getClaims:async()=>({error:null,data:{claims:{sub:userId,session_id:sid,iss:'https://auth.synthetic.invalid/auth/v1',aud:'authenticated',exp:1100}}}),getUser:async()=>({error:null,data:{user:{id:userId}}})}) as unknown as ExplicitTokenAuth,readCurrentAccount:async()=>({account:{user_id:userId,role:'student',status:'active'},membership:null,admission:admission(userId)})}).query([['Authorization','Bearer e30.e30.c2ln']]);}
const account=(userId=a)=>({userId,role:'student' as const,status:'active' as const});
const offer=()=>({id,title:'Oferta',subtitle:null,description:'Utilize conforme descrição.',partnerName:'Parceiro',status:'active',publishedAt:'2026-12-07T12:00:00Z',partnerAvailable:true,enabled:true,deletedAt:null});
const snapshot=(userId=a)=>({actorUserId:userId,admission:admission(userId),account:account(userId),membership:null,offers:[offer()]});
function reader(value:unknown=snapshot(), overrides:Partial<StudentCatalogDependencies>={}) {
 return createStudentCatalogReader({deadlineMs:1000,currentAccount:{query:async()=>verifiedAccount()},readSnapshot:async()=>value,...overrides});
}
test('default remains unavailable; no client, account or actor argument enables it',async()=>{
 assert.deepEqual(await createStudentCatalogReader().query([]),{kind:'unavailable'});
});
test('active student receives exact catalogue presentation projection; extra private data never leaves',async()=>{
 const row={...offer(),audit:'secret',partnerId:'internal',coupon:'not in approved presentation',account:{email:'private'}};
 const result=await reader({...snapshot(),offers:[row],audit:'private'}).query([]);
 assert.equal(result.kind,'ready');if(result.kind!=='ready')return;
 assert.deepEqual(Object.keys(result.offers[0]).sort(),['coupon','description','destinationUrl','id','partnerLogoUrl','partnerName','publishedAt','status','subtitle','title']);
 assert.equal(result.offers[0].subtitle,undefined);assert.equal(result.offers[0].status,'active');
 assert.doesNotMatch(JSON.stringify(result),/secret|private|internal|coupon/);
 assert.deepEqual(studentCatalogPresentation(result),{kind:'ready',offers:result.offers});
});
for(const status of ['pending_invitation','disabled'])test(`current snapshot ${status} denies without exposing offers`,async()=>{
 assert.deepEqual(await reader({...snapshot(),account:{...account(),status}}).query([]),{kind:'forbidden'});
});
for(const [name,value] of [
 ['missing',null],['other identity',{...account(),userId:b}],['administrator',{...account(),role:'administrator'}],
] as const)test(`snapshot ${name} denied`,async()=>{
 assert.deepEqual(await reader({...snapshot(),account:value}).query([]),{kind:'forbidden'});
});
for(const kind of ['unauthenticated','forbidden','unavailable'] as const)test(`Auth boundary ${kind} prevents database access`,async()=>{
 let calls=0;const r=reader(null,{currentAccount:{query:async()=>({kind})},readSnapshot:async()=>{calls++;throw Error();}});
 assert.deepEqual(await r.query([]),{kind});assert.equal(calls,0);
});
test('administrator authenticated account cannot enter student reader',async()=>{
 let reads=0;const r=reader(null,{currentAccount:{query:async()=>({kind:'current',account:{...account(),role:'administrator'}})},readSnapshot:async()=>{reads++;return snapshot();}});
 assert.deepEqual(await r.query([]),{kind:'forbidden'});assert.equal(reads,0);
});
for(const [name,patch] of [
 ['unknown account state',{account:{...account(),status:'unknown'}}],
 ['unknown eligibility',{offers:[{...offer(),status:'unknown'}]}],
 ['unproved partner availability',{offers:[{...offer(),partnerAvailable:undefined}]}],
 ['mismatched snapshot',{actorUserId:b}],['missing membership evidence',{membership:undefined}],
 ['malformed publication',{offers:[{...offer(),publishedAt:'not a timestamp'}]}],
 ['malformed required content',{offers:[{...offer(),title:''}]}],
 ['duplicate rows',{offers:[offer(),offer()]}],
] as const)test(`${name} fails closed as unavailable`,async()=>{
 assert.deepEqual(await reader({...snapshot(),...patch}).query([]),{kind:'unavailable'});
});
test('conflicting admin membership denies even active student',async()=>{
 assert.deepEqual(await reader({...snapshot(),membership:{userId:a}}).query([]),{kind:'forbidden'});
});
for(const [name,patch] of [
 ['inactive partner',{partnerAvailable:false}],['inactive offer',{status:'inactive',enabled:false}],
 ['draft',{status:'draft',publishedAt:null}],['scheduled unpublished',{status:'scheduled',publishedAt:null}],
 ['past schedule without publication',{status:'active',publishedAt:null,startsOn:'2000-01-01'}],
 ['expired',{status:'expired'}],['deleted',{deletedAt:'2026-12-07T12:00:00Z'}],
] as const)test(`${name} excluded even if returned by source`,async()=>{
 assert.deepEqual(await reader({...snapshot(),offers:[{...offer(),...patch}]}).query([]),{kind:'ready',offers:[]});
});
test('two verified active students receive identical whole set; actor is parameterized only for account eligibility',async()=>{
 const requests:unknown[]=[];
 const r=reader(null,{currentAccount:{query:async headers=>verifiedAccount((headers as readonly (readonly [string,string])[])[0][1])},readSnapshot:async(statement)=>{
  requests.push(statement);assert.equal(statement.text,STUDENT_CATALOG_SQL);assert.equal(statement.values.length,5);
  assert.ok(Object.isFrozen(statement));assert.ok(Object.isFrozen(statement.values));return snapshot(statement.values[0]);
 }});
 const [x,y]=await Promise.all([r.query([['Authorization',a]]),r.query([['Authorization',b]])]);
 assert.deepEqual(x,y);assert.equal(requests.length,2);
});
test('a later request observes revoked snapshot, with no retained dataset',async()=>{
 let active=true;const r=reader(null,{readSnapshot:async()=>active?snapshot():{...snapshot(),account:{...account(),status:'disabled'}}});
 assert.equal((await r.query([])).kind,'ready');active=false;
 const denied=await r.query([]);assert.deepEqual(denied,{kind:'forbidden'});assert.deepEqual(studentCatalogPresentation(denied),{kind:'unavailable'});
});
test('database outage is unavailable, sanitized and not empty ready',async()=>{
 const r=reader(null,{readSnapshot:async()=>{throw Error('private database password');}});
 const result=await r.query([]);assert.deepEqual(result,{kind:'unavailable'});assert.deepEqual(studentCatalogPresentation(result),{kind:'error'});
});
test('cancelled request never reaches dependencies',async()=>{
 const c=new AbortController();c.abort();let reads=0;
 const result=await reader(null,{readSnapshot:async()=>{reads++;return snapshot();}}).query([],c.signal);
 assert.deepEqual(result,{kind:'unavailable'});assert.equal(reads,0);
});
test('abort ignores a late snapshot even if injected dependency ignores signal',async()=>{
 let release!:(v:unknown)=>void;let entered!:()=>void;const reached=new Promise<void>(resolve=>entered=resolve);
 const r=reader(null,{readSnapshot:()=>{entered();return new Promise(resolve=>release=resolve);}});
 const c=new AbortController();const pending=r.query([],c.signal);await reached;c.abort();
 assert.deepEqual(await pending,{kind:'unavailable'});release(snapshot());
 assert.deepEqual(await pending,{kind:'unavailable'});
});
test('deadline terminates a nonresponsive source without retry',async()=>{
 let reads=0;const r=reader(null,{deadlineMs:20,readSnapshot:async()=>{reads++;return new Promise(()=>{});}});
 assert.deepEqual(await r.query([]),{kind:'unavailable'});assert.equal(reads,1);
});
test('contained SQL is a single explicit projection using existing authoritative status; no functions, grants or policy',()=>{
 assert.match(STUDENT_CATALOG_SQL,/public\.offer_effective_status\(o\) = 'active'/);
 assert.match(STUDENT_CATALOG_SQL,/p\.available IS TRUE/);assert.match(STUDENT_CATALOG_SQL,/o\.published_at IS NOT NULL/);
 assert.match(STUDENT_CATALOG_SQL,/a\.role = 'student'.*a\.status = 'active'.*m\.subject_id IS NULL/);
 assert.doesNotMatch(STUDENT_CATALOG_SQL,/\b(GRANT|CREATE|INSERT|UPDATE|DELETE|SECURITY DEFINER)\b|select\s+\*/i);
 assert.equal((STUDENT_CATALOG_SQL.match(/\$1/g)??[]).length,1);
 assert.doesNotMatch(readFileSync('api/cms.ts','utf8'),/studentCatalog/);
 assert.doesNotMatch(readFileSync('src/app/AuthRouteBoundary.tsx','utf8'),/createStudentCatalogReader/);
});

test('I03 a plain active account object cannot fabricate session admission',async()=>{
 let reads=0;const r=reader(null,{currentAccount:{query:async()=>({kind:'current',account:account()})},readSnapshot:async()=>{reads++;return snapshot();}});assert.equal((await r.query([])).kind,'unavailable');assert.equal(reads,0);
});
for(const patch of [{epoch:'2'},{generation:'2'},{sessionId:b},{cycleId:b}])test('I03 catalogue denies snapshot authority drift '+JSON.stringify(patch),async()=>{
 assert.equal((await reader({...snapshot(),admission:{...admission(),...patch}}).query([])).kind,'unavailable');
});

test('AP07 explicit public coupon and resolved destination allowlist',async()=>{
 const r=await reader({...snapshot(),offers:[{...offer(),hasCoupon:true,coupon:'SYNTHETIC',destinationUrl:'https://offer.example.invalid/path',partnerWebsite:'https://partner.example.invalid',audit:'secret'}]}).query([]);
 assert.equal(r.kind,'ready');if(r.kind!=='ready')return;assert.equal(r.offers[0].coupon,'SYNTHETIC');assert.equal(r.offers[0].destinationUrl,'https://offer.example.invalid/path');assert.doesNotMatch(JSON.stringify(r),/audit|secret|partnerWebsite/);
});
for(const [specific,website,expected] of [[undefined,'https://partner.example.invalid','https://partner.example.invalid/'],['javascript:bad','https://partner.example.invalid',undefined],[undefined,'partner.invalid',undefined]] as const)test('AP07 destination projection '+String(specific)+' '+website,async()=>{const r=await reader({...snapshot(),offers:[{...offer(),destinationUrl:specific,partnerWebsite:website,hasCoupon:false,coupon:'HIDDEN'}]}).query([]);assert.equal(r.kind,'ready');if(r.kind!=='ready')return;assert.equal(r.offers[0].destinationUrl,expected);assert.equal(r.offers[0].coupon,undefined);});
for(const coupon of [undefined,null,'','   '])test('AP07 enabled invalid coupon omitted '+String(coupon),async()=>{const r=await reader({...snapshot(),offers:[{...offer(),hasCoupon:true,coupon}]}).query([]);assert.equal(r.kind,'ready');if(r.kind==='ready')assert.equal(r.offers[0].coupon,undefined);});

 test('AP07 logo projection uses only trusted resolver and never exposes storage path',async()=>{const r=await reader({...snapshot(),offers:[{...offer(),partnerLogoPath:'public-logo.png'}]},{resolvePartnerLogo:()=> 'https://logos.example.invalid/public-logo.png'}).query([]);assert.equal(r.kind,'ready');if(r.kind!=='ready')return;assert.equal(r.offers[0].partnerLogoUrl,'https://logos.example.invalid/public-logo.png');assert.doesNotMatch(JSON.stringify(r),/partnerLogoPath/);});
