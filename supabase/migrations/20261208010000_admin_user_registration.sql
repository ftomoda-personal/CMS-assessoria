-- CONTAINED SOURCE ONLY. Requires foundation/I-01; no Auth creation or API grant.
begin;
do $gate$
declare owner_id oid; r record;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 if owner_id<>current_user::regrole then raise exception 'Qualified common owner required';end if;
 for r in select c.* from pg_class c where c.oid in ('public.accounts'::regclass,'public.cms_admins'::regclass) loop
  if r.relowner<>owner_id or not r.relrowsecurity or r.relforcerowsecurity then raise exception 'Unexpected ownership/RLS';end if;
 end loop;
 if exists(select 1 from pg_policy where polrelid='public.accounts'::regclass)
  or not has_column_privilege(current_user,'auth.users','id','SELECT')
  or not has_column_privilege(current_user,'auth.users','email','SELECT')
  or row_security_active('auth.users'::regclass) then
  raise exception 'Qualified complete Auth catalog visibility and I-01 containment required';
 end if;
 if to_regclass('cms_private.student_provisioning_operations') is not null and
   (select relowner from pg_class where oid=to_regclass('cms_private.student_provisioning_operations'))<>owner_id then
  raise exception 'Unexpected legacy reservation owner';end if;
 for r in with recursive reachable(oid) as (
  select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\'
  union select m.roleid from pg_auth_members m join reachable x on m.member=x.oid
 ) select p.* from pg_roles p join reachable x on x.oid=p.oid loop
  if r.oid=owner_id or r.rolsuper or r.rolcreaterole or has_schema_privilege(r.oid,'cms_private','CREATE') then
   raise exception 'Untrusted owner/admin reachability';end if;
 end loop;
