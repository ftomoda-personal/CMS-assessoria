-- PREPARED / NOT_EXECUTED. Exclusive synthetic DB through I-02, BEFORE I-03.
-- Commits fixtures. Discard the entire DB after qualification; no real Auth calls.
\set ON_ERROR_STOP on
begin;
create schema i03_test;
revoke all on schema i03_test from public,anon,authenticated,service_role;
create table i03_test.fixtures(name text primary key,pid uuid,subject_id uuid,sid uuid,old_pid uuid,rid uuid,aid uuid,digest text);
insert into auth.users(id,email) values
 ('11111111-1111-4111-8111-111111111111','i03-admin-a@example.invalid'),
 ('22222222-2222-4222-8222-222222222222','i03-admin-b@example.invalid'),
 ('33333333-3333-4333-8333-333333333333','i03-student@example.invalid'),
 ('44444444-4444-4444-8444-444444444444','i03-new-admin@example.invalid'),
 ('55555555-5555-4555-8555-555555555555','i03-rollback@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values
 ('11111111-1111-4111-8111-111111111111','administrator','active','Admin A'),
 ('22222222-2222-4222-8222-222222222222','administrator','active','Admin B'),
 ('33333333-3333-4333-8333-333333333333','administrator','disabled','Historical Administrator'),
 ('44444444-4444-4444-8444-444444444444','student','disabled','Historical Student');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state)
 select user_id,display_name,false,'none' from public.accounts where user_id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444');
insert into i03_test.fixtures(name,pid,subject_id,sid)
 select case a.user_id when '11111111-1111-4111-8111-111111111111' then 'admin-a' else 'admin-b' end,p.profile_id,a.user_id,
 case a.user_id when '11111111-1111-4111-8111-111111111111' then 'aaaaaaaa-aaaa-4aaa-8aaa-111111111111'::uuid else 'bbbbbbbb-bbbb-4bbb-8bbb-222222222222'::uuid end
 from public.accounts a join cms_private.user_profiles p on p.account_user_id=a.user_id where a.role='administrator' and a.status='active';
do $fixture$
declare who uuid;old_pid uuid;new_pid uuid;rid uuid;aid uuid;mail text;role_name text;name text;proof jsonb;n bigint;
begin
 foreach name in array array['student','new-admin','rollback'] loop
  who:=case name when 'student' then '33333333-3333-4333-8333-333333333333'::uuid when 'new-admin' then '44444444-4444-4444-8444-444444444444'::uuid else '55555555-5555-4555-8555-555555555555'::uuid end;
  mail:=case name when 'student' then 'i03-student@example.invalid' when 'new-admin' then 'i03-new-admin@example.invalid' else 'i03-rollback@example.invalid' end;
  role_name:=case when name='student' then 'student' else 'administrator' end;
  old_pid:=null;
  if name<>'rollback' then
   select profile_id into strict old_pid from cms_private.user_profiles where account_user_id=who;
   perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action','delete','actorUserId','11111111-1111-4111-8111-111111111111','targetId','account:'||who::text,'profileId',old_pid,'expectedVersion',(select version from cms_private.user_profiles where profile_id=old_pid),'confirmed',true,'operationId',gen_random_uuid()));
  end if;
  rid:=gen_random_uuid();aid:=gen_random_uuid();n:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
  proof:=jsonb_build_object('mode','synthetic-only','case',case when old_pid is null then 'unmanaged-qualified' else 'terminal-owned' end,'subjectId',who,'originCycleId',old_pid,'reference',gen_random_uuid(),'observedAtMs',n,'validUntilMs',n+3600000);
  new_pid:=cms_private.reserve_reconciled_cycle_registration('11111111-1111-4111-8111-111111111111',rid,mail,'New',name,role_name,proof);
  proof:=jsonb_build_object('case',case when old_pid is null then 'unmanaged-qualified' else 'terminal-owned' end,'subjectId',who,'reference',gen_random_uuid(),'observedAtMs',n,'validUntilMs',n+3600000,'effect','confirmed');
  insert into i03_test.fixtures(name,pid,subject_id,old_pid,rid,aid,digest) values(name,new_pid,who,old_pid,rid,aid,case name when 'student' then repeat('a',64) when 'new-admin' then repeat('b',64) else repeat('c',64) end);
  perform cms_private.coordinate_cycle_identity_invitation(jsonb_build_object('action','reserve','actorUserId','11111111-1111-4111-8111-111111111111','cycleId',new_pid,'operationId',gen_random_uuid(),'mode','synthetic-only','expectedVersion',1,'attemptId',aid,'version',1,'previousAttemptId',null,'digest',(select f.digest from i03_test.fixtures f where f.pid=new_pid),'issuedAtMs',n,'expiresAtMs',n+3600000,'observation',proof));
  proof:=proof||jsonb_build_object('reference',gen_random_uuid());
  perform cms_private.coordinate_cycle_identity_invitation(jsonb_build_object('action','record','actorUserId','11111111-1111-4111-8111-111111111111','cycleId',new_pid,'operationId',gen_random_uuid(),'mode','synthetic-only','expectedVersion',1,'attemptId',aid,'version',1,'observation',proof));
 end loop;
end;$fixture$;
create table i03_test.history as
 select 'account'::text as source,to_jsonb(a) as value from public.accounts a where a.user_id in ('33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444')
 union all select 'profile',to_jsonb(p) from cms_private.user_profiles p where p.profile_id in(select old_pid from i03_test.fixtures where old_pid is not null);
set constraints all immediate;
commit;
