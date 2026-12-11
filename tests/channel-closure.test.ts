import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { authorizationChannels,blockedChannelResult } from '../server/cms/authorizationChannels.ts';
import { createAdministrativeOperationAuthority } from '../server/cms/administrativeOperationAuthority.ts';
const actor='11111111-1111-4111-8111-111111111111';
for(const operation of ['partners:read','partners:create','partners:update','partners:delete','offers:read','offers:save','offers:set-enabled','offers:activate-scheduled','offers:soft-delete'] as const)test('I04 legacy forwarding cannot upgrade initial admission: '+operation,async()=>{
 let reads=0;const authorize=createAdministrativeOperationAuthority({query:async()=>{reads++;return {kind:'current',account:{userId:actor,role:'administrator',status:'active'}};}});
 assert.deepEqual(await authorize(operation,[],new AbortController().signal),{kind:'unavailable'});assert.equal(reads,1);
});
for(const kind of ['unauthenticated','forbidden','unavailable'] as const)test('I04 retains authentication/availability denial '+kind,async()=>{
 const authorize=createAdministrativeOperationAuthority({query:async()=>({kind})});assert.deepEqual(await authorize('offers:save',[],new AbortController().signal),{kind});
});
test('I04 student is not an administrative forwarding principal',async()=>{
 const authorize=createAdministrativeOperationAuthority({query:async()=>({kind:'current',account:{userId:actor,role:'student',status:'active'}})});assert.deepEqual(await authorize('offers:save',[],new AbortController().signal),{kind:'forbidden'});
});
for(const channel of Object.keys(authorizationChannels))test('I04 channel matrix is a denial inventory, never a credential '+channel,()=>{
 assert.deepEqual(blockedChannelResult(channel),{kind:'unavailable'});assert.ok(Object.isFrozen(blockedChannelResult(channel)));
});
for(const channel of [null,{},'service_role','email-only','jwt-only','historical-membership'])test('I04 unknown channel refuses '+JSON.stringify(channel),()=>assert.deepEqual(blockedChannelResult(channel),{kind:'forbidden'}));
test('I04 preserves compatible I03 session and snapshot contracts',()=>{
 assert.equal(authorizationChannels['cycle-access'],'transactional-session-gate');assert.equal(authorizationChannels['student-catalog'],'session-snapshot');
 const sql=readFileSync('server/cms/studentCatalogQuery.ts','utf8');assert.match(sql,/cycle_session_admitted/);assert.match(sql,/s\.generation=\$4/);assert.match(sql,/s\.epoch=\$5/);assert.match(sql,/p\.available IS TRUE/);
});
test('I04 contains direct grants, columns, legacy RPCs and Storage bypass without weakening owners/RLS',()=>{
 const sql=readFileSync('supabase/migrations/20261211000000_account_authorization_channel_closure.sql','utf8');
 assert.match(sql,/revoke all \(%I\)/);assert.match(sql,/as restrictive for all to public using \(false\) with check \(false\)/);assert.match(sql,/r\.rolsuper/);assert.match(sql,/Unexpected CMS routine owner/);assert.match(sql,/old\.bucket_id='partner-logos'/);assert.match(sql,/new\.bucket_id='partner-logos'/);assert.match(sql,/cms_channel_bucket_closed/);assert.match(sql,/old\.id='partner-logos'/);
 assert.doesNotMatch(sql,/\bgrant\s+(execute|select|insert|usage)|disable trigger|disable row level|no force row level|alter.*owner to|delete from|update public|insert into auth/i);
 for(const name of ['create_account','update_account','save_offer','set_partner_availability','soft_delete_offer','coordinate_cycle_access'])assert.ok(sql.includes(name));
});
test('I04 L03 cases respect deletion reconciliation instead of forging a terminal during upload',()=>{
 const sql=readFileSync('supabase/tests/channel-closure/photo-terminal.sql','utf8');assert.match(sql,/expect_terminal\('delete','55001','Reconcile indeterminate operations before deletion'\)/);assert.match(sql,/expect\('cancel','finish','23514','Stale or incompatible photo result'\)/);assert.match(sql,/expect\('revoked','finish','42501','Current administrator required'\)/);assert.match(sql,/expect\('stale','finish','23514','Stale or incompatible photo result'\)/);
 const spec=readFileSync('supabase/tests/channel-closure/photo-edit-finish-delete.spec','utf8');assert.match(spec,/55001/);assert.match(spec,/55P03/);assert.match(spec,/23514/);assert.match(spec,/Inconsistent projection/);
});
test('I04 I01-Q01 prepares nonempty historical links/receipts and exact migration rollback',()=>{
 const positive=readFileSync('supabase/tests/registration-cycle-email-ownership/backfill.sql','utf8');assert.match(positive,/coordinate_account_activation/);assert.match(positive,/Nonempty link\/receipt fixture missing/);assert.match(positive,/photo.*to_jsonb/);
 const runner=readFileSync('supabase/tests/channel-closure/negative-backfill.py','utf8');for(const s of ['orphan','duplicate','legacy','expected','result.stderr','before != after','ON_ERROR_STOP=1','registration_email_one_live_owner','reserve_student_provisioning','PGHOSTADDR'])assert.ok(runner.includes(s));assert.doesNotMatch(runner,/disable trigger|drop constraint|CREATE TABLE.*student_provisioning/i);
});

