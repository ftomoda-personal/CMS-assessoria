-- PREPARED / NOT_EXECUTED. Official disposable Auth schema, selected migrations
-- through 20261209030000, qualified common owner and existing UTF8/pt-BR ICU.
-- Synthetic data only; no Storage operation or live identity. psql ON_ERROR_STOP.
\set ON_ERROR_STOP on
begin isolation level read committed;
insert into auth.users(id,email) values
 ('11111111-1111-4111-8111-111111111111','admin@example.invalid'),
 ('22222222-2222-4222-8222-222222222222','student@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values
 ('11111111-1111-4111-8111-111111111111','administrator','active','Original Admin'),
 ('22222222-2222-4222-8222-222222222222','student','active','Original Histórico');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
insert into cms_private.user_profiles(account_user_id,first_name,last_name,legacy_display_name,names_complete,photo_state)
 select user_id,null,null,display_name,false,'none' from public.accounts where user_id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');
do $cases$
declare actor uuid:='11111111-1111-4111-8111-111111111111';who uuid:='22222222-2222-4222-8222-222222222222';
 target text:='account:22222222-2222-4222-8222-222222222222';r jsonb;d jsonb;w jsonb;b jsonb;original jsonb;
 v integer;pid uuid;op uuid;old_photo uuid;principal record;n integer;
begin
 d:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','read','targetId',target,'actorUserId',actor));
 if d->>'kind' is distinct from 'detail' or d#>>'{item,namesComplete}' is distinct from 'false' or d#>>'{item,presentation,displayName}' is distinct from 'Original Histórico' then raise exception 'Historical detail lost';end if;
 v:=(d->>'version')::integer;pid:=(d#>>'{item,profileId}')::uuid;
 if v is null or pid is null then raise exception 'Detail missing required version/profile';end if;
 select original_names into strict original from cms_private.user_profiles where profile_id=pid;
 w:=jsonb_build_object('action','save','targetId',target,'actorUserId',actor,'operationId',gen_random_uuid(),'expectedVersion',v,'patch',jsonb_build_object('firstName','Ana','lastName','','role','administrator','roleConfirmed',true));
 r:=cms_private.coordinate_admin_user_edit(w);
 if r->>'kind' is distinct from 'confirmed' or r->>'version' is null or not exists(select 1 from public.accounts a join public.cms_admins m using(user_id) where a.user_id=who and a.role='administrator' and a.status='active' and a.display_name='Ana') then raise exception 'Atomic role/name save missing';end if;
 if (select original_names from cms_private.user_profiles where profile_id=pid) is distinct from original or (select legacy_display_name from cms_private.user_profiles where profile_id=pid) is distinct from 'Original Histórico' then raise exception 'Provenance overwritten';end if;
 begin perform cms_private.coordinate_admin_user_edit(w||jsonb_build_object('operationId',gen_random_uuid()));raise exception 'Stale edit accepted';exception when serialization_failure then null;end;
 v:=(r->>'version')::integer;
 -- Role and names must rollback together on a protected self-role change.
 select version into strict v from cms_private.user_profiles where account_user_id=actor;
 begin
  perform cms_private.coordinate_admin_user_edit(jsonb_build_object('action','save','targetId','account:'||actor::text,'actorUserId',actor,'operationId',gen_random_uuid(),'expectedVersion',v,'patch',jsonb_build_object('firstName','Wrong','lastName','Overwrite','role','student','roleConfirmed',true)));
  raise exception 'Own role changed';
 exception when insufficient_privilege then null;end;
 if (select display_name from public.accounts where user_id=actor) is distinct from 'Original Admin' then raise exception 'Failed composition changed names';end if;
 -- Own name alone is allowed; no generic self-edit prohibition.
 r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','save','targetId','account:'||actor::text,'actorUserId',actor,'operationId',gen_random_uuid(),'expectedVersion',v,'patch',jsonb_build_object('firstName','Admin','lastName','')));
 if r->>'kind' is distinct from 'confirmed' or r->>'version' is null then raise exception 'Own name incorrectly blocked';end if;
 select version into strict v from cms_private.user_profiles where profile_id=pid;
 r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','save','targetId',target,'actorUserId',actor,'operationId',gen_random_uuid(),'expectedVersion',v,'patch',jsonb_build_object('lastName','')));
 if r->>'kind' is distinct from 'no-change' or (r->>'version')::integer is distinct from v then raise exception 'No-op mutated state';end if;
 begin perform cms_private.coordinate_admin_user_edit(jsonb_build_object('action','save','targetId',target,'actorUserId',actor,'operationId',gen_random_uuid(),'expectedVersion',v,'patch',jsonb_build_object('email','other@example.invalid')));raise exception 'Email write accepted';exception when invalid_parameter_value then null;end;
 -- Existing role command invalidates profile version, even if later reverted (ABA).
 perform cms_private.manage_account_contained(gen_random_uuid(),actor,who,'change-role','student');
 if not exists(select 1 from cms_private.user_profiles where profile_id=pid and version>v) then raise exception 'Role did not invalidate version';end if;
 begin perform cms_private.coordinate_admin_user_edit(jsonb_build_object('action','save','targetId',target,'actorUserId',actor,'operationId',gen_random_uuid(),'expectedVersion',v,'patch','{}'::jsonb));raise exception 'Role conflict ignored';exception when serialization_failure then null;end;
 -- Replace association, then failed replacement preserving that pointer, then detach.
 for n in 1..2 loop
  select version into strict v from cms_private.user_profiles where profile_id=pid;
  op:=gen_random_uuid();b:=jsonb_build_object('operationId',op,'profileId',pid,'expectedVersion',v,'objectKey','profiles/'||pid::text||'/'||op::text||'.png','mediaType','image/png','size',58,'sha256',repeat('a',64));
  r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','photo-reserve','targetId',target,'actorUserId',actor,'operationId',op,'expectedVersion',v,'binding',b));
  if n=2 and (old_photo is null or not exists(select 1 from cms_private.user_profiles where profile_id=pid and photo_operation_id=old_photo)) then raise exception 'Reserve replaced previous pointer';end if;
  r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','photo-finish','targetId',target,'actorUserId',actor,'operationId',op,'expectedVersion',(r->>'version')::integer,'binding',b,'outcome',case n when 1 then 'stored' else 'failed' end));
  if r->>'kind' is distinct from 'confirmed' or r->>'version' is null then raise exception 'Finish unconfirmed';end if;
  if n=1 then old_photo:=op;end if;
  if old_photo is null or not exists(select 1 from cms_private.user_profiles where profile_id=pid and photo_operation_id=old_photo) then raise exception 'Previous reference not retained';end if;
 end loop;
 select version into strict v from cms_private.user_profiles where profile_id=pid;
 r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','remove-photo','targetId',target,'actorUserId',actor,'operationId',gen_random_uuid(),'expectedVersion',v));
 if r->>'kind' is distinct from 'confirmed' or r->>'version' is null or not exists(select 1 from cms_private.user_profiles where profile_id=pid and photo_operation_id is null and photo_state='none') or not exists(select 1 from cms_private.profile_photo_attempts where operation_id=old_photo and state='confirmed') then raise exception 'Removal destroyed history or failed disassociation';end if;
 begin perform cms_private.coordinate_admin_user_edit(jsonb_build_object('action','remove-photo','targetId',target,'actorUserId',actor,'operationId',gen_random_uuid(),'expectedVersion',v));raise exception 'Stale removal accepted';exception when serialization_failure then null;end;
 if cms_private.read_admin_user_list(actor,'','all',1)->>'kind' is distinct from 'page' then raise exception 'Disassociation broke canonical list';end if;
 -- Private read and write are not publicly executable; no runtime provisioned.
 for principal in select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\' loop
  if has_function_privilege(principal.oid,'cms_private.coordinate_admin_user_edit(jsonb)','EXECUTE') or has_function_privilege(principal.oid,'cms_private.admin_user_edit_detail(uuid,text)','EXECUTE') then raise exception 'Operational grant introduced';end if;
 end loop;
 begin perform cms_private.coordinate_admin_user_edit(jsonb_build_object('action','read','targetId',target,'actorUserId',who));raise exception 'Student authorized';exception when insufficient_privilege then null;end;
 -- Disabled profile edit never reactivates; role change stays blocked.
 perform cms_private.manage_account_contained(gen_random_uuid(),actor,who,'disable',null);
 select version into strict v from cms_private.user_profiles where profile_id=pid;
 r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','save','targetId',target,'actorUserId',actor,'operationId',gen_random_uuid(),'expectedVersion',v,'patch',jsonb_build_object('lastName','Silva')));
 if (select status from public.accounts where user_id=who) is distinct from 'disabled' then raise exception 'Implicit reactivation';end if;
 begin perform cms_private.coordinate_admin_user_edit(jsonb_build_object('action','save','targetId',target,'actorUserId',actor,'operationId',gen_random_uuid(),'expectedVersion',(r->>'version')::integer,'patch',jsonb_build_object('role','administrator','roleConfirmed',true)));raise exception 'Disabled role changed';exception when sqlstate '22024' then null;end;
 delete from public.cms_admins where user_id=actor;
 begin perform cms_private.coordinate_admin_user_edit(jsonb_build_object('action','read','targetId',target,'actorUserId',actor));raise exception 'Revoked admin still read';exception when insufficient_privilege then null;end;
end;$cases$;

-- RN-10/RN-11 additional qualification, PREPARED / NOT_EXECUTED.
-- Restore the fixture actor revoked by the preceding negative test.
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
do $rn10_rn11$
declare actor uuid:='11111111-1111-4111-8111-111111111111';rid uuid:='44444444-4444-4444-8444-444444444444';
 who uuid:='33333333-3333-4333-8333-333333333333';aid uuid:='66666666-6666-4666-8666-666666666666';
 root uuid;pid uuid;v integer;target text;w jsonb;r jsonb;b jsonb;cont jsonb;proof jsonb;reg_before jsonb;invite_before jsonb;role_before text;
begin
 perform cms_private.reserve_user_registration(rid,actor,'pending-rn10@example.invalid','Original Pending','student',false,'Original','Pending');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','registrationId',rid,'actorUserId',actor,'attemptId',aid,'previousAttemptId',null));
 insert into auth.users(id,email) values(who,'pending-rn10@example.invalid');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','record','registrationId',rid,'actorUserId',actor,'attemptId',aid,'version',1,'observation',jsonb_build_object('kind','confirmed','authUserId',who)));
 select to_jsonb(i) into strict reg_before from cms_private.user_registration_intents i where registration_id=rid;
 select to_jsonb(a) into strict invite_before from cms_private.admin_invitation_attempts a where attempt_id=aid;
 select profile_id,version into strict pid,v from cms_private.user_profiles where registration_id=rid;
 target:='intent:'||rid::text;root:=gen_random_uuid();
 w:=jsonb_build_object('action','save','actorUserId',actor,'targetId',target,'operationId',root,'expectedProfileId',pid,'expectedVersion',v,
 'patch',jsonb_build_object('firstName','Edited','lastName','Before Link'),
 'requestedPhoto',jsonb_build_object('kind','replace','mediaType','image/png','size',58,'sha256',repeat('a',64)));
 r:=cms_private.coordinate_admin_user_edit(w);
 if r->>'kind' is distinct from 'confirmed' or r->>'version' is null then raise exception 'RN-10 intention edit failed';end if;
 v:=(r->>'version')::integer;cont:=jsonb_build_object('saveOperationId',root,'profileId',pid,'version',v);
 b:=jsonb_build_object('operationId',root,'profileId',pid,'expectedVersion',v,'objectKey','profiles/'||pid::text||'/'||root::text||'.png','mediaType','image/png','size',58,'sha256',repeat('a',64));
 -- Wrong descriptor cannot continue a valid save; the original request remains.
 begin perform cms_private.coordinate_admin_user_edit(jsonb_build_object('action','photo-reserve','actorUserId',actor,'targetId',target,'operationId',root,'expectedProfileId',pid,'expectedVersion',v,'continuation',cont,'binding',b||jsonb_build_object('sha256',repeat('b',64))));raise exception 'RN-11 descriptor substitution accepted';exception when serialization_failure then null;end;
 r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','photo-reserve','actorUserId',actor,'targetId',target,'operationId',root,'expectedProfileId',pid,'expectedVersion',v,'continuation',cont,'binding',b));
 r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','photo-finish','actorUserId',actor,'targetId',target,'operationId',root,'expectedProfileId',pid,'expectedVersion',(r->>'version')::integer,'continuation',cont,'binding',b,'outcome','stored'));
 if r->>'kind' is distinct from 'confirmed' or r->>'version' is null or (select photo_operation_id from cms_private.user_profiles where profile_id=pid) is distinct from root then raise exception 'RN-10 intention photo unconfirmed';end if;
 if (select to_jsonb(i) from cms_private.user_registration_intents i where registration_id=rid) is distinct from reg_before
 or (select to_jsonb(a) from cms_private.admin_invitation_attempts a where attempt_id=aid) is distinct from invite_before
 or exists(select 1 from public.accounts where user_id=who) then raise exception 'RN-10 modified lifecycle/security origins';end if;
 select version into strict v from cms_private.user_profiles where profile_id=pid;
 begin perform cms_private.coordinate_admin_user_edit(jsonb_build_object('action','save','actorUserId',actor,'targetId',target,'operationId',gen_random_uuid(),'expectedProfileId',pid,'expectedVersion',v,'patch',jsonb_build_object('role','administrator','roleConfirmed',true)));raise exception 'RN-10 intended role changed';exception when sqlstate '22024' then null;end;
 proof:=jsonb_build_object('kind','identity-provenance','evidenceId',gen_random_uuid(),'registrationId',rid,'attemptId',aid,'version',1,'authUserId',who,'email','pending-rn10@example.invalid','intendedRole','student','passwordStep','not-applicable');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','link','registrationId',rid,'actorUserId',actor,'evidence',proof));
 if (select display_name from public.accounts where user_id=who) is distinct from 'Edited Before Link' then raise exception 'Link restored stale name';end if;
 if not exists(select 1 from cms_private.user_profiles where profile_id=pid and account_user_id=who and photo_operation_id=root) then raise exception 'Link replaced profile/photo';end if;
 -- The stale discriminated intention cannot be repurposed as a linked account.
 begin perform cms_private.coordinate_admin_user_edit(jsonb_build_object('action','save','actorUserId',actor,'targetId',target,'operationId',gen_random_uuid(),'expectedProfileId',pid,'expectedVersion',v,'patch',jsonb_build_object('lastName','Stale')));raise exception 'Concurrent linking silently retargeted';exception when serialization_failure then null;end;
 target:='account:'||who::text;select version into strict v from cms_private.user_profiles where profile_id=pid;root:=gen_random_uuid();
 r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','save','actorUserId',actor,'targetId',target,'operationId',root,'expectedProfileId',pid,'expectedVersion',v,'patch',jsonb_build_object('lastName','While Pending'),'requestedPhoto',jsonb_build_object('kind','remove')));
 cont:=jsonb_build_object('saveOperationId',root,'profileId',pid,'version',(r->>'version')::integer);
 r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action','remove-photo','actorUserId',actor,'targetId',target,'operationId',root,'expectedProfileId',pid,'expectedVersion',(r->>'version')::integer,'continuation',cont));
 if r->>'kind' is distinct from 'confirmed' or r->>'version' is null or (select status from public.accounts where user_id=who) is distinct from 'pending_invitation'
 or exists(select 1 from public.cms_admins where user_id=who) or (select email from auth.users where id=who) is distinct from 'pending-rn10@example.invalid' then raise exception 'Pending profile edit activated/reassociated';end if;
 if (select to_jsonb(i) from cms_private.user_registration_intents i where registration_id=rid) is distinct from reg_before or (select to_jsonb(a) from cms_private.admin_invitation_attempts a where attempt_id=aid) is distinct from invite_before then raise exception 'Pending edit changed invitation';end if;
 -- Existing security proof still validates: names do not weaken or rewrite it.
 proof:=proof||jsonb_build_object('kind','initial-invitation-completed','evidenceId',gen_random_uuid(),'passwordStep','completed');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','activate','registrationId',rid,'actorUserId',null,'evidence',proof));
 if (select status from public.accounts where user_id=who) is distinct from 'active' or (select display_name from public.accounts where user_id=who) is distinct from 'Edited While Pending' then raise exception 'Activation/name projection incompatible';end if;
 if (select count(*) from cms_private.user_edit_receipts where operation_id=root and command in ('save','remove-photo')) is distinct from 2::bigint then raise exception 'Durable continuation receipts missing';end if;
end;$rn10_rn11$;
rollback;
