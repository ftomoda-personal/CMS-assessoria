-- PREPARED / NOT_EXECUTED. Qualified owner, official Auth; foundation + I-01 +
-- 20261208010000_admin_user_registration. No real Auth session/invitation.
\set ON_ERROR_STOP on
begin isolation level read committed;
insert into auth.users(id,email) values
 ('11111111-1111-4111-8111-111111111111','admin-a@example.invalid'),
 ('22222222-2222-4222-8222-222222222222','active@example.invalid'),
 ('33333333-3333-4333-8333-333333333333','pending@example.invalid'),
 ('44444444-4444-4444-8444-444444444444','disabled@example.invalid'),
 ('55555555-5555-4555-8555-555555555555','auth-only@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values
 ('11111111-1111-4111-8111-111111111111','administrator','active','Admin'),
 ('22222222-2222-4222-8222-222222222222','student','active','Active'),
 ('33333333-3333-4333-8333-333333333333','student','pending_invitation','Pending'),
 ('44444444-4444-4444-8444-444444444444','student','disabled','Disabled');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
do $cases$
declare a uuid:='11111111-1111-4111-8111-111111111111';op uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';r jsonb; mail text; who uuid; principal record;
begin
 foreach mail in array array['active@example.invalid','pending@example.invalid','disabled@example.invalid'] loop
  r:=cms_private.reserve_user_registration(op,a,mail,'Name','student',false);
  if r->>'decision'<>'duplicate-email' then raise exception 'CMS duplicate not blocked';end if;
 end loop;
 r:=cms_private.reserve_user_registration(op,a,'auth-only@example.invalid','Name','student',false);
 if r->>'decision'<>'auth-reconciliation-required' then raise exception 'Auth identity associated automatically';end if;
 foreach who in array array['22222222-2222-4222-8222-222222222222'::uuid,'33333333-3333-4333-8333-333333333333'::uuid,
 '44444444-4444-4444-8444-444444444444'::uuid,'66666666-6666-4666-8666-666666666666'::uuid] loop
  begin perform cms_private.reserve_user_registration(op,who,'new@example.invalid','Name','student',false);raise exception 'Invalid actor accepted';
  exception when insufficient_privilege then null;end;
 end loop;
 begin
  perform cms_private.reserve_user_registration(op,a,'rollback@example.invalid','Name','student',false);
  raise exception using errcode='ZX001',message='Injected caller rollback';
 exception when sqlstate 'ZX001' then null;end;
 if exists(select 1 from cms_private.user_registration_intents where registration_id=op) then raise exception 'Intent escaped rollback';end if;
 r:=cms_private.reserve_user_registration(op,a,'A.B+Alias@Example.invalid','Name','administrator',true);
 if r->>'decision'<>'accepted' or r->>'status'<>'pending_invitation' then raise exception 'Pending registration missing';end if;
 r:=cms_private.reserve_user_registration('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',a,'a.b+alias@example.invalid','Other','student',false);
 if r->>'decision'<>'duplicate-email' then raise exception 'Case conflict not blocked';end if;
 if (select count(*) from cms_private.user_registration_intents)<>1 then raise exception 'Wrong duplicate persistence';end if;
 if exists(select 1 from public.accounts where user_id=op) or exists(select 1 from public.cms_admins where user_id=op)
  or exists(select 1 from auth.users where id=op) then raise exception 'Registration ID became identity';end if;
 if (select count(*) from public.accounts x join public.cms_admins m using(user_id) where x.role='administrator' and x.status='active')<>1 then raise exception 'Pending admin gained membership';end if;
 begin update cms_private.user_registration_intents set state='pending_invitation';raise exception 'Intent mutable without reviewed transition';
 exception when insufficient_privilege then null;end;
 for principal in select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\' loop
  if has_function_privilege(principal.oid,'cms_private.reserve_user_registration(uuid,uuid,text,text,text,boolean)','EXECUTE')
   or has_table_privilege(principal.oid,'cms_private.user_registration_intents','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') then raise exception 'New operational grant';end if;
 end loop;
end;
$cases$;
rollback;
