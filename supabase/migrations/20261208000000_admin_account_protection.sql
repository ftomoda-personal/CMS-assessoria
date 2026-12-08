-- CONTAINED SOURCE ONLY. No deployment selection, runtime/API grant or binding.
-- Requires foundation + I-01. Optional existing admission/revocation hooks are
-- preserved through ordinary membership DML, never disabled or reimplemented.
begin;
do $preflight$
declare owner_id oid; r record;
begin
  select nspowner into strict owner_id from pg_catalog.pg_namespace where nspname='cms_private';
  if owner_id <> current_user::regrole then raise exception 'Qualified existing owner required'; end if;
  for r in select c.* from pg_catalog.pg_class c where c.oid in
    ('public.accounts'::regclass,'public.cms_admins'::regclass) loop
    if r.relowner <> owner_id or not r.relrowsecurity or r.relforcerowsecurity then
      raise exception 'Qualified common account/membership ownership and RLS required';
    end if;
  end loop;
  if (select count(*) from pg_catalog.pg_roles where rolname in ('anon','authenticated','service_role'))<>3 then
    raise exception 'Required API roles missing';
  end if;
  for r in with recursive reachable(oid) as (
    select oid from pg_catalog.pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\'
    union select m.roleid from pg_catalog.pg_auth_members m join reachable x on m.member=x.oid
  ) select p.* from pg_catalog.pg_roles p join reachable x on x.oid=p.oid loop
    if r.oid=owner_id or r.rolsuper or r.rolcreaterole
      or pg_catalog.has_schema_privilege(r.oid,'cms_private','CREATE') then
      raise exception 'Untrusted ownership or administration reachability';
    end if;
  end loop;
  if exists(select 1 from pg_catalog.pg_policy where polrelid='public.accounts'::regclass) then
    raise exception 'I-01 account containment required';
  end if;
end;
$preflight$;

create table cms_private.account_management_receipts (
  operation_id uuid primary key,
  actor_user_id uuid not null,
  target_user_id uuid not null,
  command text not null check (command in ('change-role','disable')),
  requested_role text,
  before_role text not null check (before_role in ('student','administrator')),
  after_role text not null check (after_role in ('student','administrator')),
  before_status text not null check (before_status='active'),
  after_status text not null check (after_status in ('active','disabled')),
  changed boolean not null,
  recorded_at timestamptz not null default transaction_timestamp(),
  check (actor_user_id <> target_user_id),
  check (changed = ((before_role,before_status) is distinct from (after_role,after_status))),
  check ((command='change-role' and requested_role is not null and requested_role in ('student','administrator')
    and after_role=requested_role and after_status=before_status)
    or (command='disable' and requested_role is null and after_role=before_role and after_status='disabled'))
);
alter table cms_private.account_management_receipts enable row level security;
revoke all on cms_private.account_management_receipts from public,anon,authenticated,service_role;

create function cms_private.preserve_account_management_receipt() returns trigger
language plpgsql security invoker set search_path='' as $$
begin raise exception 'Immutable account management receipt' using errcode='42501'; end;
$$;
create trigger account_management_receipts_immutable before update or delete or truncate
on cms_private.account_management_receipts for each statement
execute function cms_private.preserve_account_management_receipt();

-- The existing trusted owner is necessary to read I-01 accounts and update
-- memberships without granting either table to an operational runtime. No runtime
-- is provisioned here. UUID actor is supplied only by verified server Auth.
create function cms_private.manage_account_contained(
  p_operation uuid,p_actor uuid,p_target uuid,p_command text,p_role text default null
) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor public.accounts%rowtype; target public.accounts%rowtype;
  updated public.accounts%rowtype; admin_count bigint; changed boolean;
