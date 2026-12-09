-- PREPARED / NOT_EXECUTED. Qualified owner, official disposable Auth schema.
-- foundation/I-01, registration, invitation and activation migrations required.
\set ON_ERROR_STOP on
begin isolation level read committed;
insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','admin@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
-- Inject failure AFTER account/membership mutation; transaction must roll it all back.
create function pg_temp.reject_activation_receipt() returns trigger language plpgsql as $$begin raise exception using errcode='ZX001';end;$$;
create trigger synthetic_receipt_failure before insert on cms_private.account_activation_receipts for each row execute function pg_temp.reject_activation_receipt();
do $cases$
declare actor uuid:='11111111-1111-4111-8111-111111111111';rid uuid:='22222222-2222-4222-8222-222222222222';who uuid:='33333333-3333-4333-8333-333333333333';
 aid uuid:='44444444-4444-4444-8444-444444444444';proof uuid:='55555555-5555-4555-8555-555555555555';done uuid:='66666666-6666-4666-8666-666666666666';p jsonb;e jsonb;r jsonb;
begin
 perform cms_private.reserve_user_registration(rid,actor,'new@example.invalid','Name','administrator',true);
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','actorUserId',actor,'registrationId',rid,'attemptId',aid,'previousAttemptId',null));
 -- Synthetic fixture only, NOT provenance from an actual Auth operation.
 insert into auth.users(id,email) values(who,'new@example.invalid');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','record','actorUserId',actor,'registrationId',rid,'attemptId',aid,'version',1,'observation',jsonb_build_object('kind','confirmed','authUserId',who)));
 e:=jsonb_build_object('kind','identity-provenance','evidenceId',proof,'registrationId',rid,'attemptId',aid,'version',1,'authUserId',who,'email','new@example.invalid','intendedRole','administrator','passwordStep','not-applicable');
 p:=jsonb_build_object('action','link','registrationId',rid,'actorUserId',actor,'evidence',e);
 begin perform cms_private.coordinate_account_activation(p||jsonb_build_object('actorUserId',who));raise exception 'Ineligible linker accepted';exception when insufficient_privilege then null;end;
 begin perform cms_private.coordinate_account_activation(p||jsonb_build_object('evidence',e||jsonb_build_object('version',0)));raise exception 'Old link evidence accepted';exception when check_violation then null;end;
 r:=cms_private.coordinate_account_activation(p);
 if r->>'status'<>'pending_invitation' or (r->>'membership')::boolean then raise exception 'Premature eligibility';end if;
 if (select count(*) from public.accounts a join public.cms_admins m using(user_id) where a.role='administrator' and a.status='active')<>1 then raise exception 'Pending admin counted';end if;
 perform cms_private.coordinate_account_activation(p);
 if (select count(*) from cms_private.account_registration_links)<>1 then raise exception 'Duplicate link';end if;
 e:=e||jsonb_build_object('kind','initial-invitation-completed','evidenceId',done,'passwordStep','completed');
 p:=jsonb_build_object('action','activate','registrationId',rid,'actorUserId',null,'evidence',e);
 begin perform cms_private.coordinate_account_activation(p||jsonb_build_object('evidence',e||jsonb_build_object('kind','password-reset-completed')));raise exception 'Reset activated';exception when check_violation then null;end;
 begin perform cms_private.coordinate_account_activation(p);raise exception 'Failure injection did not run';exception when sqlstate 'ZX001' then null;end;
 if (select status from public.accounts where user_id=who)<>'pending_invitation' or exists(select 1 from public.cms_admins where user_id=who)
  or exists(select 1 from cms_private.account_activation_receipts) then raise exception 'Activation escaped rollback';end if;
end;
$cases$;
drop trigger synthetic_receipt_failure on cms_private.account_activation_receipts;
do $activate$
declare e jsonb;p jsonb;r jsonb;who uuid:='33333333-3333-4333-8333-333333333333';principal record;
begin
 e:='{"kind":"initial-invitation-completed","evidenceId":"66666666-6666-4666-8666-666666666666","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"completed"}'::jsonb;
 p:=jsonb_build_object('action','activate','registrationId',e->>'registrationId','actorUserId',null,'evidence',e);
 r:=cms_private.coordinate_account_activation(p);
 if r->>'status'<>'active' or not (r->>'membership')::boolean then raise exception 'Atomic admin eligibility missing';end if;
 perform cms_private.coordinate_account_activation(p);
 if (select count(*) from cms_private.account_activation_receipts)<>1 or (select count(*) from public.cms_admins where user_id=who)<>1 then raise exception 'Evidence replay granted twice';end if;
 begin perform cms_private.coordinate_account_activation(p||jsonb_build_object('evidence',e||jsonb_build_object('evidenceId','77777777-7777-4777-8777-777777777777')));raise exception 'New evidence reactivated account';exception when check_violation then null;end;
 -- Preserve status guard even for replay of a previously consumed valid completion.
 perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
 perform public.update_account(who,'administrator','disabled','Name');
 begin perform cms_private.coordinate_account_activation(p);raise exception 'Revoked account reactivated';exception when check_violation then null;end;
 if (select status from public.accounts where user_id=who)<>'disabled' or exists(select 1 from public.cms_admins where user_id=who) then raise exception 'Revocation overwritten';end if;
 -- Existing Auth -> accounts cascade still works; link becomes a historical tombstone.
 delete from auth.users where id=who;
 if exists(select 1 from public.accounts where user_id=who) or not exists(select 1 from cms_private.account_registration_links where auth_user_id=who and account_user_id is null)
  or (select count(*) from cms_private.account_activation_receipts)<>1 then raise exception 'Deletion lost history or blocked existing cascade';end if;
 for principal in select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\' loop
  if has_function_privilege(principal.oid,'cms_private.coordinate_account_activation(jsonb)','EXECUTE')
   or has_table_privilege(principal.oid,'cms_private.account_registration_links','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
   or has_table_privilege(principal.oid,'cms_private.account_activation_receipts','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'Operational ACL introduced';end if;
 end loop;
end;
$activate$;
rollback;
