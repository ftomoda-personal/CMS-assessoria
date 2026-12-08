-- PREPARED / NOT_EXECUTED. Official Auth roles/schema + foundation + I-01 +
-- 20261208000000_admin_account_protection required; setup owner only.
-- Optional admission/core/journal chain must precede I-01 if separately approved.
-- This checks SQL semantics/ACLs, NOT Auth, operational runtime or live transport.
\set ON_ERROR_STOP on
begin isolation level read committed;
insert into auth.users(id) values
 ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222'),
 ('33333333-3333-4333-8333-333333333333'),('44444444-4444-4444-8444-444444444444'),
 ('55555555-5555-4555-8555-555555555555');
insert into public.accounts(user_id,role,status,display_name) values
 ('11111111-1111-4111-8111-111111111111','administrator','active','A'),
 ('22222222-2222-4222-8222-222222222222','administrator','active','B'),
 ('33333333-3333-4333-8333-333333333333','student','active','S'),
 ('44444444-4444-4444-8444-444444444444','administrator','pending_invitation','P'),
 ('55555555-5555-4555-8555-555555555555','administrator','disabled','D');
insert into public.cms_admins(user_id) values
 ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222'),
 ('44444444-4444-4444-8444-444444444444'),('55555555-5555-4555-8555-555555555555');
do $cases$
declare a uuid := '11111111-1111-4111-8111-111111111111'; b uuid := '22222222-2222-4222-8222-222222222222';
 s uuid := '33333333-3333-4333-8333-333333333333'; actor uuid; target uuid;
 op uuid := '99999999-9999-4999-8999-999999999999'; result jsonb; generation_before bigint;
begin
 -- Two eligible admins, NOT four; pending/disabled memberships confer nothing.
 if (select count(*) from public.accounts x join public.cms_admins m using(user_id)
   where x.role='administrator' and x.status='active')<>2 then raise exception 'Bad fixture eligibility'; end if;
 foreach actor in array array[s,'44444444-4444-4444-8444-444444444444'::uuid,
   '55555555-5555-4555-8555-555555555555'::uuid,'66666666-6666-4666-8666-666666666666'::uuid] loop
  begin
   perform cms_private.manage_account_contained(op,actor,b,'disable',null);
   raise exception 'Ineligible actor accepted';
  exception when insufficient_privilege then null; end;
 end loop;
 begin perform cms_private.manage_account_contained(op,a,a,'change-role','student');raise exception 'Own role accepted';
 exception when insufficient_privilege then null;end;
 begin perform cms_private.manage_account_contained(op,a,a,'disable',null);raise exception 'Own disable accepted';
 exception when insufficient_privilege then null;end;
 foreach target in array array['44444444-4444-4444-8444-444444444444'::uuid,'55555555-5555-4555-8555-555555555555'::uuid] loop
  begin perform cms_private.manage_account_contained(op,a,target,'change-role','student');raise exception 'Invalid target activated';
  exception when check_violation then null;end;
  begin perform cms_private.manage_account_contained(op,a,target,'disable',null);raise exception 'Invalid target disabled';
  exception when check_violation then null;end;
 end loop;
 begin perform cms_private.manage_account_contained(op,a,b,'change-role','owner');raise exception 'Unknown role accepted';
 exception when invalid_parameter_value then null;end;
 -- Force failure AFTER account/membership/journal mutation in a subtransaction.
 begin
  perform cms_private.manage_account_contained(op,a,b,'disable',null);
  raise exception using errcode='ZX001',message='Injected caller rollback';
 exception when sqlstate 'ZX001' then null;end;
 if (select status from public.accounts where user_id=b)<>'active'
   or not exists(select 1 from public.cms_admins where user_id=b)
   or exists(select 1 from cms_private.account_management_receipts where operation_id=op) then
  raise exception 'Nonatomic rollback';end if;
 result := cms_private.manage_account_contained(op,a,s,'change-role','administrator');
 if result->>'role'<>'administrator' or not exists(select 1 from public.cms_admins where user_id=s) then raise exception 'Promotion missing';end if;
 perform cms_private.manage_account_contained('88888888-8888-4888-8888-888888888888',a,s,'disable',null);
 if (select role from public.accounts where user_id=s)<>'administrator' or (select status from public.accounts where user_id=s)<>'disabled'
   or exists(select 1 from public.cms_admins where user_id=s) then raise exception 'Disable inconsistent';end if;
 -- A remains the last eligible admin after demotion of B. Existing hooks execute.
 if to_regclass('cms_private.cms_membership_generations') is not null then
  execute 'select generation from cms_private.cms_membership_generations where user_id=$1' into generation_before using b;
 end if;
 perform cms_private.manage_account_contained('77777777-7777-4777-8777-777777777777',a,b,'change-role','student');
 if generation_before is not null then
  execute 'select generation from cms_private.cms_membership_generations where user_id=$1' into generation_before using b;
  if generation_before<2 then raise exception 'Membership generation hook not preserved';end if;
 end if;
 begin perform cms_private.manage_account_contained('66666666-6666-4666-8666-666666666666',b,a,'disable',null);raise exception 'Revoked actor accepted';
 exception when insufficient_privilege then null;end;
 begin perform cms_private.manage_account_contained('66666666-6666-4666-8666-666666666666',a,a,'disable',null);raise exception 'Last admin removed';
 exception when insufficient_privilege then null;end;
 if (select count(*) from public.accounts x join public.cms_admins m using(user_id)
   where x.role='administrator' and x.status='active')<>1 then raise exception 'Last-admin invariant failed';end if;
 if (select display_name from public.accounts where user_id=a)<>'A' then raise exception 'Unrelated profile changed';end if;
end;
$cases$;
do $acl$
declare r record;
begin
 for r in select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\' loop
  if has_function_privilege(r.oid,'cms_private.manage_account_contained(uuid,uuid,uuid,text,text)','EXECUTE')
   or has_table_privilege(r.oid,'cms_private.account_management_receipts','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN') then
   raise exception 'Operational capability leaked';end if;
 end loop;
 begin update cms_private.account_management_receipts set changed=changed;raise exception 'Mutable history';
 exception when insufficient_privilege then null;end;
end;
$acl$;
rollback;
