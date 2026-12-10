-- SOURCE ONLY / UNAPPLIED. RN-12..15. Terminal overlay preserves original
-- constraints, identity, email and historical data. No Auth/Storage operations.
begin;
do $gate$
declare owner_id oid;r record;
begin
 if current_setting('server_encoding')<>'UTF8' or to_regcollation('pg_catalog."pt-BR-x-icu"') is null then raise exception 'Qualified UTF8/pt-BR ICU required; do not silently change search semantics';end if;
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 if owner_id<>current_user::regrole then raise exception 'Qualified existing owner required';end if;
 for r in select * from pg_class where oid in ('public.accounts'::regclass,'public.cms_admins'::regclass,'cms_private.user_profiles'::regclass,'cms_private.profile_photo_attempts'::regclass,'cms_private.user_registration_intents'::regclass,'cms_private.account_registration_links'::regclass,'cms_private.admin_invitation_attempts'::regclass) loop
  if r.relowner<>owner_id or not r.relrowsecurity or r.relforcerowsecurity then raise exception 'Qualified common owner/RLS required';end if;
 end loop;
 if row_security_active('auth.users'::regclass) or not has_column_privilege(current_user,'auth.users','id','SELECT') or not has_column_privilege(current_user,'auth.users','email','SELECT') then raise exception 'Qualified owner column visibility required';end if;
 for r in with recursive reachable(oid) as (
  select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\'
  union select m.roleid from pg_auth_members m join reachable x on m.member=x.oid
 ) select p.* from pg_roles p join reachable x on x.oid=p.oid loop
  if r.oid=owner_id or r.rolsuper or r.rolcreaterole or has_schema_privilege(r.oid,'cms_private','CREATE') then raise exception 'Untrusted owner reachability';end if;
 end loop;
end;
$gate$;


create table cms_private.user_lifecycle_terminals (
 profile_id uuid primary key references cms_private.user_profiles(profile_id),
 operation_id uuid not null unique,actor_user_id uuid not null,target_id text not null,
 state text not null check(state in ('deleted','cancelled')),
 before_status text not null check(before_status in ('disabled','pending_invitation')),
 version integer not null check(version>1),external_reconciliation_required boolean not null,
 created_at timestamptz not null default transaction_timestamp(),
 check((state='deleted' and before_status='disabled' and not external_reconciliation_required) or (state='cancelled' and before_status='pending_invitation'))
);
create table cms_private.user_lifecycle_receipts (
 operation_id uuid primary key,actor_user_id uuid not null,profile_id uuid not null references cms_private.user_profiles(profile_id),
 command text not null check(command in ('delete','cancel','reactivate')),request jsonb not null,result jsonb not null,
 created_at timestamptz not null default transaction_timestamp()
);
alter table cms_private.user_lifecycle_terminals enable row level security;
alter table cms_private.user_lifecycle_receipts enable row level security;
create trigger lifecycle_terminals_immutable before update or delete or truncate on cms_private.user_lifecycle_terminals for each statement execute function cms_private.preserve_account_management_receipt();
create trigger lifecycle_receipts_immutable before update or delete or truncate on cms_private.user_lifecycle_receipts for each statement execute function cms_private.preserve_account_management_receipt();
revoke all on cms_private.user_lifecycle_terminals,cms_private.user_lifecycle_receipts from public,anon,authenticated,service_role;
-- Database defense shared by all existing coordinators/ordinary writers. Leading
-- account/membership relation locks serialize cancellation with invitation/link/
-- activation/edit/photo reservations; late external outcomes cannot reopen CMS.
create function cms_private.guard_terminal_user_write() returns trigger
language plpgsql security definer set search_path='' as $$
declare r jsonb;pid uuid;
begin
 if row_security_active('cms_private.user_lifecycle_terminals'::regclass) or row_security_active('cms_private.user_profiles'::regclass) then raise exception 'Complete terminal visibility required' using errcode='55000';end if;
 r:=case when TG_OP='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 if TG_TABLE_NAME='user_profiles' then pid:=(r->>'profile_id')::uuid;
 elsif TG_TABLE_NAME in ('accounts','cms_admins') then select profile_id into pid from cms_private.user_profiles where account_user_id=(r->>'user_id')::uuid;
 elsif TG_TABLE_NAME in ('profile_photo_attempts','user_edit_photo_attempts') then pid:=(r->>'profile_id')::uuid;
 else select profile_id into pid from cms_private.user_profiles where registration_id=(r->>'registration_id')::uuid;
 end if;
 if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=pid) then raise exception 'Terminal user cannot mutate or regain eligibility' using errcode='22024';end if;
 if TG_OP='UPDATE' then
  -- Guard both identities when a legacy writer changes a correlation column.
  r:=to_jsonb(old);
  if TG_TABLE_NAME in ('accounts','cms_admins') then select profile_id into pid from cms_private.user_profiles where account_user_id=(r->>'user_id')::uuid;
  elsif TG_TABLE_NAME='user_profiles' then pid:=(r->>'profile_id')::uuid;
  elsif TG_TABLE_NAME in ('profile_photo_attempts','user_edit_photo_attempts') then pid:=(r->>'profile_id')::uuid;
  else select profile_id into pid from cms_private.user_profiles where registration_id=(r->>'registration_id')::uuid;end if;
  if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=pid) then raise exception 'Terminal identity preserved' using errcode='22024';end if;
 end if;
 if TG_OP='DELETE' then return old;else return new;end if;