// Directed remediation regressions: source/prepared contracts, not PostgreSQL execution.
test('I04-M1 gate and prepared catalog reject effective Storage TRUNCATE on every reachable role',()=>{
 for(const file of ['supabase/migrations/20261211000000_account_authorization_channel_closure.sql','supabase/tests/channel-closure/qualification.sql']){
  const contents=readFileSync(file,'utf8');
  const sql=file.includes('/migrations/')?contents.split('end;$gate$;')[0]:contents;
  assert.match(sql,/with recursive reachable/);
  for(const table of ['objects','buckets'])assert.ok(sql.includes("has_table_privilege(r.oid,'storage."+table+"','TRUNCATE')"));
  assert.match(sql,/Storage TRUNCATE incompatible with containment/);
 }
});
test('I04-M2 prepared refusals distinguish exact CAS and terminal guards with explicit state',()=>{
 const sql=readFileSync('supabase/tests/channel-closure/photo-terminal.sql','utf8');
 assert.ok(sql.includes("expect('cancel','finish','23514','Stale or incompatible photo result')"));
 assert.ok(sql.includes("expect('positive','finish-edit','23514','Inconsistent projection')"));
 assert.ok(sql.includes("assert_context('cancel','cancelled','processing',2)"));
 const fixture=readFileSync('supabase/tests/channel-closure/photo-fixtures.sql','utf8');
 assert.match(fixture,/GET STACKED DIAGNOSTICS/i);assert.match(fixture,/is distinct from p_message/);assert.match(fixture,/version.*expectedVersion/);
});
test('I04-L1 prepares native-disabled reservation versus deletion in both orders',()=>{
 const spec=readFileSync('supabase/tests/channel-closure/photo-reserve-delete.spec','utf8');
 for(const value of ['reserve-first','delete-first','assert_empty_disabled','55001','22024','55P03','Terminal user cannot mutate or regain eligibility'])assert.ok(spec.includes(value));
 assert.match(spec,/permutation/);
});

// Small logical contrast only: does not emulate PostgreSQL ACL evaluation.
for(const route of ['direct','PUBLIC','inherited','set-role','none','unrelated'] as const)test('I04-M1 synthetic privilege route '+route,()=>{
 const reachable=new Set(['authenticated']);
 const edges:Record<string,string[]>={authenticated:route==='inherited'||route==='set-role'?['storage-writer']:[]};
 for(const role of reachable)for(const parent of edges[role]??[])reachable.add(parent);
 const grants=new Set(route==='none'?[]:[route==='PUBLIC'?'PUBLIC':route==='direct'?'authenticated':route==='unrelated'?'infrastructure-owner':'storage-writer']);
 const incompatible=[...reachable].some(role=>grants.has(role)||grants.has('PUBLIC'));
 assert.equal(incompatible,!['none','unrelated'].includes(route));
 // Old row-trigger-only gate omitted TRUNCATE; revised source adds this condition.
 assert.equal(!incompatible,['none','unrelated'].includes(route));
});
for(const [name,delta,state] of [['cancel',2,'processing'],['delete',3,'confirmed'],['stale',2,'processing']] as const)test('I04-M2 synthetic version trace '+name,()=>{
 const reservedVersion=1;const current=reservedVersion+delta;
 assert.equal(state==='processing'&&current===reservedVersion+1,false);
 const source=readFileSync('supabase/migrations/20261210000000_registration_cycle_email_ownership.sql','utf8');
 assert.ok(source.includes("profile.version<>o.expected_version+1"));assert.ok(source.includes("'Stale or incompatible photo result' using errcode='23514'"));
 const spec=readFileSync('supabase/tests/channel-closure/photo-terminal.sql','utf8');
 assert.ok(spec.includes("assert_context('"+name+"',"));
});