end;
$gate$;
create table cms_private.user_registration_intents (
 registration_id uuid primary key check(registration_id<>'00000000-0000-0000-0000-000000000000'::uuid),
 actor_user_id uuid not null check(actor_user_id<>'00000000-0000-0000-0000-000000000000'::uuid),
 email text not null check(email=btrim(email) and length(email) between 3 and 254
  and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' and email !~ '[[:cntrl:]]'),
 email_key text collate "C" generated always as (translate(email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz')) stored unique,
 display_name text not null check(display_name=btrim(display_name) and length(display_name) between 1 and 200 and display_name !~ '[[:cntrl:]]'),
 intended_role text not null check(intended_role in ('student','administrator')),
 state text not null default 'pending_invitation' check(state='pending_invitation'),
 version integer not null default 1 check(version=1),
 photo_requested boolean not null default false,
 created_at timestamptz not null default transaction_timestamp()
);
alter table cms_private.user_registration_intents enable row level security;
revoke all on cms_private.user_registration_intents from public,anon,authenticated,service_role;
create function cms_private.preserve_user_registration_intent() returns trigger
language plpgsql security invoker set search_path='' as $$
begin raise exception 'Registration intent preserved; later transitions require reviewed implementation' using errcode='42501';end;
$$;
create trigger user_registration_intents_preserved before update or delete or truncate on cms_private.user_registration_intents
for each statement execute function cms_private.preserve_user_registration_intent();

-- Definer needed for I-01 and complete Auth email lookup without table grants.
-- Only the existing qualified owner; no role/principal or external effect here.
create function cms_private.reserve_user_registration(
 p_registration uuid,p_actor uuid,p_email text,p_name text,p_role text,p_photo boolean
) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare k text; decision text:='accepted'; legacy_conflict boolean:=false; inserted_id uuid;
begin
 if p_registration is null or p_registration='00000000-0000-0000-0000-000000000000'::uuid
  or p_actor is null or p_actor='00000000-0000-0000-0000-000000000000'::uuid
  or p_role is null or p_role not in ('student','administrator') or p_photo is null
  or p_email is null or p_email<>btrim(p_email) or length(p_email)>254
  or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or p_email ~ '[[:cntrl:]]'
  or p_name is null or p_name<>btrim(p_name) or length(p_name) not between 1 and 200 or p_name ~ '[[:cntrl:]]' then
  raise exception 'Invalid registration data' using errcode='22023';end if;
 if current_setting('transaction_isolation')<>'read committed' or current_setting('transaction_read_only')<>'off' then
  raise exception 'Fresh READ COMMITTED write transaction required' using errcode='25000';end if;
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 perform 1 from public.cms_admins where user_id=p_actor for update nowait;
 perform 1 from public.accounts where user_id=p_actor for update nowait;
 if not exists(select 1 from public.accounts a join public.cms_admins m using(user_id)
  where a.user_id=p_actor and a.role='administrator' and a.status='active') then
  raise exception 'Current administrator required' using errcode='42501';end if;
 if row_security_active('auth.users'::regclass) then raise exception 'Complete Auth visibility unavailable' using errcode='55000';end if;
 k:=translate(p_email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz');
 -- Current CMS states all conflict; email is never used to attach an Auth UUID.
 if exists(select 1 from auth.users u join public.accounts a on a.user_id=u.id
   where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C") then
  decision:='duplicate-email';
 elsif exists(select 1 from cms_private.user_registration_intents where email_key=k collate "C") then
  decision:='duplicate-email';
 else
  -- Optional previous student reservations remain private. This is a one-way
  -- compatibility guard, NOT permission to expose both reservation protocols.
  if to_regclass('cms_private.student_provisioning_operations') is not null then
   if row_security_active(to_regclass('cms_private.student_provisioning_operations')) then raise exception 'Legacy reservation visibility unavailable' using errcode='55000';end if;
   execute 'lock table cms_private.student_provisioning_operations in share row exclusive mode nowait';
   execute 'select exists(select 1 from cms_private.student_provisioning_operations where email_conflict_key=$1 collate "C")'
    into legacy_conflict using k;
  end if;
  if legacy_conflict then decision:='duplicate-email';
  elsif exists(select 1 from auth.users u where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C") then
   decision:='auth-reconciliation-required';
  else
   -- Native uniqueness is authoritative even across different operation IDs/actors.
   insert into cms_private.user_registration_intents(registration_id,actor_user_id,email,display_name,intended_role,photo_requested)
    values(p_registration,p_actor,p_email,p_name,p_role,p_photo) on conflict(email_key) do nothing returning registration_id into inserted_id;
   if inserted_id is null then decision:='duplicate-email';end if;
  end if;
 end if;
 return jsonb_build_object('registration_id',p_registration,'actor_user_id',p_actor,'email',p_email,'email_key',k,
  'display_name',p_name,'role',p_role,'photo_requested',p_photo,'status','pending_invitation','version',1,'decision',decision);
end;
$$;
revoke all on function cms_private.reserve_user_registration(uuid,uuid,text,text,text,boolean),
 cms_private.preserve_user_registration_intent() from public,anon,authenticated,service_role;
do $acl$
declare r record; owner_id oid;
begin
 select nspowner into owner_id from pg_namespace where nspname='cms_private';
 for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop
  execute format('revoke all on cms_private.user_registration_intents from %I',r.rolname);
  execute format('revoke all on function cms_private.reserve_user_registration(uuid,uuid,text,text,text,boolean),cms_private.preserve_user_registration_intent() from %I',r.rolname);
 end loop;
 if exists(select 1 from pg_class c,lateral aclexplode(c.relacl) x where c.oid='cms_private.user_registration_intents'::regclass and x.grantee<>owner_id)
 or exists(select 1 from pg_proc p,lateral aclexplode(p.proacl) x where p.oid in
  ('cms_private.reserve_user_registration(uuid,uuid,text,text,text,boolean)'::regprocedure,'cms_private.preserve_user_registration_intent()'::regprocedure)
  and x.grantee<>owner_id) then raise exception 'Unexpected new-object default/effective grantee';end if;
end;
$acl$;
commit;
