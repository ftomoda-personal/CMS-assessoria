-- PREPARED / NOT_EXECUTED. Exclusive synthetic DB, chain through Increment 01.
-- Qualified common owner/Auth visibility/ICU; no runtime grants. Whole fixture
-- and all owner-only DML are rolled back; direct synthetic inserts are NOT APIs.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email) values
 ('11111111-1111-4111-8111-111111111111','cycle-admin@example.invalid'),
 ('22222222-2222-4222-8222-222222222222','cycle-disabled@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values
 ('11111111-1111-4111-8111-111111111111','administrator','active','Cycle Admin'),
 ('22222222-2222-4222-8222-222222222222','student','disabled','Cycle Disabled');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state)
 select user_id,display_name,false,'none' from public.accounts where user_id in
 ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');
do $cases$
declare actor uuid:='11111111-1111-4111-8111-111111111111';who uuid:='22222222-2222-4222-8222-222222222222';
 rid uuid:='33333333-3333-4333-8333-333333333333';pid uuid;old_pid uuid;aid uuid:=gen_random_uuid();subject uuid:=gen_random_uuid();v integer;r jsonb;e jsonb;before_profile jsonb;released_op uuid;
begin
 perform cms_private.assert_registration_cycle_ownership();
 select cycle_id,version into strict pid,v from cms_private.registration_cycles where account_user_id=who;
 if pid=who or (select count(*) from cms_private.registration_email_ownership where cycle_id=pid and not released and version=1) is distinct from 1::bigint then raise exception 'Independent disabled cycle ownership missing';end if;
 if cms_private.classify_registration_cycle_email('cycle-disabled@example.invalid') is distinct from 'nonterminal' then raise exception 'Disabled stopped occupying';end if;
 -- Existing actor checks, own/last administrator safeguards remain enforced.
 begin
  perform cms_private.reserve_user_registration(gen_random_uuid(),who,'unauthorized@example.invalid','Denied','student',false);
  raise exception 'Disabled actor registered';
 exception when insufficient_privilege then null;end;
 r:=cms_private.reserve_user_registration(rid,actor,'cycle-pending@example.invalid','Cycle Pending','student',false,'Cycle','Pending');
 if r->>'decision' is distinct from 'accepted' then raise exception 'Pending reservation missing';end if;
 select cycle_id,version into strict pid,v from cms_private.registration_cycles where registration_id=rid;old_pid:=pid;
 if pid=rid or (select count(*) from cms_private.registration_email_ownership where cycle_id=pid and not released) is distinct from 1::bigint then raise exception 'Intent/cycle identity conflated';end if;
 if cms_private.classify_registration_cycle_email('cycle-pending@example.invalid') is distinct from 'nonterminal' then raise exception 'Pending not occupying';end if;
 -- Exact pending link must keep the original profile/cycle and claim.
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','registrationId',rid,'actorUserId',actor,'attemptId',aid,'previousAttemptId',null));
 insert into auth.users(id,email) values(subject,'cycle-pending@example.invalid');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','record','registrationId',rid,'actorUserId',actor,'attemptId',aid,'version',1,'observation',jsonb_build_object('kind','confirmed','authUserId',subject)));
 e:=jsonb_build_object('kind','identity-provenance','evidenceId',gen_random_uuid(),'registrationId',rid,'attemptId',aid,'version',1,'authUserId',subject,'email','cycle-pending@example.invalid','intendedRole','student','passwordStep','not-applicable');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','link','registrationId',rid,'actorUserId',actor,'evidence',e));
 select cycle_id,version into strict pid,v from cms_private.registration_cycles where registration_id=rid and account_user_id=subject;
 if pid is distinct from old_pid or (select count(*) from cms_private.registration_cycles where registration_id=rid or account_user_id=subject) is distinct from 1::bigint then raise exception 'Link created another cycle';end if;
 select to_jsonb(p) into strict before_profile from cms_private.user_profiles p where profile_id=pid;
 -- Version CAS and UUID/email cannot retarget the cycle.
 begin update cms_private.user_profiles set profile_id=gen_random_uuid() where profile_id=pid;raise exception 'Cycle ID replaced';exception when check_violation then null;end;
 begin update cms_private.user_profiles set account_user_id=who where profile_id=pid;raise exception 'Subject retargeted';exception when check_violation then null;end;
 begin update cms_private.registration_email_ownership set released=true,version=2 where cycle_id=pid;raise exception 'Release without terminal';exception when check_violation then null;end;
 if (select to_jsonb(p) from cms_private.user_profiles p where profile_id=pid) is distinct from before_profile then raise exception 'Failed writes changed history';end if;
 -- Cancel atomically releases only cadastral ownership; original rows stay.
 released_op:=gen_random_uuid();
 perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action','cancel','actorUserId',actor,'targetId','account:'||subject::text,'profileId',pid,'expectedVersion',v,'confirmed',true,'operationId',released_op));
 if not exists(select 1 from cms_private.registration_email_ownership where cycle_id=pid and released and version=2 and terminal_operation_id=released_op) then raise exception 'Atomic release absent';end if;
 if not exists(select 1 from public.accounts where user_id=subject and status='pending_invitation') or exists(select 1 from public.cms_admins where user_id=subject) then raise exception 'Cancel inherited/changed eligibility';end if;
 r:=cms_private.reserve_user_registration(gen_random_uuid(),actor,'cycle-pending@example.invalid','Another','student',false,'Another','');
 if r->>'decision' is distinct from 'duplicate-email' then raise exception 'RN13 operational gate removed';end if;
 if cms_private.classify_registration_cycle_email('cycle-pending@example.invalid') is distinct from 'terminal' then raise exception 'Terminal history treated as live';end if;
 -- Owner-only synthetic new INTENT cycle: tests structural representation, NOT
 -- operational registration/reconciliation. No Auth subject or privilege reused.
 insert into cms_private.user_registration_intents(registration_id,actor_user_id,email,display_name,intended_role)
  values(gen_random_uuid(),actor,'cycle-pending@example.invalid','Independent New','student');
 if (select count(*) from cms_private.registration_cycles where email_key='cycle-pending@example.invalid') is distinct from 2::bigint then raise exception 'History collapsed';end if;
 if (select count(*) from cms_private.registration_email_ownership where email_key='cycle-pending@example.invalid' and not released) is distinct from 1::bigint then raise exception 'Live uniqueness lost';end if;
 if exists(select 1 from cms_private.registration_cycles where email_key='cycle-pending@example.invalid' and terminal_state is null and (account_user_id is not null or auth_subject_id is not null)) then raise exception 'Auth inherited by email';end if;
 if cms_private.classify_registration_cycle_email('cycle-pending@example.invalid') is distinct from 'nonterminal' then raise exception 'L01 terminal intent hid live cycle';end if;
 begin insert into cms_private.user_registration_intents(registration_id,actor_user_id,email,display_name,intended_role) values(gen_random_uuid(),actor,'CYCLE-PENDING@example.invalid','Conflict','student');raise exception 'Live owner duplicated';exception when unique_violation then null;end;
 -- Direct historical account path cannot COMMIT a profile-less identity. Force
 -- deferred constraints inside subtransaction so the negative assertion is real.
 begin
  insert into auth.users(id,email) values(gen_random_uuid(),'orphan-cycle@example.invalid') returning id into subject;
  insert into public.accounts(user_id,role,status,display_name) values(subject,'student','pending_invitation','Orphan');
  set constraints all immediate;
  raise exception 'Orphan writer committed';
 exception when check_violation then null;end;
 -- Existing terminal account cannot be reused as the new cycle's subject.
 begin update cms_private.user_profiles set account_user_id=(select account_user_id from cms_private.user_profiles where profile_id=old_pid) where registration_id<>rid and account_user_id is null and profile_id in(select cycle_id from cms_private.registration_cycles where email_key='cycle-pending@example.invalid' and terminal_state is null);raise exception 'Terminal subject reused';exception when check_violation or unique_violation then null;end;
 -- Exact L01 regression: terminal INTENT plus a different live ACCOUNT.
 rid:=gen_random_uuid();
 perform cms_private.reserve_user_registration(rid,actor,'l01-overlap@example.invalid','Old Intent','student',false);
 select profile_id,version into strict pid,v from cms_private.user_profiles where registration_id=rid;
 perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action','cancel','actorUserId',actor,'targetId','intent:'||rid::text,'profileId',pid,'expectedVersion',v,'confirmed',true,'operationId',gen_random_uuid()));
 subject:=gen_random_uuid();
 insert into auth.users(id,email) values(subject,'l01-overlap@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values(subject,'student','disabled','New Account');
 insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state) values(subject,'New Account',false,'none');
 r:=cms_private.coordinate_user_lifecycle(jsonb_build_object('action','assess-email','actorUserId',actor,'emailKey','l01-overlap@example.invalid'));
 if r->>'state' is distinct from 'nonterminal' or r->>'reuse' is distinct from 'blocked'
  or jsonb_array_length(r#>'{assessment,cycles}') is distinct from 2 then raise exception 'L01 live account hidden by terminal intention';end if;
 -- Provider-only email drift is not silently adopted as cadastral transfer.
 -- The exception rolls the synthetic drift back; no Auth mutation is executed
 -- by this artifact until separately authorized dynamic qualification.
 begin
  update auth.users set email='drift@example.invalid' where id=subject;
  perform cms_private.account_cycle_is_consistent(subject);
  raise exception 'Provider drift silently changed ownership';
 exception when sqlstate '55000' or check_violation then null;end;
 -- RN14 remains admission-blocked; no status/membership restoration.
 select profile_id,version into strict pid,v from cms_private.user_profiles where account_user_id=who;
 r:=cms_private.coordinate_user_lifecycle(jsonb_build_object('action','reactivate','actorUserId',actor,'targetId','account:'||who::text,'profileId',pid,'expectedVersion',v,'confirmed',true,'operationId',gen_random_uuid()));
 if r->>'kind' is distinct from 'admission-blocked' or (select status from public.accounts where user_id=who) is distinct from 'disabled' then raise exception 'RN14 barrier removed';end if;
 if has_table_privilege('authenticated','cms_private.registration_email_ownership','SELECT') or has_function_privilege('anon','cms_private.classify_registration_cycle_email(text)','EXECUTE') then raise exception 'Runtime authority introduced';end if;
end;$cases$;
set constraints all immediate;
rollback;
