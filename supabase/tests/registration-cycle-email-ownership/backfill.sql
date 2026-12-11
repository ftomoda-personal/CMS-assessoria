-- PREPARED / NOT_EXECUTED. PSQL harness for EXCLUSIVE DISPOSABLE DB only.
-- Chain ALREADY applied through lifecycle, but NOT the Increment 01 migration.
-- It COMMITs only synthetic fixture + tested migration. Discard the entire DB
-- after qualification; never run against an existing user/development dataset.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','backfill@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Backfill');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state) values('11111111-1111-4111-8111-111111111111','Backfill',false,'none');
select cms_private.reserve_user_registration('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','backfill-pending@example.invalid','Pending','student',false);
-- Include both terminal and still-pending cycles, without changing old IDs.
select cms_private.reserve_user_registration('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','backfill-terminal@example.invalid','Terminal','student',false);
do $$ declare pid uuid;v integer;begin
 select profile_id,version into strict pid,v from cms_private.user_profiles where registration_id='33333333-3333-4333-8333-333333333333';
 perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action','cancel','actorUserId','11111111-1111-4111-8111-111111111111','targetId','intent:33333333-3333-4333-8333-333333333333','profileId',pid,'expectedVersion',v,'confirmed',true,'operationId','44444444-4444-4444-8444-444444444444'));
end;$$;
-- I04/I01-Q01: nonempty historical link, activation receipt and photo history.
select cms_private.reserve_user_registration('66666666-6666-4666-8666-666666666666','11111111-1111-4111-8111-111111111111','backfill-linked@example.invalid','Linked User','student',false,'Linked','User');
select cms_private.coordinate_admin_invitation('{"action":"reserve","registrationId":"66666666-6666-4666-8666-666666666666","actorUserId":"11111111-1111-4111-8111-111111111111","attemptId":"88888888-8888-4888-8888-888888888888","previousAttemptId":null}');
insert into auth.users(id,email) values('77777777-7777-4777-8777-777777777777','backfill-linked@example.invalid');
select cms_private.coordinate_admin_invitation('{"action":"record","registrationId":"66666666-6666-4666-8666-666666666666","actorUserId":"11111111-1111-4111-8111-111111111111","attemptId":"88888888-8888-4888-8888-888888888888","version":1,"observation":{"kind":"confirmed","authUserId":"77777777-7777-4777-8777-777777777777"}}');
do $$declare e jsonb;pid uuid;v integer;op uuid:=gen_random_uuid();b jsonb;begin
 e:=jsonb_build_object('kind','identity-provenance','evidenceId',gen_random_uuid(),'registrationId','66666666-6666-4666-8666-666666666666','attemptId','88888888-8888-4888-8888-888888888888','version',1,'authUserId','77777777-7777-4777-8777-777777777777','email','backfill-linked@example.invalid','intendedRole','student','passwordStep','not-applicable');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','link','registrationId',e->>'registrationId','actorUserId','11111111-1111-4111-8111-111111111111','evidence',e));
 e:=e||jsonb_build_object('kind','initial-invitation-completed','evidenceId',gen_random_uuid(),'passwordStep','completed');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','activate','registrationId',e->>'registrationId','actorUserId',null,'evidence',e));
 select profile_id,version into strict pid,v from cms_private.user_profiles where account_user_id='77777777-7777-4777-8777-777777777777';
 b:=jsonb_build_object('operationId',op,'profileId',pid,'expectedVersion',v,'objectKey','profiles/'||pid::text||'/'||op::text||'.png','mediaType','image/png','size',58,'sha256',repeat('a',64));
 perform cms_private.coordinate_user_profile(jsonb_build_object('action','reserve','profileId',pid,'actorUserId','11111111-1111-4111-8111-111111111111','binding',b));
 perform cms_private.coordinate_user_profile(jsonb_build_object('action','finish','profileId',pid,'actorUserId','11111111-1111-4111-8111-111111111111','binding',b,'outcome','stored'));
 if (select count(*) from cms_private.account_registration_links where registration_id='66666666-6666-4666-8666-666666666666') is distinct from 1 or (select count(*) from cms_private.account_activation_receipts where registration_id='66666666-6666-4666-8666-666666666666') is distinct from 1 then raise exception 'Nonempty link/receipt fixture missing';end if;
