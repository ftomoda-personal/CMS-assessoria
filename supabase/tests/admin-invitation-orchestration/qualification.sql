-- PREPARED / NOT_EXECUTED. Official disposable Auth schema and qualified owner.
-- Apply foundation/I-01, registration migration and invitation migration only
-- after separate authorization. All identities below are synthetic fixtures.
\set ON_ERROR_STOP on
begin isolation level read committed;
insert into auth.users(id,email) values ('11111111-1111-4111-8111-111111111111','admin@example.invalid'),('44444444-4444-4444-8444-444444444444','student@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values
 ('11111111-1111-4111-8111-111111111111','administrator','active','Admin'),('44444444-4444-4444-8444-444444444444','student','active','Student');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
select cms_private.reserve_user_registration('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','new@example.invalid','Name','administrator',false);
do $cases$
declare actor uuid:='11111111-1111-4111-8111-111111111111';reg uuid:='22222222-2222-4222-8222-222222222222';attempt uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 second_id uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';who uuid:='33333333-3333-4333-8333-333333333333';p jsonb;r jsonb;principal record;
begin
 p:=jsonb_build_object('action','reserve','actorUserId',actor,'registrationId',reg,'attemptId',attempt,'previousAttemptId',null);
 begin perform cms_private.coordinate_admin_invitation(p||jsonb_build_object('actorUserId','44444444-4444-4444-8444-444444444444'));raise exception 'Student authorized';exception when insufficient_privilege then null;end;
 begin perform cms_private.coordinate_admin_invitation(p||jsonb_build_object('registrationId','55555555-5555-4555-8555-555555555555'));raise exception 'Missing intent accepted';exception when no_data_found then null;end;
 begin perform cms_private.coordinate_admin_invitation(p);raise exception using errcode='ZX001';exception when sqlstate 'ZX001' then null;end;
 if exists(select 1 from cms_private.admin_invitation_attempts) then raise exception 'Attempt escaped caller rollback';end if;
 r:=cms_private.coordinate_admin_invitation(p);
 if r#>>'{current,state}'<>'processing' or (r#>>'{current,version}')::integer<>1 then raise exception 'No reserved dispatch marker';end if;
 begin perform cms_private.coordinate_admin_invitation(p||jsonb_build_object('attemptId',second_id));raise exception 'Second dispatch allowed';exception when check_violation then null;end;
 -- Simulated external effect only: fixture is not evidence of a real invitation.
 insert into auth.users(id,email) values(who,'new@example.invalid');
 p:=jsonb_build_object('action','record','actorUserId',actor,'registrationId',reg,'attemptId',attempt,'version',1,'observation',jsonb_build_object('kind','confirmed','authUserId',who));
 r:=cms_private.coordinate_admin_invitation(p);
 if r#>>'{current,state}'<>'confirmed' then raise exception 'Qualified observation not persisted';end if;
 if exists(select 1 from public.accounts where user_id=who) or exists(select 1 from public.cms_admins where user_id=who) then raise exception 'Premature account or membership';end if;
 if (select count(*) from public.accounts a join public.cms_admins m using(user_id) where a.role='administrator' and a.status='active')<>1 then raise exception 'Intended admin counted';end if;
 begin perform cms_private.coordinate_admin_invitation(p);raise exception 'Repeated completion accepted';exception when insufficient_privilege then null;end;
 p:=p||jsonb_build_object('action','expire','observation',jsonb_build_object('kind','expired','authUserId',who));
 r:=cms_private.coordinate_admin_invitation(p);
 if r#>>'{current,state}'<>'expired' then raise exception 'Expiry observation not persisted';end if;
 r:=cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','actorUserId',actor,'registrationId',reg,'attemptId',second_id,'previousAttemptId',attempt));
 if (r#>>'{current,version}')::integer<>2 or (r#>>'{current,authUserId}')::uuid<>who then raise exception 'Resend lost identity/version';end if;
 begin perform cms_private.coordinate_admin_invitation(p);raise exception 'Old evidence accepted';exception when check_violation then null;end;
 p:=jsonb_build_object('action','record','actorUserId',actor,'registrationId',reg,'attemptId',second_id,'version',2,'observation',jsonb_build_object('kind','uncertain','authUserId',who));
 perform cms_private.coordinate_admin_invitation(p);
 begin perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','actorUserId',actor,'registrationId',reg,'attemptId','cccccccc-cccc-4ccc-8ccc-cccccccccccc','previousAttemptId',second_id));raise exception 'Uncertain resend allowed';exception when check_violation then null;end;
 -- Existing disabled account blocks subsequent identity reconciliation, never reactivates.
 insert into public.accounts(user_id,role,status,display_name) values(who,'student','disabled','Disabled');
 begin perform cms_private.coordinate_admin_invitation(p||jsonb_build_object('action','resolve','observation',jsonb_build_object('kind','confirmed','authUserId',who)));raise exception 'Disabled identity accepted';exception when check_violation then null;end;
 if (select status from public.accounts where user_id=who)<>'disabled' then raise exception 'Disabled account changed';end if;
 begin delete from cms_private.admin_invitation_attempts;raise exception 'History deleted';exception when insufficient_privilege then null;end;
 begin truncate cms_private.admin_invitation_attempts;raise exception 'History truncated';exception when insufficient_privilege then null;end;
 for principal in select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\' loop
  if has_function_privilege(principal.oid,'cms_private.coordinate_admin_invitation(jsonb)','EXECUTE')
   or has_table_privilege(principal.oid,'cms_private.admin_invitation_attempts','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then raise exception 'Operational exposure';end if;
 end loop;
end;
$cases$;
rollback;
