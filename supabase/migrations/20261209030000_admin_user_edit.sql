-- SOURCE ONLY / UNAPPLIED. Requires all selected migrations through user-list.
-- No runtime role, grant, policy, Storage access or deployment selection.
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

-- Preserve immutable original name provenance before introducing current edits.
alter table cms_private.user_profiles add column original_names jsonb;
update cms_private.user_profiles set original_names=jsonb_build_object('firstName',first_name,'lastName',last_name,'namesComplete',names_complete);
alter table cms_private.user_profiles alter column original_names set not null;
create function cms_private.guard_edit_profile_history() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if TG_OP='INSERT' then new.original_names:=jsonb_build_object('firstName',new.first_name,'lastName',new.last_name,'namesComplete',new.names_complete);
 elsif new.original_names is distinct from old.original_names or new.legacy_display_name is distinct from old.legacy_display_name then raise exception 'Original profile history immutable' using errcode='23514';
 end if;return new;
end;$$;
create trigger edit_original_names before insert or update on cms_private.user_profiles for each row execute function cms_private.guard_edit_profile_history();
-- Account/membership changes, including older writers, invalidate profile tokens.
-- No membership DML is replaced; existing revocation/admission hooks remain active.
create function cms_private.invalidate_edit_version() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_TABLE_NAME='accounts' then
  if (new.role,new.status,new.display_name) is not distinct from (old.role,old.status,old.display_name) then return new;end if;
 elsif TG_OP='UPDATE' then
  if new.user_id is not distinct from old.user_id then return new;end if;
  update cms_private.user_profiles set version=version+1 where account_user_id=old.user_id;
 end if;
 if TG_OP='DELETE' then update cms_private.user_profiles set version=version+1 where account_user_id=old.user_id;return old;
 else update cms_private.user_profiles set version=version+1 where account_user_id=new.user_id;return new;end if;
end;$$;
create trigger edit_account_version after update of role,status,display_name on public.accounts for each row execute function cms_private.invalidate_edit_version();
create trigger edit_membership_version after insert or update or delete on public.cms_admins for each row execute function cms_private.invalidate_edit_version();
-- RN-10: linking consumes the current profile projection, not a stale original
-- display name. Runs AFTER the existing profile-link trigger (alphabetical name).
create function cms_private.project_edited_name_after_link() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.account_user_id is not null then
  update public.accounts a set display_name=case when p.names_complete then concat_ws(' ',p.first_name,nullif(p.last_name,'')) else p.legacy_display_name end
   from cms_private.user_profiles p where p.registration_id=new.registration_id and p.account_user_id=new.account_user_id and a.user_id=new.account_user_id
    and a.display_name is distinct from case when p.names_complete then concat_ws(' ',p.first_name,nullif(p.last_name,'')) else p.legacy_display_name end;
 end if;return new;
end;$$;
create trigger zz_edit_name_after_link after insert or update of account_user_id on cms_private.account_registration_links for each row execute function cms_private.project_edited_name_after_link();

create table cms_private.user_edit_receipts (
 operation_id uuid not null,actor_user_id uuid not null,target_id text not null,command text not null,input jsonb not null,result jsonb not null,
 primary key(operation_id,command),
 created_at timestamptz not null default transaction_timestamp()
);
create trigger user_edit_receipts_immutable before update or delete or truncate on cms_private.user_edit_receipts for each statement execute function cms_private.preserve_account_management_receipt();
-- Separate durable reservation leaves the prior canonical pointer intact. It is
-- deliberately invisible to the initial-upload coordinator; version CAS prevents
-- either coordinator from silently consuming the other's reservation.
create table cms_private.user_edit_photo_attempts (
 operation_id uuid primary key,profile_id uuid not null references cms_private.user_profiles(profile_id),actor_user_id uuid not null,
 binding jsonb not null,previous_operation_id uuid references cms_private.profile_photo_attempts(operation_id),reserved_version integer not null,
 state text not null check(state in ('processing','confirmed','failed','uncertain')),
 created_at timestamptz not null default transaction_timestamp()
);
create unique index user_edit_one_unresolved_photo on cms_private.user_edit_photo_attempts(profile_id) where state in ('processing','uncertain');
create function cms_private.guard_edit_photo_history() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if TG_OP<>'UPDATE' then raise exception 'Photo edit history preserved' using errcode='42501';end if;
 if (new.operation_id,new.profile_id,new.actor_user_id,new.binding,new.previous_operation_id,new.reserved_version,new.created_at) is distinct from
  (old.operation_id,old.profile_id,old.actor_user_id,old.binding,old.previous_operation_id,old.reserved_version,old.created_at)
  or old.state<>'processing' or new.state not in ('confirmed','failed','uncertain') then raise exception 'Immutable reservation' using errcode='23514';end if;
 return new;