end;$$;
do $guards$
declare name text;
begin
 foreach name in array array['public.accounts','public.cms_admins','cms_private.user_profiles','cms_private.user_registration_intents','cms_private.account_registration_links','cms_private.admin_invitation_attempts','cms_private.account_activation_receipts','cms_private.profile_photo_attempts','cms_private.user_edit_photo_attempts'] loop
  execute format('create trigger user_terminal_guard before insert or update or delete on %s for each row execute function cms_private.guard_terminal_user_write()',name);
 end loop;
end;$guards$;
-- Preserve current projection contracts; logical terminals are explicitly outside
-- the normal directory. History remains in its original tables.
create or replace function cms_private.admin_user_edit_detail(p_actor uuid,p_target text) returns jsonb
language sql stable security definer set search_path='' as $$
 with authorized as materialized (
  select a.user_id from public.accounts a join public.cms_admins m using(user_id)
   where a.user_id=p_actor and a.role='administrator' and a.status='active'
 ), visibility as materialized (
  select not exists(select 1 from unnest(array['public.accounts'::regclass,'public.cms_admins'::regclass,'cms_private.user_profiles'::regclass,'cms_private.profile_photo_attempts'::regclass,
   'cms_private.user_registration_intents'::regclass,'cms_private.account_registration_links'::regclass,'cms_private.admin_invitation_attempts'::regclass,'auth.users'::regclass,'cms_private.user_edit_photo_attempts'::regclass,'cms_private.user_lifecycle_terminals'::regclass]) table_id
   where row_security_active(table_id)) as complete
 ), base as materialized (
  select p.*,i.email as intent_email,i.intended_role,i.state as intent_state,
   a.user_id as account_id,a.role as account_role,a.status as account_status,u.email as account_email,
   l.registration_id as link_id,l.account_user_id as link_account,l.auth_user_id as link_auth,
   exists(select 1 from public.cms_admins m where m.user_id=a.user_id) as member,
   attempt.state as invitation_state,
   current_photo.state as confirmed_photo_state,current_photo.profile_id as photo_owner,
   pending_photo.state as pending_photo_state
  from cms_private.user_profiles p
  left join cms_private.user_registration_intents i on i.registration_id=p.registration_id
  left join cms_private.account_registration_links l on l.registration_id=p.registration_id
  left join public.accounts a on a.user_id=p.account_user_id
  left join auth.users u on u.id=a.user_id
  left join lateral (select x.state from cms_private.admin_invitation_attempts x where x.registration_id=p.registration_id order by x.version desc limit 1) attempt on true
  left join cms_private.profile_photo_attempts current_photo on current_photo.operation_id=p.photo_operation_id
  left join lateral (select x.state from cms_private.profile_photo_attempts x where x.profile_id=p.profile_id order by x.expected_version desc,x.operation_id limit 1) pending_photo on true
  where exists(select 1 from authorized) and ((p_target='account:'||p.account_user_id::text) or (p.account_user_id is null and p_target='intent:'||p.registration_id::text))
 ), bad as materialized (
  select 1 from base b where
   (b.account_user_id is null and (b.registration_id is null or b.link_id is not null))
   or (b.account_user_id is not null and b.account_id is null)
   or (b.registration_id is not null and (b.intent_email is null or b.intent_state is distinct from 'pending_invitation'))
   or (b.account_id is not null and b.registration_id is not null and (b.link_id is null or b.link_account is distinct from b.account_id or b.link_auth is distinct from b.account_id))
   or (b.account_id is null and b.link_id is not null)
   or (b.account_id is not null and (b.account_role is null or b.account_status is null or b.account_role not in ('student','administrator') or b.account_status not in ('active','pending_invitation','disabled')
    or b.account_email is null or length(b.account_email)>254 or b.account_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or (b.account_status='active' and b.member is distinct from (b.account_role='administrator'))
    or (b.account_status<>'active' and b.member)
    or (b.account_status='pending_invitation' and b.registration_id is not null and (b.account_role is distinct from b.intended_role or b.account_email is distinct from b.intent_email))))
   or (b.account_id is null and (b.intended_role is null or b.intended_role not in ('student','administrator')))
   or (b.invitation_state is not null and b.invitation_state not in ('processing','confirmed','failed','partial','uncertain','expired','blocked'))
   or (b.names_complete and (b.first_name is null or b.first_name='' or b.last_name is null))
   or (not b.names_complete and (b.first_name is not null or b.last_name is not null))
   or (not b.names_complete and b.legacy_display_name='')
   or b.photo_state is null or b.photo_state not in ('none','requested','confirmed','reconciliation-required')
   or (b.photo_state='none' and b.pending_photo_state in ('processing','uncertain'))
   or (b.photo_state='reconciliation-required' and b.pending_photo_state='confirmed')
   or (b.photo_state='confirmed' and (b.confirmed_photo_state is distinct from 'confirmed' or b.photo_owner is distinct from b.profile_id))
   or (b.photo_state<>'confirmed' and b.photo_operation_id is not null)
   or (b.photo_state='requested' and b.pending_photo_state is not null)
  union all select 1 from public.accounts a where p_target='account:'||a.user_id::text and exists(select 1 from authorized) and not exists(select 1 from cms_private.user_profiles p where p.account_user_id=a.user_id)
  union all select 1 from cms_private.user_registration_intents i where p_target='intent:'||i.registration_id::text and exists(select 1 from authorized) and not exists(select 1 from cms_private.user_profiles p where p.registration_id=i.registration_id)
  union all select 1 from cms_private.account_registration_links l where (p_target='account:'||l.account_user_id::text or p_target='intent:'||l.registration_id::text) and exists(select 1 from authorized) and not exists(select 1 from base b where b.registration_id=l.registration_id and b.account_user_id is not distinct from l.account_user_id)
  union all select 1 from public.cms_admins m where p_target='account:'||m.user_id::text and exists(select 1 from authorized) and not exists(select 1 from public.accounts a where a.user_id=m.user_id and a.role='administrator' and a.status='active')
 ), canonical as materialized (
  -- One profile => account when linked; no UNION of account + replaced intention.
  -- Suppression therefore precedes every search/count/order/page operation.
  select case when b.account_id is null then 'intent:'||b.registration_id::text else 'account:'||b.account_id::text end as id,
   case when b.account_id is null then 'intent' else 'account' end as entity_kind,coalesce(b.account_id,b.registration_id) as entity_id,
   b.profile_id,b.first_name,b.last_name,b.names_complete,
   case when b.names_complete then concat_ws(' ',b.first_name,nullif(b.last_name,'')) else b.legacy_display_name end as display_name,
   coalesce(b.account_email,b.intent_email) as email,coalesce(b.account_role,b.intended_role) as role,
   coalesce(b.account_status,'pending_invitation') as status,
   case when b.account_id is null or b.account_status='pending_invitation' then 'intended' else 'effective' end as role_nature,
   coalesce(b.invitation_state,case when b.account_id is null then 'awaiting' else 'not-applicable' end) as invitation_state,
   case b.photo_state when 'none' then 'not-requested' when 'requested' then 'requested' when 'confirmed' then 'associated'
    else case b.pending_photo_state when 'failed' then 'failed' when 'processing' then 'indeterminate' when 'uncertain' then 'indeterminate' else 'reconciliation-required' end end as photo_state
  from base b where not exists(select 1 from bad)

 )
 select case when not exists(select 1 from authorized) then jsonb_build_object('kind','denied')
 when not (select complete from visibility) or exists(select 1 from bad) then jsonb_build_object('kind','inconsistent')
 when exists(select 1 from cms_private.user_lifecycle_terminals t join cms_private.user_profiles p using(profile_id) where p_target='account:'||p.account_user_id::text or p_target='intent:'||p.registration_id::text) then jsonb_build_object('kind','not-found')
 when not exists(select 1 from canonical) then jsonb_build_object('kind','not-found')
 else (select jsonb_build_object('kind','detail','actorUserId',p_actor,'targetId',p_target,
  'version',(select version from cms_private.user_profiles p where p.profile_id=c.profile_id),
  'pendingPhoto',exists(select 1 from cms_private.user_edit_photo_attempts e where e.profile_id=c.profile_id and e.state in ('processing','uncertain'))
   or exists(select 1 from cms_private.profile_photo_attempts e where e.profile_id=c.profile_id and e.state in ('processing','uncertain')),
  'item',jsonb_build_object(
   'presentation',jsonb_build_object('id',id,'email',email,'displayName',display_name,'role',role,'status',status)||case when names_complete then jsonb_build_object('firstName',first_name,'lastName',last_name) else '{}'::jsonb end,
   'entity',jsonb_build_object('kind',entity_kind,'id',entity_id),'profileId',profile_id,'roleNature',role_nature,'invitationState',invitation_state,'namesComplete',names_complete,
   'photo',jsonb_build_object('state',photo_state,'availability',case when photo_state='associated' then 'not-checked' else 'unavailable' end,'storedUnassociated',case when photo_state='indeterminate' then 'possible' else 'not-evidenced' end,'fallback',true)
)) from canonical c) end;
$$;
create or replace function cms_private.read_admin_user_list(p_actor uuid,p_query text,p_filter text,p_page integer) returns jsonb
language sql stable security definer set search_path='' as $$
 with authorized as materialized (
  select a.user_id from public.accounts a join public.cms_admins m using(user_id)
   where a.user_id=p_actor and a.role='administrator' and a.status='active'
 ), params as (
  select p_actor is not null and p_actor<>'00000000-0000-0000-0000-000000000000'::uuid and p_query is not null and length(p_query)<=2048 and p_filter in ('all','active','disabled') and p_page>=1 as valid
 ), visibility as materialized (
  select not exists(select 1 from unnest(array['public.accounts'::regclass,'public.cms_admins'::regclass,'cms_private.user_profiles'::regclass,'cms_private.profile_photo_attempts'::regclass,
   'cms_private.user_registration_intents'::regclass,'cms_private.account_registration_links'::regclass,'cms_private.admin_invitation_attempts'::regclass,'auth.users'::regclass,'cms_private.user_lifecycle_terminals'::regclass]) table_id
   where row_security_active(table_id)) as complete
 ), base as materialized (
  select p.*,i.email as intent_email,i.intended_role,i.state as intent_state,
   a.user_id as account_id,a.role as account_role,a.status as account_status,u.email as account_email,
   l.registration_id as link_id,l.account_user_id as link_account,l.auth_user_id as link_auth,
   exists(select 1 from public.cms_admins m where m.user_id=a.user_id) as member,
   attempt.state as invitation_state,
   current_photo.state as confirmed_photo_state,current_photo.profile_id as photo_owner,
   pending_photo.state as pending_photo_state
  from cms_private.user_profiles p
  left join cms_private.user_registration_intents i on i.registration_id=p.registration_id
  left join cms_private.account_registration_links l on l.registration_id=p.registration_id
  left join public.accounts a on a.user_id=p.account_user_id
  left join auth.users u on u.id=a.user_id
  left join lateral (select x.state from cms_private.admin_invitation_attempts x where x.registration_id=p.registration_id order by x.version desc limit 1) attempt on true
  left join cms_private.profile_photo_attempts current_photo on current_photo.operation_id=p.photo_operation_id
  left join lateral (select x.state from cms_private.profile_photo_attempts x where x.profile_id=p.profile_id order by x.expected_version desc,x.operation_id limit 1) pending_photo on true
  where exists(select 1 from authorized) and not exists(select 1 from cms_private.user_lifecycle_terminals t where t.profile_id=p.profile_id)
 ), bad as materialized (
  select 1 from base b where
   (b.account_user_id is null and (b.registration_id is null or b.link_id is not null))
   or (b.account_user_id is not null and b.account_id is null)
   or (b.registration_id is not null and (b.intent_email is null or b.intent_state is distinct from 'pending_invitation'))
   or (b.account_id is not null and b.registration_id is not null and (b.link_id is null or b.link_account is distinct from b.account_id or b.link_auth is distinct from b.account_id))
   or (b.account_id is null and b.link_id is not null)
   or (b.account_id is not null and (b.account_role is null or b.account_status is null or b.account_role not in ('student','administrator') or b.account_status not in ('active','pending_invitation','disabled')
    or b.account_email is null or length(b.account_email)>254 or b.account_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or (b.account_status='active' and b.member is distinct from (b.account_role='administrator'))
    or (b.account_status<>'active' and b.member)
    or (b.account_status='pending_invitation' and b.registration_id is not null and (b.account_role is distinct from b.intended_role or b.account_email is distinct from b.intent_email))))
   or (b.account_id is null and (b.intended_role is null or b.intended_role not in ('student','administrator')))
   or (b.invitation_state is not null and b.invitation_state not in ('processing','confirmed','failed','partial','uncertain','expired','blocked'))
   or (b.names_complete and (b.first_name is null or b.first_name='' or b.last_name is null))
   or (not b.names_complete and (b.first_name is not null or b.last_name is not null))
   or (not b.names_complete and b.legacy_display_name='')
   or b.photo_state is null or b.photo_state not in ('none','requested','confirmed','reconciliation-required')
   or (b.photo_state='none' and b.pending_photo_state in ('processing','uncertain'))
   or (b.photo_state='reconciliation-required' and b.pending_photo_state='confirmed')
   or (b.photo_state='confirmed' and (b.confirmed_photo_state is distinct from 'confirmed' or b.photo_owner is distinct from b.profile_id))
   or (b.photo_state<>'confirmed' and b.photo_operation_id is not null)
   or (b.photo_state='requested' and b.pending_photo_state is not null)
  union all select 1 from public.accounts a where exists(select 1 from authorized) and not exists(select 1 from cms_private.user_profiles p where p.account_user_id=a.user_id)
  union all select 1 from cms_private.user_registration_intents i where exists(select 1 from authorized) and not exists(select 1 from cms_private.user_profiles p where p.registration_id=i.registration_id)
  union all select 1 from cms_private.account_registration_links l where not exists(select 1 from cms_private.user_profiles p join cms_private.user_lifecycle_terminals t using(profile_id) where p.registration_id=l.registration_id) and exists(select 1 from authorized) and not exists(select 1 from base b where b.registration_id=l.registration_id and b.account_user_id is not distinct from l.account_user_id)
  union all select 1 from public.cms_admins m where exists(select 1 from authorized) and not exists(select 1 from public.accounts a where a.user_id=m.user_id and a.role='administrator' and a.status='active')
 ), canonical as materialized (
  -- One profile => account when linked; no UNION of account + replaced intention.
  -- Suppression therefore precedes every search/count/order/page operation.
  select case when b.account_id is null then 'intent:'||b.registration_id::text else 'account:'||b.account_id::text end as id,
   case when b.account_id is null then 'intent' else 'account' end as entity_kind,coalesce(b.account_id,b.registration_id) as entity_id,
   b.profile_id,b.first_name,b.last_name,b.names_complete,
   case when b.names_complete then concat_ws(' ',b.first_name,nullif(b.last_name,'')) else b.legacy_display_name end as display_name,
   coalesce(b.account_email,b.intent_email) as email,coalesce(b.account_role,b.intended_role) as role,
   coalesce(b.account_status,'pending_invitation') as status,
   case when b.account_id is null or b.account_status='pending_invitation' then 'intended' else 'effective' end as role_nature,
   coalesce(b.invitation_state,case when b.account_id is null then 'awaiting' else 'not-applicable' end) as invitation_state,
   case b.photo_state when 'none' then 'not-requested' when 'requested' then 'requested' when 'confirmed' then 'associated'
    else case b.pending_photo_state when 'failed' then 'failed' when 'processing' then 'indeterminate' when 'uncertain' then 'indeterminate' else 'reconciliation-required' end end as photo_state
  from base b where not exists(select 1 from bad)
 ), searched as materialized (
  select c.* from canonical c where p_query='' or exists(select 1 from unnest(array[coalesce(c.first_name,''),coalesce(c.last_name,''),c.display_name,concat_ws(' ',c.first_name,c.last_name),c.email]) v
   where strpos(cms_private.normalize_user_list_text(v),p_query)>0)
 ), counts as (
  select count(*) as all_count,count(*) filter(where status='active') as active_count,count(*) filter(where status<>'active') as disabled_count from searched
 ), filtered as materialized (
  select * from searched where p_filter='all' or (p_filter='active' and status='active') or (p_filter='disabled' and status<>'active')
 ), totals as (select count(*) as total from filtered), pages as (
  select total,ceil(total::numeric/10)::bigint as total_pages,least(greatest(1::bigint,coalesce(p_page,1)::bigint),greatest(1::bigint,ceil(total::numeric/10)::bigint)) as current_page from totals
 ), selected as (
  select f.* from filtered f order by id collate "C" limit 10 offset (select (current_page-1)*10 from pages)
 ), items as (
  select coalesce(jsonb_agg(jsonb_build_object(
   'presentation',jsonb_build_object('id',id,'email',email,'displayName',display_name,'role',role,'status',status)||case when names_complete then jsonb_build_object('firstName',first_name,'lastName',last_name) else '{}'::jsonb end,
   'entity',jsonb_build_object('kind',entity_kind,'id',entity_id),'profileId',profile_id,'roleNature',role_nature,'invitationState',invitation_state,'namesComplete',names_complete,
   'photo',jsonb_build_object('state',photo_state,'availability',case when photo_state='associated' then 'not-checked' else 'unavailable' end,'storedUnassociated',case when photo_state='indeterminate' then 'possible' else 'not-evidenced' end,'fallback',true)
  ) order by id collate "C"),'[]'::jsonb) as value from selected
 )
 select case when not exists(select 1 from authorized) then jsonb_build_object('kind','denied')
  when not coalesce((select valid from params),false) or not (select complete from visibility) then jsonb_build_object('kind','inconsistent')
  when exists(select 1 from bad) then jsonb_build_object('kind','inconsistent')
  else jsonb_build_object('kind','page','actor',jsonb_build_object('userId',p_actor,'role','administrator','status','active','membership',true),
   'request',jsonb_build_object('normalizedQuery',p_query,'filter',p_filter,'requestedPage',p_page),
   'page',jsonb_build_object('items',items.value,'counts',jsonb_build_object('all',counts.all_count,'active',counts.active_count,'disabled',counts.disabled_count),
    'total',pages.total,'totalPages',pages.total_pages,'currentPage',pages.current_page,'pageSize',10,'start',case when pages.total=0 then 0 else (pages.current_page-1)*10+1 end,'end',least(pages.current_page*10,pages.total))) end
 from counts cross join pages cross join items;
