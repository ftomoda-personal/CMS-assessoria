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
create temp table cycle_backfill_before on commit preserve rows as
 select 'profiles'::text as source,to_jsonb(p) as value from cms_private.user_profiles p
 union all select 'accounts',to_jsonb(a) from public.accounts a
 union all select 'intents',to_jsonb(i) from cms_private.user_registration_intents i
 union all select 'links',to_jsonb(l) from cms_private.account_registration_links l
 union all select 'memberships',to_jsonb(m) from public.cms_admins m
 union all select 'terminals',to_jsonb(t) from cms_private.user_lifecycle_terminals t;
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
  union all select 'memberships',to_jsonb(m) from public.cms_admins m union all select 'terminals',to_jsonb(t) from cms_private.user_lifecycle_terminals t))
  or (select count(*) from cycle_backfill_before) is distinct from ((select count(*) from cms_private.user_profiles)+(select count(*) from public.accounts)+(select count(*) from cms_private.user_registration_intents)+(select count(*) from cms_private.account_registration_links)+(select count(*) from public.cms_admins)+(select count(*) from cms_private.user_lifecycle_terminals)) then raise exception 'Historical rows changed';end if;
 if not exists(select 1 from cms_private.registration_cycles c join cms_private.registration_email_ownership o using(cycle_id) where c.email_key='backfill-terminal@example.invalid' and c.terminal_state='cancelled' and o.released and o.version=2 and o.terminal_operation_id='44444444-4444-4444-8444-444444444444') then raise exception 'Terminal backfill occupies live key or lost operation';end if;
 perform cms_private.assert_registration_cycle_ownership();
end;$$;
rollback;
