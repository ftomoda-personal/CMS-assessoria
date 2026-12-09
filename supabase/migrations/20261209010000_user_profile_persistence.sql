-- SOURCE ONLY / UNAPPLIED. Requires account registration, invitation and activation.
begin;
do $gate$
declare owner_id oid;r record;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 if owner_id<>current_user::regrole then raise exception 'Qualified existing owner required';end if;
 for r in select * from pg_class where oid in ('public.accounts'::regclass,'public.cms_admins'::regclass,'cms_private.user_registration_intents'::regclass,'cms_private.account_registration_links'::regclass) loop
  if r.relowner<>owner_id or not r.relrowsecurity or r.relforcerowsecurity then raise exception 'Unexpected owner/RLS';end if;
 end loop;
 for r in with recursive reachable(oid) as (
  select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\'
  union select m.roleid from pg_auth_members m join reachable x on m.member=x.oid
 ) select p.* from pg_roles p join reachable x on x.oid=p.oid loop
  if r.oid=owner_id or r.rolsuper or r.rolcreaterole or has_schema_privilege(r.oid,'cms_private','CREATE') then raise exception 'Untrusted owner reachability';end if;
 end loop;
end;
$gate$;
-- Immutable ORIGINAL name parts, not a second mutable current profile.
-- Historical NULL/NULL means unknown; a complete optional surname is ''.
alter table cms_private.user_registration_intents add column first_name text,add column last_name text,
 add constraint registration_name_parts check((first_name is null and last_name is null)
 or (first_name is not null and last_name is not null and first_name=btrim(first_name) and first_name<>'' and last_name=btrim(last_name)
  and display_name=concat_ws(' ',first_name,nullif(last_name,''))));
create table cms_private.user_profiles (
 profile_id uuid primary key default pg_catalog.gen_random_uuid(),
 registration_id uuid unique references cms_private.user_registration_intents(registration_id),
 account_user_id uuid unique references public.accounts(user_id) on delete set null,
 version integer not null default 1 check(version>0),
 first_name text,last_name text,
 legacy_display_name text not null,
 names_complete boolean not null,
 photo_state text not null check(photo_state in ('none','requested','confirmed','reconciliation-required')),
 photo_operation_id uuid,
 created_at timestamptz not null default transaction_timestamp(),
 check((not names_complete and first_name is null and last_name is null)
  or (names_complete and first_name is not null and first_name=btrim(first_name) and first_name<>'' and last_name is not null and last_name=btrim(last_name)
   and length(concat_ws(' ',first_name,nullif(last_name,'')))<=200 and concat_ws(' ',first_name,nullif(last_name,'')) !~ '[[:cntrl:]]')),
 check((photo_state='confirmed')=(photo_operation_id is not null))
);
create table cms_private.profile_photo_attempts (
 operation_id uuid primary key check(operation_id<>'00000000-0000-0000-0000-000000000000'::uuid),
 profile_id uuid not null references cms_private.user_profiles(profile_id),
 expected_version integer not null check(expected_version>0),
 actor_user_id uuid not null,
 object_key text not null unique,
 media_type text not null check(media_type in ('image/png','image/jpeg')),
 byte_size integer not null check(byte_size between 1 and 2097152),
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 state text not null check(state in ('processing','confirmed','failed','uncertain')),
 created_at timestamptz not null default transaction_timestamp(),
 unique(operation_id,profile_id),
 check(object_key='profiles/'||profile_id::text||'/'||operation_id::text||case when media_type='image/png' then '.png' else '.jpg' end)
);
create unique index profile_one_uncertain_photo on cms_private.profile_photo_attempts(profile_id) where state in ('processing','uncertain');
alter table cms_private.user_profiles add constraint profile_photo_owner foreign key(photo_operation_id,profile_id) references cms_private.profile_photo_attempts(operation_id,profile_id);
alter table cms_private.user_profiles enable row level security;
alter table cms_private.profile_photo_attempts enable row level security;
revoke all on cms_private.user_profiles,cms_private.profile_photo_attempts from public,anon,authenticated,service_role;

