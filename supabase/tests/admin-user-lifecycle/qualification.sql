-- PREPARED / NOT_EXECUTED. Exclusive disposable official Auth schema; selected
-- migrations through lifecycle, qualified owner/RLS and existing pt-BR ICU.
\set ON_ERROR_STOP on
begin isolation level read committed;
insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','admin@example.invalid'),('22222222-2222-4222-8222-222222222222','disabled@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin'),('22222222-2222-4222-8222-222222222222','student','disabled','Disabled');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
insert into cms_private.user_profiles(account_user_id,first_name,last_name,legacy_display_name,names_complete,photo_state) select user_id,null,null,display_name,false,'none' from public.accounts where user_id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');
do $cases$
declare actor uuid:='11111111-1111-4111-8111-111111111111';who uuid:='22222222-2222-4222-8222-222222222222';rid uuid:='33333333-3333-4333-8333-333333333333';linked uuid:='44444444-4444-4444-8444-444444444444';aid uuid:='55555555-5555-4555-8555-555555555555';pid uuid;v integer;r jsonb;w jsonb;e jsonb;before_profile jsonb;op uuid;
begin
 select profile_id,version,to_jsonb(p) into strict pid,v,before_profile from cms_private.user_profiles p where account_user_id=who;
 w:=jsonb_build_object('action','reactivate','actorUserId',actor,'targetId','account:'||who::text,'profileId',pid,'expectedVersion',v,'confirmed',true,'operationId',gen_random_uuid());
 r:=cms_private.coordinate_user_lifecycle(w);
 if r->>'kind' is distinct from 'admission-blocked' or (select status from public.accounts where user_id=who) is distinct from 'disabled' or exists(select 1 from public.cms_admins where user_id=who) then raise exception 'Old sessions could regain eligibility';end if;
 w:=w||jsonb_build_object('action','delete','operationId',gen_random_uuid());r:=cms_private.coordinate_user_lifecycle(w);
 if r->>'state' is distinct from 'deleted' or not exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=pid and version=v+1) then raise exception 'Terminal transition missing';end if;
 if not exists(select 1 from auth.users where id=who and email='disabled@example.invalid') or not exists(select 1 from public.accounts where user_id=who and status='disabled') then raise exception 'Physical history/identity removed';end if;
 begin perform cms_private.coordinate_user_lifecycle(w||jsonb_build_object('expectedVersion',v+1,'operationId',gen_random_uuid()));raise exception 'Terminal replay accepted';exception when sqlstate '22024' then null;end;
 begin update public.accounts set status='active' where user_id=who;raise exception 'Terminal reactivated by legacy writer';exception when sqlstate '22024' then null;end;
 begin delete from public.accounts where user_id=who;raise exception 'Terminal physically deleted';exception when sqlstate '22024' then null;end;
 if cms_private.admin_user_edit_detail(actor,'account:'||who::text)->>'kind' is distinct from 'not-found' then raise exception 'Terminal visible in editor';end if;
 if cms_private.read_admin_user_list(actor,'disabled@example.invalid','all',1)#>>'{page,total}' is distinct from '0' then raise exception 'Terminal still in directory';end if;
 r:=cms_private.coordinate_user_lifecycle(jsonb_build_object('action','assess-email','actorUserId',actor,'emailKey','disabled@example.invalid'));
 if r->>'state' is distinct from 'terminal' or r->>'reuse' is distinct from 'blocked' then raise exception 'Email silently released';end if;
 -- Unlinked cancellation freezes an in-flight invitation; no claim of external
 -- cancellation. Late observations are refused and cannot reopen eligibility.
 perform cms_private.reserve_user_registration(rid,actor,'cancel@example.invalid','Pending User','student',false,'Pending','User');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','registrationId',rid,'actorUserId',actor,'attemptId',aid,'previousAttemptId',null));
 select profile_id,version into strict pid,v from cms_private.user_profiles where registration_id=rid;
 r:=cms_private.coordinate_user_lifecycle(jsonb_build_object('action','cancel','actorUserId',actor,'targetId','intent:'||rid::text,'profileId',pid,'expectedVersion',v,'confirmed',true,'operationId',gen_random_uuid()));
 if r->>'state' is distinct from 'cancelled' or r->>'externalReconciliationRequired' is distinct from 'true' then raise exception 'External uncertainty lost';end if;
 begin update cms_private.admin_invitation_attempts set state='failed' where attempt_id=aid;raise exception 'Late writer reopened terminal';exception when sqlstate '22024' then null;end;
 begin perform cms_private.reserve_user_registration(gen_random_uuid(),actor,'cancel@example.invalid','New User','student',false,'New','User');
 -- Existing reservation returns duplicate-email, never a new cycle.
 if (select count(*) from cms_private.user_registration_intents where email_key='cancel@example.invalid') is distinct from 1::bigint then raise exception 'Terminal email reused';end if;end;
 -- Linked pending cancellation preserves Auth/account/profile and denies prior
 -- completion evidence without mutating that evidence or the invitation.
 rid:=linked;aid:=gen_random_uuid();who:='66666666-6666-4666-8666-666666666666';
 perform cms_private.reserve_user_registration(rid,actor,'linked-cancel@example.invalid','Linked Pending','student',false,'Linked','Pending');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','registrationId',rid,'actorUserId',actor,'attemptId',aid,'previousAttemptId',null));
 insert into auth.users(id,email) values(who,'linked-cancel@example.invalid');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','record','registrationId',rid,'actorUserId',actor,'attemptId',aid,'version',1,'observation',jsonb_build_object('kind','confirmed','authUserId',who)));
 e:=jsonb_build_object('kind','identity-provenance','evidenceId',gen_random_uuid(),'registrationId',rid,'attemptId',aid,'version',1,'authUserId',who,'email','linked-cancel@example.invalid','intendedRole','student','passwordStep','not-applicable');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','link','registrationId',rid,'actorUserId',actor,'evidence',e));
 select profile_id,version into strict pid,v from cms_private.user_profiles where registration_id=rid;
 perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action','cancel','actorUserId',actor,'targetId','account:'||who::text,'profileId',pid,'expectedVersion',v,'confirmed',true,'operationId',gen_random_uuid()));
 begin perform cms_private.coordinate_account_activation(jsonb_build_object('action','activate','registrationId',rid,'actorUserId',null,'evidence',e||jsonb_build_object('kind','initial-invitation-completed','evidenceId',gen_random_uuid(),'passwordStep','completed')));raise exception 'Old invitation admitted cancelled registration';exception when sqlstate '22024' then null;end;
 if not exists(select 1 from public.accounts where user_id=who and status='pending_invitation') or exists(select 1 from public.cms_admins where user_id=who) then raise exception 'Cancelled account activated';end if;
 select profile_id,version into strict pid,v from cms_private.user_profiles where account_user_id=actor;
 begin perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action','delete','actorUserId',actor,'targetId','account:'||actor::text,'profileId',pid,'expectedVersion',v,'confirmed',true,'operationId',gen_random_uuid()));raise exception 'Own/last administrator removed';exception when insufficient_privilege then null;end;
 if has_function_privilege('authenticated','cms_private.coordinate_user_lifecycle(jsonb)','EXECUTE') or has_function_privilege('anon','cms_private.coordinate_user_lifecycle(jsonb)','EXECUTE') then raise exception 'Operational ACL widened';end if;
end;$cases$;
rollback;