$$;

create function cms_private.coordinate_user_lifecycle(w jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text:=w->>'action';actor uuid:=(w->>'actorUserId')::uuid;pid uuid:=(w->>'profileId')::uuid;
 op uuid:=(w->>'operationId')::uuid;target text:=w->>'targetId';expected integer:=(w->>'expectedVersion')::integer;
 p cms_private.user_profiles;d jsonb;status text;role text;pending boolean;result jsonb;state text;k text;classification text;
begin
 if jsonb_typeof(w) is distinct from 'object' or actor is null or action is null or action not in ('delete','cancel','reactivate','assess-email') then raise exception 'Invalid lifecycle request' using errcode='22023';end if;
 if action='assess-email' then
  if not(w ?& array['action','actorUserId','emailKey']) or w-array['action','actorUserId','emailKey']<>'{}'::jsonb then raise exception 'Invalid assessment' using errcode='22023';end if;
  if not exists(select 1 from public.accounts a join public.cms_admins m using(user_id) where a.user_id=actor and a.role='administrator' and a.status='active') then raise exception 'Current administrator required' using errcode='42501';end if;
  if row_security_active('public.accounts'::regclass) or row_security_active('cms_private.user_profiles'::regclass) or row_security_active('auth.users'::regclass) or row_security_active('cms_private.user_registration_intents'::regclass) or row_security_active('cms_private.user_lifecycle_terminals'::regclass) then raise exception 'Complete visibility required' using errcode='55000';end if;
  k:=w->>'emailKey';if k is null or length(k)>254 or k !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid email key' using errcode='22023';end if;
  -- A classification, never release of a key/identity. Existing UNIQUE remains.
  select case when p.profile_id is null then 'inconsistent' when t.profile_id is null then 'nonterminal' else 'terminal' end into classification
   from cms_private.user_registration_intents i left join cms_private.user_profiles p using(registration_id) left join cms_private.user_lifecycle_terminals t using(profile_id) where i.email_key=k collate "C";
  if (select count(*) from auth.users u join public.accounts a on a.user_id=u.id where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C")>1 then classification:='inconsistent';end if;
  if classification is null then
   select case when p.profile_id is null then 'inconsistent' when t.profile_id is null then 'nonterminal' else 'terminal' end into classification
    from auth.users u join public.accounts a on a.user_id=u.id left join cms_private.user_profiles p on p.account_user_id=a.user_id left join cms_private.user_lifecycle_terminals t using(profile_id)
    where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C" limit 1;
  end if;
  if classification is null then classification:=case when exists(select 1 from auth.users u where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C") then 'auth-unreconciled' else 'unreserved' end;end if;
  return jsonb_build_object('kind','email-assessment','actorUserId',actor,'state',classification,'reuse','blocked','reason','identity-and-cycle-contract-not-qualified');
 end if;
 if not(w ?& array['action','actorUserId','targetId','profileId','expectedVersion','confirmed','operationId']) or w-array['action','actorUserId','targetId','profileId','expectedVersion','confirmed','operationId']<>'{}'::jsonb
  or w->'confirmed' is distinct from 'true'::jsonb or pid is null or op is null or op='00000000-0000-0000-0000-000000000000'::uuid or expected is null or expected<1 or expected>=2147483647 then raise exception 'Invalid confirmed intent' using errcode='22023';end if;
 if current_setting('transaction_isolation')<>'read committed' or current_setting('transaction_read_only')<>'off' then raise exception 'Owned RC transaction required' using errcode='25000';end if;
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 perform 1 from public.cms_admins where user_id=actor for update nowait;
 perform 1 from public.accounts where user_id=actor for update nowait;
 if not exists(select 1 from public.accounts a join public.cms_admins m using(user_id) where a.user_id=actor and a.role='administrator' and a.status='active') then raise exception 'Current administrator required' using errcode='42501';end if;
 select * into p from cms_private.user_profiles where profile_id=pid for update nowait;
 if not found then raise exception 'Unknown profile' using errcode='P0002';end if;
 if p.account_user_id=actor then raise exception 'Own account protected' using errcode='42501';end if;
 if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=pid) then raise exception 'Already terminal; never restore/replay' using errcode='22024';end if;
 if target is null or target is distinct from case when p.account_user_id is not null then 'account:'||p.account_user_id::text else 'intent:'||p.registration_id::text end or p.version<>expected then raise exception 'Stale identity/version' using errcode='40001';end if;
 if exists(select 1 from cms_private.user_lifecycle_receipts where operation_id=op) then raise exception 'Recorded operation; reconcile, no retry' using errcode='23505';end if;
 d:=cms_private.admin_user_edit_detail(actor,target);if d->>'kind' is distinct from 'detail' then raise exception 'Inconsistent target' using errcode='23514';end if;
 status:=d#>>'{item,presentation,status}';role:=d#>>'{item,presentation,role}';
 pending:=coalesce((d->>'pendingPhoto')::boolean,true) or d#>>'{item,invitationState}' in ('processing','uncertain','partial') or p.photo_state='reconciliation-required';
 if action='delete' then
  if status is distinct from 'disabled' or p.account_user_id is null then raise exception 'Disable before deletion' using errcode='22024';end if;
  if pending then raise exception 'Reconcile indeterminate operations before deletion' using errcode='55001';end if;
 elsif action='cancel' then
  if status is distinct from 'pending_invitation' then raise exception 'Only pending registration cancellation' using errcode='22024';end if;
 else
  if status is distinct from 'disabled' or p.account_user_id is null or pending or role not in ('student','administrator') then raise exception 'Reactivation preconditions absent' using errcode='22024';end if;
  -- RN-14: currentAccount does not qualify auth_time/session freshness versus
  -- refresh. Do NOT change status/membership or admit any previous bearer.
  result:=jsonb_build_object('kind','admission-blocked','reason','fresh-authentication-not-qualified','operationId',op,'actorUserId',actor,'targetId',target,'profileId',pid,'version',p.version);
 end if;
 if action in ('delete','cancel') then
  if exists(select 1 from public.cms_admins where user_id=p.account_user_id) or not exists(select 1 from public.accounts a join public.cms_admins m using(user_id) where a.role='administrator' and a.status='active') then raise exception 'Membership/admin invariant' using errcode='23514';end if;
  update cms_private.user_profiles set version=version+1 where profile_id=pid returning * into p;
  state:=case when action='delete' then 'deleted' else 'cancelled' end;
  insert into cms_private.user_lifecycle_terminals(profile_id,operation_id,actor_user_id,target_id,state,before_status,version,external_reconciliation_required) values(pid,op,actor,target,state,status,p.version,pending);
  result:=jsonb_build_object('kind','terminal','state',state,'version',p.version,'operationId',op,'actorUserId',actor,'targetId',target,'profileId',pid,'externalReconciliationRequired',pending);
 end if;
 insert into cms_private.user_lifecycle_receipts(operation_id,actor_user_id,profile_id,command,request,result) values(op,actor,pid,action,w,result);
 return result;
end;$$;
revoke all on function cms_private.guard_terminal_user_write(),cms_private.coordinate_user_lifecycle(jsonb) from public,anon,authenticated,service_role;
do $acl$
declare r record;owner_id oid;
begin
 select nspowner into owner_id from pg_namespace where nspname='cms_private';
 for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop
  execute format('revoke all on cms_private.user_lifecycle_terminals,cms_private.user_lifecycle_receipts from %I',r.rolname);
  execute format('revoke all on function cms_private.guard_terminal_user_write(),cms_private.coordinate_user_lifecycle(jsonb) from %I',r.rolname);
 end loop;
 if exists(select 1 from pg_class c,lateral aclexplode(c.relacl) x where c.oid in ('cms_private.user_lifecycle_terminals'::regclass,'cms_private.user_lifecycle_receipts'::regclass) and x.grantee<>owner_id)
 or exists(select 1 from pg_proc p,lateral aclexplode(p.proacl) x where p.oid in ('cms_private.guard_terminal_user_write()'::regprocedure,'cms_private.coordinate_user_lifecycle(jsonb)'::regprocedure) and x.grantee<>owner_id) then raise exception 'Unexpected ACL';end if;
end;$acl$;
commit;