-- Explicit NON-SPECULATIVE migration: retain display name, unknown parts remain
-- NULL. A historical photo request is NOT an uploaded object acknowledgement.
insert into cms_private.user_profiles(registration_id,account_user_id,first_name,last_name,legacy_display_name,names_complete,photo_state)
 select i.registration_id,l.account_user_id,null,null,i.display_name,false,case when i.photo_requested then 'reconciliation-required' else 'none' end
 from cms_private.user_registration_intents i left join cms_private.account_registration_links l using(registration_id);
insert into cms_private.user_profiles(account_user_id,first_name,last_name,legacy_display_name,names_complete,photo_state)
 select a.user_id,null,null,a.display_name,false,'none' from public.accounts a
 where not exists(select 1 from cms_private.user_profiles p where p.account_user_id=a.user_id);

create function cms_private.initialize_registration_profile() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 insert into cms_private.user_profiles(registration_id,first_name,last_name,legacy_display_name,names_complete,photo_state)
  values(new.registration_id,new.first_name,new.last_name,new.display_name,new.first_name is not null,
   case when not new.photo_requested then 'none' when new.first_name is not null then 'requested' else 'reconciliation-required' end);
 return new;
end;
$$;
create trigger registration_profile_created after insert on cms_private.user_registration_intents for each row execute function cms_private.initialize_registration_profile();
create function cms_private.follow_registration_account_link() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 update cms_private.user_profiles set account_user_id=new.account_user_id,version=version+1 where registration_id=new.registration_id;
 if not found then raise exception 'Canonical profile missing' using errcode='23514';end if;
 return new;
end;
$$;
create trigger registration_profile_linked after insert or update of account_user_id on cms_private.account_registration_links
 for each row execute function cms_private.follow_registration_account_link();
create function cms_private.preserve_profile_history() returns trigger
language plpgsql security invoker set search_path='' as $$
begin raise exception 'Profile history preserved' using errcode='42501';end;
$$;
create trigger profiles_preserved before delete or truncate on cms_private.user_profiles for each statement execute function cms_private.preserve_profile_history();
create trigger photo_attempts_preserved before delete or truncate on cms_private.profile_photo_attempts for each statement execute function cms_private.preserve_profile_history();
create function cms_private.guard_profile_photo_attempt() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if (new.operation_id,new.profile_id,new.expected_version,new.actor_user_id,new.object_key,new.media_type,new.byte_size,new.sha256,new.created_at)
  is distinct from (old.operation_id,old.profile_id,old.expected_version,old.actor_user_id,old.object_key,old.media_type,old.byte_size,old.sha256,old.created_at)
  or old.state<>'processing' or new.state not in ('confirmed','failed','uncertain') then raise exception 'Immutable photo binding or terminal state' using errcode='23514';end if;
 return new;
end;
$$;
create trigger photo_binding_preserved before update on cms_private.profile_photo_attempts for each row execute function cms_private.guard_profile_photo_attempt();

-- New name-preserving overload. Historical six-argument function is unchanged,
-- remains private and produces explicitly incomplete profiles if used by owner.
create function cms_private.reserve_user_registration(
 p_registration uuid,p_actor uuid,p_email text,p_name text,p_role text,p_photo boolean,p_first text,p_last text
) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare k text; decision text:='accepted'; legacy_conflict boolean:=false; inserted_id uuid;
begin
 if p_first is null or p_last is null or p_first<>btrim(p_first) or p_first='' or p_last<>btrim(p_last)
  or p_name is distinct from concat_ws(' ',p_first,nullif(p_last,'')) then raise exception 'Invalid separate names' using errcode='22023';end if;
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
   insert into cms_private.user_registration_intents(registration_id,actor_user_id,email,display_name,intended_role,photo_requested,first_name,last_name)
    values(p_registration,p_actor,p_email,p_name,p_role,p_photo,p_first,p_last) on conflict(email_key) do nothing returning registration_id into inserted_id;
   if inserted_id is null then decision:='duplicate-email';end if;
  end if;
 end if;
 return jsonb_build_object('registration_id',p_registration,'actor_user_id',p_actor,'email',p_email,'email_key',k,
  'display_name',p_name,'role',p_role,'photo_requested',p_photo,'status','pending_invitation','version',1,'decision',decision,'first_name',p_first,'last_name',p_last,
  'profile_id',case when decision='accepted' then (select profile_id from cms_private.user_profiles where registration_id=p_registration) else null end);
