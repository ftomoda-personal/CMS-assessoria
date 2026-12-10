-- PREPARED / NOT_EXECUTED. Exclusive disposable DB through I-01, NOT I-02.
-- This harness commits synthetic fixture + I-02 migration. Discard whole DB.
-- Does not qualify/remediate I01-Q01 or execute the earlier backfill tests.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','backfill-admin@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state) values('11111111-1111-4111-8111-111111111111','Admin',false,'none');
do $$
declare actor uuid:='11111111-1111-4111-8111-111111111111';rid uuid:='22222222-2222-4222-8222-222222222222';aid uuid:='33333333-3333-4333-8333-333333333333';who uuid:='44444444-4444-4444-8444-444444444444';pid uuid;v integer;e jsonb;
begin
 perform cms_private.reserve_user_registration(rid,actor,'backfill-linked@example.invalid','Linked','student',false,'Linked','');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','registrationId',rid,'actorUserId',actor,'attemptId',aid,'previousAttemptId',null));
 insert into auth.users(id,email) values(who,'backfill-linked@example.invalid');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','record','registrationId',rid,'actorUserId',actor,'attemptId',aid,'version',1,'observation',jsonb_build_object('kind','confirmed','authUserId',who)));
 e:=jsonb_build_object('kind','identity-provenance','evidenceId',gen_random_uuid(),'registrationId',rid,'attemptId',aid,'version',1,'authUserId',who,'email','backfill-linked@example.invalid','intendedRole','student','passwordStep','not-applicable');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','link','registrationId',rid,'actorUserId',actor,'evidence',e));
 select profile_id,version into strict pid,v from cms_private.user_profiles where registration_id=rid;
 perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action','cancel','actorUserId',actor,'targetId','account:'||who::text,'profileId',pid,'expectedVersion',v,'confirmed',true,'operationId',gen_random_uuid()));
end;$$;
create temp table i02_before on commit preserve rows as
 select 'accounts'::text as source,to_jsonb(a) as value from public.accounts a
 union all select 'profiles',to_jsonb(p) from cms_private.user_profiles p
 union all select 'intents',to_jsonb(i) from cms_private.user_registration_intents i
 union all select 'links',to_jsonb(l) from cms_private.account_registration_links l
 union all select 'attempts',to_jsonb(t) from cms_private.admin_invitation_attempts t
 union all select 'members',to_jsonb(m) from public.cms_admins m
 union all select 'terminals',to_jsonb(t) from cms_private.user_lifecycle_terminals t
 union all select 'ownership',to_jsonb(o) from cms_private.registration_email_ownership o;
commit;
\ir ../../migrations/20261210010000_auth_identity_provenance.sql
begin;
create temp table i02_after as
 select 'accounts'::text as source,to_jsonb(a) as value from public.accounts a
 union all select 'profiles',to_jsonb(p) from cms_private.user_profiles p
 union all select 'intents',to_jsonb(i) from cms_private.user_registration_intents i
 union all select 'links',to_jsonb(l) from cms_private.account_registration_links l
 union all select 'attempts',to_jsonb(t)-'cms_superseded' from cms_private.admin_invitation_attempts t
 union all select 'members',to_jsonb(m) from public.cms_admins m
 union all select 'terminals',to_jsonb(t) from cms_private.user_lifecycle_terminals t
 union all select 'ownership',to_jsonb(o) from cms_private.registration_email_ownership o;
do $$
begin
 if exists((select * from i02_before) except all(select * from i02_after)) or exists((select * from i02_after) except all(select * from i02_before)) then raise exception 'Historical state/reference changed';end if;
 if (select count(*) from cms_private.cycle_accounts) is distinct from (select count(*) from cms_private.user_profiles) then raise exception 'Missing cycle account';end if;
 if not exists(select 1 from cms_private.cycle_auth_links l join cms_private.user_lifecycle_terminals t on t.profile_id=l.cycle_id where l.subject_id='44444444-4444-4444-8444-444444444444' and not l.is_current) then raise exception 'Terminal map missing/current';end if;
 if (select count(*) from cms_private.cycle_memberships) is distinct from (select count(*) from public.cms_admins) then raise exception 'Membership backfill mismatch';end if;
 perform cms_private.assert_cycle_subject_mapping();
end;$$;
rollback;