end;$$;
create temp table cycle_backfill_before on commit preserve rows as
 select 'profiles'::text as source,to_jsonb(p) as value from cms_private.user_profiles p
 union all select 'accounts',to_jsonb(a) from public.accounts a
 union all select 'intents',to_jsonb(i) from cms_private.user_registration_intents i
 union all select 'links',to_jsonb(l) from cms_private.account_registration_links l
 union all select 'memberships',to_jsonb(m) from public.cms_admins m
 union all select 'terminals',to_jsonb(t) from cms_private.user_lifecycle_terminals t union all select 'activation',to_jsonb(t) from cms_private.account_activation_receipts t union all select 'photo',to_jsonb(t) from cms_private.profile_photo_attempts t union all select 'attempts',to_jsonb(t) from cms_private.admin_invitation_attempts t;
commit;
\ir ../../migrations/20261210000000_registration_cycle_email_ownership.sql
begin;
do $$
begin
 if (select count(*) from cms_private.registration_cycles) is distinct from (select count(*) from cms_private.user_profiles)
  or (select count(*) from cms_private.registration_email_ownership) is distinct from (select count(*) from cms_private.user_profiles) then raise exception 'Cycle/claim cardinality mismatch';end if;
 if exists(select 1 from cms_private.registration_cycles c left join cms_private.registration_email_ownership o using(cycle_id) where o.cycle_id is null or o.email_key is distinct from c.email_key) then raise exception 'Backfill identity/key mismatch';end if;
 if exists((select source,value from cycle_backfill_before) except all (
  select 'profiles',to_jsonb(p) from cms_private.user_profiles p union all select 'accounts',to_jsonb(a) from public.accounts a
  union all select 'intents',to_jsonb(i) from cms_private.user_registration_intents i union all select 'links',to_jsonb(l) from cms_private.account_registration_links l
  union all select 'memberships',to_jsonb(m) from public.cms_admins m union all select 'terminals',to_jsonb(t) from cms_private.user_lifecycle_terminals t union all select 'activation',to_jsonb(t) from cms_private.account_activation_receipts t union all select 'photo',to_jsonb(t) from cms_private.profile_photo_attempts t union all select 'attempts',to_jsonb(t) from cms_private.admin_invitation_attempts t))
  or (select count(*) from cycle_backfill_before) is distinct from ((select count(*) from cms_private.user_profiles)+(select count(*) from public.accounts)+(select count(*) from cms_private.user_registration_intents)+(select count(*) from cms_private.account_registration_links)+(select count(*) from public.cms_admins)+(select count(*) from cms_private.user_lifecycle_terminals)+(select count(*) from cms_private.account_activation_receipts)+(select count(*) from cms_private.profile_photo_attempts)+(select count(*) from cms_private.admin_invitation_attempts)) then raise exception 'Historical rows changed';end if;
 if not exists(select 1 from cms_private.registration_cycles c join cms_private.registration_email_ownership o using(cycle_id) where c.email_key='backfill-terminal@example.invalid' and c.terminal_state='cancelled' and o.released and o.version=2 and o.terminal_operation_id='44444444-4444-4444-8444-444444444444') then raise exception 'Terminal backfill occupies live key or lost operation';end if;
 if to_regclass('cms_private.cycle_session_admissions') is not null or to_regclass('cms_private.cycle_auth_evidence') is not null then raise exception 'Unexpected later admission schema in I01 harness';end if;
 perform cms_private.assert_registration_cycle_ownership();
end;$$;
rollback;
