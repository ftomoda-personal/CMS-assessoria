/** PREPARED, NOT RUN in the contained implementation intervention.
 * Requires an explicitly authorized disposable PostgreSQL database with the
 * three selected CMS migrations and official Auth schema, empty fixtures.
 * Runs SQL semantics as setup owner; does NOT qualify Auth, runtime ACLs or RLS.
 * No database creation/migrations/role/grant changes or remote destination.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client } from 'pg';
import { STUDENT_CATALOG_SQL } from '../../../server/cms/studentCatalogQuery.ts';
const enabled=process.env.CMS_STUDENT_SQL_RUN==='authorized-local';
test('prepared real PostgreSQL student snapshot qualification', {skip:!enabled},async t=>{
 const port=Number(process.env.CMS_STUDENT_SQL_PORT);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Explicit local port required');
 const password=process.env.CMS_STUDENT_SQL_PASSWORD;
 if(!password)throw Error('Synthetic local password required');
 const client=new Client({host:'127.0.0.1',port,database:'cms_student_catalog_test',user:'postgres',password,connectionTimeoutMillis:2000,query_timeout:5000});
 await client.connect();
 try {
  const identity=await client.query('SELECT current_database() AS db, current_user AS owner');
  assert.deepEqual(identity.rows,[{db:'cms_student_catalog_test',owner:'postgres'}]);
  await client.query('BEGIN');
  await client.query(`SET LOCAL statement_timeout = '3s'`);
  const a='a1111111-1111-4111-8111-111111111111',b='b2222222-2222-4222-8222-222222222222';
  const p='c3333333-3333-4333-8333-333333333333';
  await client.query('INSERT INTO auth.users(id) VALUES ($1),($2)',[a,b]);
  await client.query(`INSERT INTO public.accounts(user_id,role,status,display_name) VALUES ($1,'student','active','A'),($2,'student','active','B')`,[a,b]);
  await client.query(`INSERT INTO public.partners(id,name,website) VALUES ($1,'Parceiro','https://example.invalid')`,[p]);
  const admin='d4444444-4444-4444-8444-444444444444';
  await client.query('INSERT INTO auth.users(id) VALUES ($1)',[admin]);
  await client.query('INSERT INTO public.cms_admins(user_id) VALUES ($1)',[admin]);
  await client.query(`SELECT set_config('request.jwt.claim.sub',$1,true)`,[admin]);
  const active='e5555555-5555-4555-8555-555555555555',draft='f6666666-6666-4666-8666-666666666666';
  // Use the existing guards for publication; no disabled triggers or fake status function.
  await client.query(`INSERT INTO public.offers(id,partner_id,title,description,starts_on,published_at)
    VALUES($1,$2,'Ativa','Descrição',cms_private.business_date(),transaction_timestamp())`,[active,p]);
  await client.query(`INSERT INTO public.offers(id,partner_id,title,description,publication_mode,starts_on)
    VALUES($1,$2,'Agendada sem publicação','Descrição','scheduled',cms_private.business_date())`,[draft,p]);
  const read=async(actor:string)=>(await client.query(STUDENT_CATALOG_SQL,[actor])).rows[0].result;
  await t.test('same complete eligible set for two active students; schedule date alone never publishes',async()=>{
   const x=await read(a),y=await read(b);
   assert.deepEqual(x.offers,y.offers);assert.deepEqual(x.offers.map((o:{id:string})=>o.id),[active]);
   assert.equal(x.membership,null);assert.equal(x.account.userId,a);
  });
  await t.test('pending and disabled snapshots have no offers',async()=>{
   for(const status of ['pending_invitation','disabled']){
    await client.query('UPDATE public.accounts SET status=$2 WHERE user_id=$1',[a,status]);assert.deepEqual((await read(a)).offers,[]);
   }
   await client.query(`UPDATE public.accounts SET status='active' WHERE user_id=$1`,[a]);
  });
  await t.test('inactive partner and inactive offer excluded',async()=>{
   // Setup-owner mutation tests query semantics only, not authorized business commands.
   await client.query('UPDATE public.partners SET available=false WHERE id=$1',[p]);assert.deepEqual((await read(a)).offers,[]);
   await client.query('UPDATE public.partners SET available=true WHERE id=$1',[p]);
   await client.query('UPDATE public.offers SET enabled=true WHERE id=$1',[active]);
   assert.deepEqual((await read(a)).offers.map((o:{id:string})=>o.id),[active]);
   await client.query('UPDATE public.offers SET enabled=false WHERE id=$1',[active]);assert.deepEqual((await read(a)).offers,[]);
  });
  await t.test('absent account and conflicting membership produce no eligible data',async()=>{
   await client.query('UPDATE public.offers SET enabled=true WHERE id=$1',[active]);
   assert.equal((await read(a)).offers.length,1);
   assert.deepEqual((await read(admin)).offers,[]);
   await client.query('INSERT INTO public.cms_admins(user_id) VALUES ($1)',[a]);assert.deepEqual((await read(a)).offers,[]);
  });
 } finally { try { await client.query('ROLLBACK'); } finally { await client.end(); } }
});
