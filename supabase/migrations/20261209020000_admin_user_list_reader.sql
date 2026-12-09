-- SOURCE ONLY / UNAPPLIED. Read-only private projection, no operational grants.
-- Requires profile persistence and existing qualified pt-BR ICU collation/UTF8.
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
create function cms_private.normalize_user_list_text(v text) returns text
language sql immutable strict parallel safe set search_path='' as $$
 select pg_catalog.lower(pg_catalog.regexp_replace(normalize(v,NFD),U&'[\0300-\036f]','','g') collate pg_catalog."pt-BR-x-icu");
$$;
-- STABLE single SQL statement: actor, integrity, suppression, search, counts and
-- page share one snapshot. Auth read is id/email only, joined by known account ID.
create function cms_private.read_admin_user_list(p_actor uuid,p_query text,p_filter text,p_page integer) returns jsonb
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
   or (b.photo_state='none' and b.pending_photo_state is not null)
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
revoke all on function cms_private.normalize_user_list_text(text),cms_private.read_admin_user_list(uuid,text,text,integer) from public,anon,authenticated,service_role;
do $acl$
declare r record;owner_id oid;
begin
 select nspowner into owner_id from pg_namespace where nspname='cms_private';
 for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop
  execute format('revoke all on function cms_private.normalize_user_list_text(text),cms_private.read_admin_user_list(uuid,text,text,integer) from %I',r.rolname);
 end loop;
 if exists(select 1 from pg_proc p,lateral aclexplode(p.proacl) x where p.oid in ('cms_private.normalize_user_list_text(text)'::regprocedure,'cms_private.read_admin_user_list(uuid,text,text,integer)'::regprocedure) and x.grantee<>owner_id) then raise exception 'Unexpected function default ACL';end if;
end;
$acl$;
commit;
