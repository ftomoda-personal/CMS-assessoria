-- PREPARED / NOT_EXECUTED. All selected migrations including profile migration.
-- SQL observations below are synthetic Storage ACKs, not real object validation.
\set ON_ERROR_STOP on
begin isolation level read committed;
insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','admin@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
do $cases$
declare actor uuid:='11111111-1111-4111-8111-111111111111';rid uuid:='33333333-3333-4333-8333-333333333333';who uuid:='44444444-4444-4444-8444-444444444444';
 aid uuid:='55555555-5555-4555-8555-555555555555';operation uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';pid uuid;v integer;r jsonb;b jsonb;e jsonb;principal record;
begin
 r:=cms_private.reserve_user_registration(rid,actor,'new@example.invalid','João Pedro da Conceição','student',true,'João Pedro','da Conceição');pid:=(r->>'profile_id')::uuid;
 if pid is null or not exists(select 1 from cms_private.user_profiles where profile_id=pid and first_name='João Pedro' and last_name='da Conceição' and photo_state='requested') then raise exception 'Separate names missing';end if;
 select version into v from cms_private.user_profiles where profile_id=pid;
 b:=jsonb_build_object('operationId',operation,'profileId',pid,'expectedVersion',v,'objectKey','profiles/'||pid::text||'/'||operation::text||'.png','mediaType','image/png','size',58,'sha256',repeat('a',64));
 begin perform cms_private.coordinate_user_profile(jsonb_build_object('action','reserve','profileId',pid,'actorUserId',actor,'binding',b||jsonb_build_object('objectKey','public/wrong.png')));raise exception 'Invalid key accepted';exception when check_violation then null;end;
 r:=cms_private.coordinate_user_profile(jsonb_build_object('action','reserve','profileId',pid,'actorUserId',actor,'binding',b));
 if r#>'{profile,photo}'<>'null'::jsonb or r#>>'{profile,photoState}'='confirmed' then raise exception 'Reservation became photo';end if;
 r:=cms_private.coordinate_user_profile(jsonb_build_object('action','finish','profileId',pid,'actorUserId',actor,'binding',b,'outcome','stored'));
 if r#>>'{profile,photoState}'<>'confirmed' then raise exception 'Reference not committed';end if;
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','registrationId',rid,'actorUserId',actor,'attemptId',aid,'previousAttemptId',null));
 insert into auth.users(id,email) values(who,'new@example.invalid');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','record','registrationId',rid,'actorUserId',actor,'attemptId',aid,'version',1,'observation',jsonb_build_object('kind','confirmed','authUserId',who)));
 e:=jsonb_build_object('kind','identity-provenance','evidenceId','66666666-6666-4666-8666-666666666666','registrationId',rid,'attemptId',aid,'version',1,'authUserId',who,'email','new@example.invalid','intendedRole','student','passwordStep','not-applicable');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','link','registrationId',rid,'actorUserId',actor,'evidence',e));
 if not exists(select 1 from cms_private.user_profiles where profile_id=pid and account_user_id=who and photo_operation_id=operation and first_name='João Pedro' and last_name='da Conceição') then raise exception 'Link duplicated/lost profile';end if;
 e:=e||jsonb_build_object('kind','initial-invitation-completed','evidenceId','77777777-7777-4777-8777-777777777777','passwordStep','completed');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','activate','registrationId',rid,'actorUserId',null,'evidence',e));
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','activate','registrationId',rid,'actorUserId',null,'evidence',e));
 perform set_config('request.jwt.claim.sub',actor::text,true);perform public.update_account(who,'student','disabled','Name');
 if (select count(*) from cms_private.user_profiles where registration_id=rid)<>1
  or not exists(select 1 from cms_private.user_profiles where profile_id=pid and account_user_id=who and first_name='João Pedro' and last_name='da Conceição' and photo_operation_id=operation)
  or exists(select 1 from public.cms_admins where user_id=who) then raise exception 'Activation/replay/revocation changed profile or role';end if;
 for principal in select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\' loop
  if has_function_privilege(principal.oid,'cms_private.coordinate_user_profile(jsonb)','EXECUTE')
   or has_function_privilege(principal.oid,'cms_private.reserve_user_registration(uuid,uuid,text,text,text,boolean,text,text)','EXECUTE')
   or has_table_privilege(principal.oid,'cms_private.user_profiles','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'Operational privileges';end if;
 end loop;
end;
$cases$;
rollback;