begin
  if p_operation is null or p_actor is null or p_target is null
    or p_operation='00000000-0000-0000-0000-000000000000'::uuid
    or p_actor='00000000-0000-0000-0000-000000000000'::uuid
    or p_target='00000000-0000-0000-0000-000000000000'::uuid
    or p_command is null or p_command not in ('change-role','disable')
    or (p_command='change-role' and (p_role is null or p_role not in ('student','administrator')))
    or (p_command='disable' and p_role is not null) then
    raise exception 'Invalid management intent' using errcode='22023';
  end if;
  if current_setting('transaction_isolation') <> 'read committed'
    or current_setting('transaction_read_only') <> 'off' then
    raise exception 'Owned READ COMMITTED write transaction required' using errcode='25000';
  end if;
  -- Same leading relation as I-01. Coarse, bounded MVP coordination: all DML on
  -- accounts/memberships conflicts. NOWAIT avoids lock-upgrade cycles with older
  -- uncoordinated writers; caller must rollback, surface conflict, never retry.
  lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
  -- Membership before account and existing generation/admission hooks; ascending
  -- UUID order within each relation. Existing row-only revocations may conflict.
  perform 1 from public.cms_admins where user_id in (p_actor,p_target)
    order by user_id for update nowait;
  perform 1 from public.accounts where user_id in (p_actor,p_target)
    order by user_id for update nowait;
  select * into actor from public.accounts where user_id=p_actor;
  if not found or actor.role <> 'administrator' or actor.status <> 'active'
    or not exists(select 1 from public.cms_admins where user_id=p_actor) then
    raise exception 'Current administrator required' using errcode='42501';
  end if;
  if p_actor=p_target then raise exception 'Own account protected' using errcode='42501'; end if;
  select * into target from public.accounts where user_id=p_target;
  if not found then raise exception 'Unknown target' using errcode='P0002'; end if;
  if target.status <> 'active' or target.role not in ('student','administrator') then
    raise exception 'Only active target transitions defined' using errcode='23514';
  end if;
  if (target.role='administrator') is distinct from
    exists(select 1 from public.cms_admins where user_id=p_target) then
    raise exception 'Inconsistent target membership' using errcode='23514';
  end if;
  -- Check AFTER coordination, counting only eligible account + membership pairs.
  select count(*) into admin_count from public.accounts a join public.cms_admins m using(user_id)
    where a.role='administrator' and a.status='active';
  if target.role='administrator' and (p_command='disable' or p_role='student') and admin_count <= 1 then
    raise exception 'Last active administrator protected' using errcode='23514';
  end if;
  if exists(select 1 from cms_private.account_management_receipts where operation_id=p_operation) then
    raise exception 'Operation already recorded; reconcile, do not replay' using errcode='23505';
  end if;
  updated := target;
  if p_command='change-role' then updated.role := p_role;
  else updated.status := 'disabled'; end if;
  changed := (updated.role,updated.status) is distinct from (target.role,target.status);
  if changed then
    update public.accounts set role=updated.role,status=updated.status,updated_at=transaction_timestamp()
      where user_id=p_target returning * into updated;
    if updated.role='administrator' and updated.status='active' then
      insert into public.cms_admins(user_id) values(p_target) on conflict do nothing;
    else
      -- Preserve existing generation/tombstone/admission cascade hooks if present.
      delete from public.cms_admins where user_id=p_target;
    end if;
  end if;
  if not exists(select 1 from public.accounts a join public.cms_admins m using(user_id)
    where a.role='administrator' and a.status='active') then
    raise exception 'No eligible administrator may remain absent' using errcode='23514';
  end if;
  insert into cms_private.account_management_receipts(operation_id,actor_user_id,target_user_id,
    command,requested_role,before_role,after_role,before_status,after_status,changed)
    values(p_operation,p_actor,p_target,p_command,p_role,target.role,updated.role,target.status,updated.status,changed);
  return jsonb_build_object('operation_id',p_operation,'actor_user_id',p_actor,'target_user_id',p_target,
    'command',p_command,'requested_role',p_role,'role',updated.role,'status',updated.status,'changed',changed);
end;
$$;
revoke all on function cms_private.manage_account_contained(uuid,uuid,uuid,text,text),
  cms_private.preserve_account_management_receipt() from public,anon,authenticated,service_role;
-- Revoke possible local default grants only on these NEW objects; never widen
-- API/runtime capability or normalize existing schemas/default privileges.
do $containment$
declare r record; owner_id oid;
begin
  select nspowner into owner_id from pg_catalog.pg_namespace where nspname='cms_private';
  for r in select rolname from pg_catalog.pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop
    execute format('revoke all on cms_private.account_management_receipts from %I',r.rolname);
    execute format('revoke all on function cms_private.manage_account_contained(uuid,uuid,uuid,text,text),cms_private.preserve_account_management_receipt() from %I',r.rolname);
  end loop;
  if exists(select 1 from pg_catalog.pg_class c, lateral pg_catalog.aclexplode(c.relacl) acl
    where c.oid='cms_private.account_management_receipts'::regclass and acl.grantee<>owner_id)
    or exists(select 1 from pg_catalog.pg_proc p,lateral pg_catalog.aclexplode(p.proacl) acl
      where p.oid in ('cms_private.manage_account_contained(uuid,uuid,uuid,text,text)'::regprocedure,
        'cms_private.preserve_account_management_receipt()'::regprocedure) and acl.grantee<>owner_id) then
    raise exception 'Unexpected effective/default grantee on new objects';
  end if;
end;
$containment$;
commit;