end;$$;
create trigger user_edit_photo_history before update or delete on cms_private.user_edit_photo_attempts for each row execute function cms_private.guard_edit_photo_history();
create trigger user_edit_photo_truncate before truncate on cms_private.user_edit_photo_attempts for each statement execute function cms_private.preserve_account_management_receipt();
alter table cms_private.user_edit_receipts enable row level security;
alter table cms_private.user_edit_photo_attempts enable row level security;
revoke all on cms_private.user_edit_receipts,cms_private.user_edit_photo_attempts from public,anon,authenticated,service_role;
-- Targeted variant of the reviewed canonical projection: indexed ID lookup in
-- base, target-scoped integrity, same row allowlist. No paginated-list lookup.
create function cms_private.admin_user_edit_detail(p_actor uuid,p_target text) returns jsonb
language sql stable security definer set search_path='' as $$
 with authorized as materialized (
  select a.user_id from public.accounts a join public.cms_admins m using(user_id)
   where a.user_id=p_actor and a.role='administrator' and a.status='active'
 ), visibility as materialized (
  select not exists(select 1 from unnest(array['public.accounts'::regclass,'public.cms_admins'::regclass,'cms_private.user_profiles'::regclass,'cms_private.profile_photo_attempts'::regclass,
   'cms_private.user_registration_intents'::regclass,'cms_private.account_registration_links'::regclass,'cms_private.admin_invitation_attempts'::regclass,'auth.users'::regclass,'cms_private.user_edit_photo_attempts'::regclass]) table_id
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
-- Allow a removed association while retaining terminal photo history. No sort change.
create or replace function cms_private.read_admin_user_list(p_actor uuid,p_query text,p_filter text,p_page integer) returns jsonb
language sql stable security definer set search_path='' as $$
 with authorized as materialized (
  select a.user_id from public.accounts a join public.cms_admins m using(user_id)
   where a.user_id=p_actor and a.role='administrator' and a.status='active'
 ), params as (
  select p_actor is not null and p_actor<>'00000000-0000-0000-0000-000000000000'::uuid and p_query is not null and length(p_query)<=2048 and p_filter in ('all','active','disabled') and p_page>=1 as valid
 ), visibility as materialized (
  select not exists(select 1 from unnest(array['public.accounts'::regclass,'public.cms_admins'::regclass,'cms_private.user_profiles'::regclass,'cms_private.profile_photo_attempts'::regclass,
   'cms_private.user_registration_intents'::regclass,'cms_private.account_registration_links'::regclass,'cms_private.admin_invitation_attempts'::regclass,'auth.users'::regclass]) table_id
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
  where exists(select 1 from authorized)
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
  union all select 1 from cms_private.account_registration_links l where exists(select 1 from authorized) and not exists(select 1 from base b where b.registration_id=l.registration_id and b.account_user_id is not distinct from l.account_user_id)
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

create function cms_private.coordinate_admin_user_edit(w jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text:=w->>'action';actor uuid:=(w->>'actorUserId')::uuid;target text:=w->>'targetId';
 op uuid:=(w->>'operationId')::uuid;expected integer:=(w->>'expectedVersion')::integer;
 p cms_private.user_profiles;a public.accounts;d jsonb;patch jsonb;first text;last text;new_role text;
 b jsonb;e cms_private.user_edit_photo_attempts;result jsonb;changed boolean:=false;names_changed boolean:=false;keys text[];prior jsonb;photo_request jsonb;continuation jsonb;
begin
 if jsonb_typeof(w) is distinct from 'object' or actor is null or actor='00000000-0000-0000-0000-000000000000'::uuid
  or target is null or target !~ '^(account|intent):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  or action is null or action not in ('read','save','remove-photo','photo-reserve','photo-finish') then raise exception 'Invalid edit' using errcode='22023';end if;
 keys:=case action when 'read' then array['action','targetId','actorUserId'] when 'save' then array['action','targetId','actorUserId','operationId','expectedVersion','patch']
 when 'remove-photo' then array['action','targetId','actorUserId','operationId','expectedVersion'] when 'photo-reserve' then array['action','targetId','actorUserId','operationId','expectedVersion','binding']
 else array['action','targetId','actorUserId','operationId','expectedVersion','binding','outcome'] end;
 if not(w ?& keys) or w-(keys||case when action='read' then array[]::text[] else array['expectedProfileId','requestedPhoto','continuation'] end)<>'{}'::jsonb then raise exception 'Unknown/missing fields' using errcode='22023';end if;
 if action='read' then
  d:=cms_private.admin_user_edit_detail(actor,target);
  if d->>'kind'='denied' then raise exception 'Administrator required' using errcode='42501';end if;
  if d->>'kind'='inconsistent' then raise exception 'Inconsistent target' using errcode='23514';end if;
  if d->>'kind' is distinct from 'detail' then raise exception 'Unknown target' using errcode='P0002';end if;
  return d;
 end if;
 if op is null or op='00000000-0000-0000-0000-000000000000'::uuid or expected is null or expected<1 or expected>=2147483647 then raise exception 'Invalid operation/version' using errcode='22023';end if;
 if current_setting('transaction_isolation')<>'read committed' or current_setting('transaction_read_only')<>'off' then raise exception 'Owned RC write required' using errcode='25000';end if;
 -- Exactly the management leading order; no nested transaction/independent commit.
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 perform 1 from public.cms_admins where user_id in (actor,split_part(target,':',2)::uuid) order by user_id for update nowait;
 perform 1 from public.accounts where user_id in (actor,split_part(target,':',2)::uuid) order by user_id for update nowait;
 if not exists(select 1 from public.accounts x join public.cms_admins m using(user_id) where x.user_id=actor and x.role='administrator' and x.status='active') then raise exception 'Current administrator required' using errcode='42501';end if;
 -- RN-10: intention is NOT an account. Resolve by canonical profile identity;
 -- a concurrent link changes identity/version and is a conflict, never retargeted.
 if target like 'intent:%' then
  select * into p from cms_private.user_profiles where registration_id=split_part(target,':',2)::uuid for update nowait;
  if not found then raise exception 'Unknown target' using errcode='P0002';end if;
  if p.account_user_id is not null then raise exception 'Intention linked concurrently' using errcode='40001';end if;
 else
  select * into a from public.accounts where user_id=split_part(target,':',2)::uuid;
  if not found then raise exception 'Unknown target' using errcode='P0002';end if;
  select * into p from cms_private.user_profiles where account_user_id=a.user_id for update nowait;
  if not found then raise exception 'Canonical profile missing' using errcode='23514';end if;
 end if;
 d:=cms_private.admin_user_edit_detail(actor,target);
 if d->>'kind' is distinct from 'detail' then raise exception 'Inconsistent projection' using errcode='23514';end if;
 if w ? 'expectedProfileId' and w->>'expectedProfileId' is distinct from p.profile_id::text then raise exception 'Profile identity changed' using errcode='40001';end if;
 if d#>>'{item,presentation,status}' not in ('active','disabled','pending_invitation') then raise exception 'Unsupported state' using errcode='22024';end if;
 if w ? 'requestedPhoto' and action<>'save' then raise exception 'Photo plan belongs to save' using errcode='22023';end if;
 if action in ('remove-photo','photo-reserve','photo-finish') and not(w ? 'continuation')
  and exists(select 1 from cms_private.user_edit_receipts where operation_id=op and command='save') then raise exception 'Save continuation required' using errcode='40001';end if;
 -- RN-11 continuation is evidence of this exact save, not current authority.
 -- Persistent authority was freshly checked above and CAS remains mandatory.
 if w ? 'continuation' then
  continuation:=w->'continuation';
  if action not in ('remove-photo','photo-reserve','photo-finish') or jsonb_typeof(continuation) is distinct from 'object'
   or not(continuation ?& array['saveOperationId','profileId','version']) or continuation-array['saveOperationId','profileId','version']<>'{}'::jsonb
   or continuation->>'saveOperationId' is distinct from op::text or continuation->>'profileId' is distinct from p.profile_id::text then raise exception 'Invalid continuation' using errcode='22023';end if;
  select input into prior from cms_private.user_edit_receipts where operation_id=op and command='save' and actor_user_id=actor and target_id=target
   and result->>'version'=continuation->>'version' and result->>'profileId'=continuation->>'profileId';
  if not found or prior->'requestedPhoto' is null or prior->>'expectedProfileId' is distinct from p.profile_id::text then raise exception 'Unproven save continuation' using errcode='40001';end if;
  photo_request:=prior->'requestedPhoto';
  if action='remove-photo' then
   if photo_request->>'kind' is distinct from 'remove' or expected::text is distinct from continuation->>'version' then raise exception 'Removal differs from original request' using errcode='40001';end if;
  else
   if photo_request->>'kind' is distinct from 'replace' or photo_request->>'mediaType' is distinct from w#>>'{binding,mediaType}'
    or photo_request->>'size' is distinct from w#>>'{binding,size}' or photo_request->>'sha256' is distinct from w#>>'{binding,sha256}'
    or w#>>'{binding,expectedVersion}' is distinct from continuation->>'version'
    or (action='photo-reserve' and expected::text is distinct from continuation->>'version') then raise exception 'Photo differs from original request' using errcode='40001';end if;
  end if;
 end if;
 if p.version<>expected then raise exception 'Stale version' using errcode='40001';end if;
 if exists(select 1 from cms_private.user_edit_receipts where operation_id=op and command=action) then raise exception 'Recorded operation; reconcile, no replay' using errcode='23505';end if;
 if action<>'photo-finish' and (d->>'pendingPhoto')::boolean then raise exception 'Photo reconciliation pending' using errcode='40001';end if;
 if action='save' then
  patch:=w->'patch';if jsonb_typeof(patch) is distinct from 'object' or patch-array['firstName','lastName','role','roleConfirmed']<>'{}'::jsonb
   or (patch ? 'role' and (patch->>'role' is null or patch->>'role' not in ('student','administrator') or patch->'roleConfirmed' is distinct from 'true'::jsonb))
   or (not(patch ? 'role') and patch ? 'roleConfirmed') then raise exception 'Invalid patch' using errcode='22023';end if;
  -- Validate the optional photo plan before ANY profile/role mutation. Bytes
  -- remain outside PostgreSQL; the validated immutable descriptor is durable.
  if w ? 'requestedPhoto' then
   photo_request:=w->'requestedPhoto';
   if w->>'expectedProfileId' is distinct from p.profile_id::text or jsonb_typeof(photo_request) is distinct from 'object' then raise exception 'Invalid photo plan' using errcode='22023';end if;
   if photo_request->>'kind'='remove' then
    if photo_request-array['kind']<>'{}'::jsonb then raise exception 'Invalid remove plan' using errcode='22023';end if;
   elsif photo_request->>'kind'='replace' then
    if not(photo_request ?& array['kind','mediaType','size','sha256']) or photo_request-array['kind','mediaType','size','sha256']<>'{}'::jsonb
     or jsonb_typeof(photo_request->'mediaType') is distinct from 'string' or jsonb_typeof(photo_request->'size') is distinct from 'number' or jsonb_typeof(photo_request->'sha256') is distinct from 'string'
     or photo_request->>'mediaType' not in ('image/png','image/jpeg') or (photo_request->>'size')::integer not between 1 and 2097152
     or photo_request->>'sha256' !~ '^[0-9a-f]{64}$' then raise exception 'Invalid replacement plan' using errcode='22023';end if;
   else raise exception 'Unknown photo plan' using errcode='22023';end if;
   if p.photo_state='reconciliation-required' then raise exception 'Photo requires reconciliation before combined save' using errcode='40001';end if;
  end if;
  if patch ? 'firstName' or patch ? 'lastName' then
   if not p.names_complete and not(patch ?& array['firstName','lastName']) then raise exception 'Supply explicit historical name parts' using errcode='22024';end if;
   if (patch ? 'firstName' and jsonb_typeof(patch->'firstName') is distinct from 'string') or (patch ? 'lastName' and jsonb_typeof(patch->'lastName') is distinct from 'string') then raise exception 'Invalid names' using errcode='22023';end if;
   first:=case when patch ? 'firstName' then patch->>'firstName' else p.first_name end;last:=case when patch ? 'lastName' then patch->>'lastName' else p.last_name end;
   if first is null or last is null or first='' or first<>btrim(first) or last<>btrim(last)
    or length(concat_ws(' ',first,nullif(last,'')))>200 or concat_ws(' ',first,nullif(last,'')) ~ '[[:cntrl:]]' then raise exception 'Invalid composed names' using errcode='22023';end if;
   names_changed:=not p.names_complete or (first,last) is distinct from (p.first_name,p.last_name);
  end if;
  new_role:=patch->>'role';
  if new_role is not null and new_role is distinct from d#>>'{item,presentation,role}' then
   if p.account_user_id is null or a.status<>'active' then raise exception 'Only active role transitions defined' using errcode='22024';end if;
   -- Reuse own-function/last-admin/membership rules and durable receipt unchanged.
   perform cms_private.manage_account_contained(op,actor,a.user_id,'change-role',new_role);changed:=true;
  end if;
  if names_changed then
   update cms_private.user_profiles set first_name=first,last_name=last,names_complete=true,version=version+1 where profile_id=p.profile_id;
   if p.account_user_id is not null then update public.accounts set display_name=concat_ws(' ',first,nullif(last,'')),updated_at=transaction_timestamp() where user_id=p.account_user_id;end if;
   changed:=true;
  end if;
 elsif action='remove-photo' then
  if p.photo_state='reconciliation-required' then raise exception 'Reconcile first' using errcode='40001';end if;
  changed:=p.photo_state<>'none';
  if changed then update cms_private.user_profiles set photo_state='none',photo_operation_id=null,version=version+1 where profile_id=p.profile_id;end if;
 elsif action='photo-reserve' then
  b:=w->'binding';
  if jsonb_typeof(b) is distinct from 'object' or not(b ?& array['operationId','profileId','expectedVersion','objectKey','mediaType','size','sha256']) or b-array['operationId','profileId','expectedVersion','objectKey','mediaType','size','sha256']<>'{}'::jsonb
   or b->>'operationId' is distinct from op::text or b->>'profileId' is distinct from p.profile_id::text or b->>'expectedVersion' is distinct from expected::text
   or b->>'mediaType' is null or b->>'mediaType' not in ('image/png','image/jpeg') or (b->>'size')::integer not between 1 and 2097152
   or b->>'sha256' is null or b->>'sha256' !~ '^[0-9a-f]{64}$'
   or b->>'objectKey' is distinct from 'profiles/'||p.profile_id::text||'/'||op::text||case when b->>'mediaType'='image/png' then '.png' else '.jpg' end then raise exception 'Invalid binding' using errcode='22023';end if;
  if b->>'size' is null or p.photo_state='reconciliation-required' then raise exception 'Unresolved prior photo' using errcode='40001';end if;
  insert into cms_private.user_edit_photo_attempts(operation_id,profile_id,actor_user_id,binding,previous_operation_id,reserved_version,state) values(op,p.profile_id,actor,b,p.photo_operation_id,p.version+1,'processing');
  update cms_private.user_profiles set version=version+1 where profile_id=p.profile_id;changed:=true;
 else
  select * into e from cms_private.user_edit_photo_attempts where operation_id=op for update nowait;
  if not found or e.profile_id is distinct from p.profile_id or e.actor_user_id is distinct from actor or e.reserved_version is distinct from expected
   or e.binding is distinct from w->'binding' or e.state is distinct from 'processing' or p.photo_operation_id is distinct from e.previous_operation_id
   or w->>'outcome' is null or w->>'outcome' not in ('stored','failed','uncertain') then raise exception 'Photo CAS conflict' using errcode='40001';end if;
  b:=e.binding;
  if w->>'outcome'='stored' then
   insert into cms_private.profile_photo_attempts(operation_id,profile_id,expected_version,actor_user_id,object_key,media_type,byte_size,sha256,state)
    values(op,p.profile_id,(b->>'expectedVersion')::integer,actor,b->>'objectKey',b->>'mediaType',(b->>'size')::integer,b->>'sha256','confirmed');
   update cms_private.user_profiles set photo_state='confirmed',photo_operation_id=op,version=version+1 where profile_id=p.profile_id;
  else update cms_private.user_profiles set version=version+1 where profile_id=p.profile_id;end if;
  update cms_private.user_edit_photo_attempts set state=case when w->>'outcome'='stored' then 'confirmed' else w->>'outcome' end where operation_id=op;
  changed:=true;
 end if;
 select * into p from cms_private.user_profiles where profile_id=p.profile_id;
 result:=jsonb_build_object('kind',case when changed then 'confirmed' else 'no-change' end,'operationId',op,'actorUserId',actor,'targetId',target,'profileId',p.profile_id,'version',p.version,'changed',changed);
 -- A single operation has separate durable reserve and finish receipts; no replay.
 insert into cms_private.user_edit_receipts(operation_id,actor_user_id,target_id,command,input,result) values(op,actor,target,action,w,result);
 return result;
end;$$;
revoke all on function cms_private.project_edited_name_after_link(),cms_private.guard_edit_profile_history(),cms_private.invalidate_edit_version(),cms_private.guard_edit_photo_history(),cms_private.admin_user_edit_detail(uuid,text),cms_private.coordinate_admin_user_edit(jsonb) from public,anon,authenticated,service_role;
do $acl$
declare r record;owner_id oid;
begin
 select nspowner into owner_id from pg_namespace where nspname='cms_private';
 for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop
  execute format('revoke all on cms_private.user_edit_receipts,cms_private.user_edit_photo_attempts from %I',r.rolname);
  execute format('revoke all on function cms_private.project_edited_name_after_link(),cms_private.guard_edit_profile_history(),cms_private.invalidate_edit_version(),cms_private.guard_edit_photo_history(),cms_private.admin_user_edit_detail(uuid,text),cms_private.coordinate_admin_user_edit(jsonb) from %I',r.rolname);
 end loop;
 if exists(select 1 from pg_class c,lateral aclexplode(c.relacl) x where c.oid in ('cms_private.user_edit_receipts'::regclass,'cms_private.user_edit_photo_attempts'::regclass) and x.grantee<>owner_id)
 or exists(select 1 from pg_proc p,lateral aclexplode(p.proacl) x where p.oid in ('cms_private.project_edited_name_after_link()'::regprocedure,'cms_private.guard_edit_profile_history()'::regprocedure,'cms_private.invalidate_edit_version()'::regprocedure,'cms_private.guard_edit_photo_history()'::regprocedure,'cms_private.admin_user_edit_detail(uuid,text)'::regprocedure,'cms_private.coordinate_admin_user_edit(jsonb)'::regprocedure) and x.grantee<>owner_id) then raise exception 'Unexpected ACL';end if;
end;$acl$;
commit;