end;
$$;
create function cms_private.coordinate_user_profile(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text;actor uuid;pid uuid;b jsonb;o cms_private.profile_photo_attempts;
 profile cms_private.user_profiles;photo cms_private.profile_photo_attempts;expected text[];operation uuid;outcome text;
begin
 action:=p->>'action';expected:=case action when 'inspect' then array['action','profileId','actorUserId'] when 'reserve' then array['action','profileId','actorUserId','binding'] when 'finish' then array['action','profileId','actorUserId','binding','outcome'] else null end;
 if jsonb_typeof(p) is distinct from 'object' or expected is null or not(p ?& expected) or p-expected<>'{}'::jsonb then raise exception 'Invalid profile command' using errcode='22023';end if;
 actor:=(p->>'actorUserId')::uuid;pid:=(p->>'profileId')::uuid;
 if actor is null or pid is null then raise exception 'Invalid actor/profile' using errcode='22023';end if;
 if current_setting('transaction_isolation')<>'read committed' or current_setting('transaction_read_only')<>'off' then raise exception 'Owned READ COMMITTED write required' using errcode='25000';end if;
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 perform 1 from public.cms_admins where user_id=actor for update nowait;
 perform 1 from public.accounts where user_id=actor for update nowait;
 if not exists(select 1 from public.accounts a join public.cms_admins m using(user_id) where a.user_id=actor and a.role='administrator' and a.status='active') then raise exception 'Current administrator required' using errcode='42501';end if;
 -- Same leading locks as linking/activation. Entity ID, never email, identifies profile.
 select * into profile from cms_private.user_profiles where profile_id=pid for update nowait;
 if not found then raise exception 'Unknown profile' using errcode='P0002';end if;
 select * into o from cms_private.profile_photo_attempts where profile_id=pid order by created_at desc,operation_id desc limit 1 for update nowait;
 if action<>'inspect' then
  if (profile.registration_id is null and profile.account_user_id is null)
   or exists(select 1 from cms_private.account_registration_links l where l.registration_id=profile.registration_id and l.account_user_id is null) then raise exception 'Historical tombstone cannot mutate photo' using errcode='23514';end if;
  b:=p->'binding';
  if jsonb_typeof(b) is distinct from 'object' or not(b ?& array['operationId','profileId','expectedVersion','objectKey','mediaType','size','sha256'])
   or b-array['operationId','profileId','expectedVersion','objectKey','mediaType','size','sha256']<>'{}'::jsonb
   or (b->>'profileId')::uuid is distinct from pid then raise exception 'Invalid binding' using errcode='22023';end if;
  operation:=(b->>'operationId')::uuid;
  if action='reserve' then
   if profile.version is distinct from (b->>'expectedVersion')::integer or profile.photo_state='confirmed'
    or exists(select 1 from cms_private.profile_photo_attempts where profile_id=pid and state<>'failed') then raise exception 'Photo requires reconciliation/explicit replacement' using errcode='23514';end if;
   insert into cms_private.profile_photo_attempts(operation_id,profile_id,expected_version,actor_user_id,object_key,media_type,byte_size,sha256,state)
    values(operation,pid,profile.version,actor,b->>'objectKey',b->>'mediaType',(b->>'size')::integer,b->>'sha256','processing') returning * into o;
   update cms_private.user_profiles set photo_state='reconciliation-required',version=version+1 where profile_id=pid returning * into profile;
  else
   select * into o from cms_private.profile_photo_attempts where operation_id=operation and profile_id=pid for update nowait;
   outcome:=p->>'outcome';
   if not found or o.state<>'processing' or o.actor_user_id<>actor or outcome is null or outcome not in ('stored','failed','uncertain')
    or o.expected_version is distinct from (b->>'expectedVersion')::integer or profile.version<>o.expected_version+1
    or (o.object_key,o.media_type,o.byte_size,o.sha256) is distinct from (b->>'objectKey',b->>'mediaType',(b->>'size')::integer,b->>'sha256') then raise exception 'Stale or incompatible photo result' using errcode='23514';end if;
   -- stored is a trusted private adapter acknowledgement, NOT object existence proof from SQL.
   update cms_private.profile_photo_attempts set state=case when outcome='stored' then 'confirmed' else outcome end where operation_id=operation returning * into o;
   update cms_private.user_profiles set photo_state=case when outcome='stored' then 'confirmed' else 'reconciliation-required' end,
    photo_operation_id=case when outcome='stored' then operation else null end,version=version+1 where profile_id=pid returning * into profile;
  end if;
 end if;
 if profile.photo_operation_id is not null then
  select * into photo from cms_private.profile_photo_attempts where operation_id=profile.photo_operation_id and profile_id=pid and state='confirmed';
  if not found then raise exception 'Inconsistent canonical photo' using errcode='23514';end if;
  o:=photo;
 end if;
 return jsonb_build_object('action',action,'actorUserId',actor,
  'profile',jsonb_build_object('profileId',profile.profile_id,'registrationId',profile.registration_id,'accountUserId',profile.account_user_id,'version',profile.version,
   'firstName',profile.first_name,'lastName',profile.last_name,'legacyDisplayName',profile.legacy_display_name,'namesComplete',profile.names_complete,'photoState',profile.photo_state,
   'photo',case when photo.operation_id is null then null else jsonb_build_object('container','cms-profile-private','profileId',pid,'operationId',photo.operation_id,'expectedVersion',photo.expected_version,'objectKey',photo.object_key,'mediaType',photo.media_type,'size',photo.byte_size,'sha256',photo.sha256) end),
  'operation',case when o.operation_id is null then null else jsonb_build_object('state',o.state,'binding',jsonb_build_object('profileId',pid,'operationId',o.operation_id,'expectedVersion',o.expected_version,'objectKey',o.object_key,'mediaType',o.media_type,'size',o.byte_size,'sha256',o.sha256)) end);
end;
$$;
revoke all on function cms_private.initialize_registration_profile(),cms_private.follow_registration_account_link(),cms_private.preserve_profile_history(),cms_private.guard_profile_photo_attempt(),cms_private.reserve_user_registration(uuid,uuid,text,text,text,boolean,text,text),cms_private.coordinate_user_profile(jsonb) from public,anon,authenticated,service_role;
do $acl$
declare r record;owner_id oid;
begin
 select nspowner into owner_id from pg_namespace where nspname='cms_private';
 for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop
  execute format('revoke all on cms_private.user_profiles,cms_private.profile_photo_attempts from %I',r.rolname);
  execute format('revoke all on function cms_private.initialize_registration_profile(),cms_private.follow_registration_account_link(),cms_private.preserve_profile_history(),cms_private.guard_profile_photo_attempt(),cms_private.reserve_user_registration(uuid,uuid,text,text,text,boolean,text,text),cms_private.coordinate_user_profile(jsonb) from %I',r.rolname);
 end loop;
 if exists(select 1 from pg_class c,lateral aclexplode(c.relacl) x where c.oid in ('cms_private.user_profiles'::regclass,'cms_private.profile_photo_attempts'::regclass) and x.grantee<>owner_id)
 or exists(select 1 from pg_proc f,lateral aclexplode(f.proacl) x where f.oid in ('cms_private.initialize_registration_profile()'::regprocedure,'cms_private.follow_registration_account_link()'::regprocedure,'cms_private.preserve_profile_history()'::regprocedure,'cms_private.guard_profile_photo_attempt()'::regprocedure,'cms_private.reserve_user_registration(uuid,uuid,text,text,text,boolean,text,text)'::regprocedure,'cms_private.coordinate_user_profile(jsonb)'::regprocedure) and x.grantee<>owner_id) then raise exception 'Unexpected new-object default privileges';end if;
end;
$acl$;
commit;
