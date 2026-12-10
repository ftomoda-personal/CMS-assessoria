-- CONTAINED / UNAPPLIED. Increment 01 only. No Auth effects or runtime grants.
-- Apply only after lifecycle and qualified owner/visibility; fails atomically on
-- ambiguity. user_profiles.profile_id IS the canonical registration cycle ID.
begin;
lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
lock table cms_private.user_registration_intents,cms_private.account_registration_links,
 cms_private.user_profiles,cms_private.user_lifecycle_terminals in share row exclusive mode nowait;
do $gate$
declare owner_id oid;r record;legacy boolean;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 if owner_id<>current_user::regrole then raise exception 'Qualified common owner required';end if;
 for r in select * from pg_class where oid in ('public.accounts'::regclass,'public.cms_admins'::regclass,
  'cms_private.user_profiles'::regclass,'cms_private.user_registration_intents'::regclass,
  'cms_private.account_registration_links'::regclass,'cms_private.user_lifecycle_terminals'::regclass) loop
  if r.relowner<>owner_id or not r.relrowsecurity or r.relforcerowsecurity or row_security_active(r.oid) then raise exception 'Qualified full owner/RLS visibility required';end if;
 end loop;
 if exists(select 1 from pg_policy where polrelid='public.accounts'::regclass)
  or row_security_active('auth.users'::regclass) or not has_column_privilege(current_user,'auth.users','id','SELECT')
  or not has_column_privilege(current_user,'auth.users','email','SELECT') then raise exception 'Private complete visibility required';end if;
 for r in with recursive reachable(oid) as (
  select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\'
  union select m.roleid from pg_auth_members m join reachable x on m.member=x.oid
 ) select p.* from pg_roles p join reachable x on x.oid=p.oid loop
  if r.oid=owner_id or r.rolsuper or r.rolcreaterole or has_schema_privilege(r.oid,'cms_private','CREATE') then raise exception 'Untrusted owner reachability';end if;
 end loop;
 -- No guessed mapping of legacy operations to cycles by email. Existing rows
 -- require explicit reconciliation outside this increment; do not rewrite them.
 if to_regclass('cms_private.student_provisioning_operations') is not null then
  if row_security_active(to_regclass('cms_private.student_provisioning_operations')) then raise exception 'Legacy visibility unavailable';end if;
  execute 'lock table cms_private.student_provisioning_operations in share row exclusive mode nowait';
  execute 'select exists(select 1 from cms_private.student_provisioning_operations)' into legacy;
  if legacy then raise exception 'Legacy history requires explicit reconciliation before cycle backfill';end if;
 end if;
end;$gate$;

-- Reject an invalid historical identifier instead of inventing a replacement.
alter table cms_private.user_profiles add constraint registration_cycle_id_nonzero
 check(profile_id<>'00000000-0000-0000-0000-000000000000'::uuid);

-- One existing profile = one cycle, before AND after linking. No duplicated
-- mutable entity, no Auth UUID substitution and no inference from equal emails.
create view cms_private.registration_cycles with (security_barrier=true) as
 select p.profile_id as cycle_id,p.registration_id,p.account_user_id,u.id as auth_subject_id,p.version,
  coalesce(i.email,u.email) as email,
  translate(coalesce(i.email,u.email),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C" as email_key,
  coalesce(a.status,'pending_invitation') as status,t.state as terminal_state,
  coalesce(
   (p.registration_id is not null or p.account_user_id is not null)
   and (p.account_user_id is null or p.account_user_id<>'00000000-0000-0000-0000-000000000000'::uuid)
   and (p.registration_id is null or i.registration_id is not null)
   and (p.account_user_id is null or (a.user_id is not null and u.id is not null and u.email is not null))
   and (p.registration_id is null or p.account_user_id is null or
    (l.registration_id=i.registration_id and l.account_user_id=a.user_id and l.auth_user_id=a.user_id
     and i.email=u.email))
   and (l.registration_id is null or (p.account_user_id is not null and l.account_user_id=p.account_user_id))
   and (a.user_id is null or (a.status='active' and exists(select 1 from public.cms_admins m where m.user_id=a.user_id)=(a.role='administrator'))
    or (a.status<>'active' and not exists(select 1 from public.cms_admins m where m.user_id=a.user_id)))
   and (t.profile_id is null or (coalesce(a.status,'pending_invitation') in ('disabled','pending_invitation')
    and not exists(select 1 from public.cms_admins m where m.user_id=p.account_user_id))),false) as consistent
 from cms_private.user_profiles p
 left join cms_private.user_registration_intents i using(registration_id)
 left join cms_private.account_registration_links l using(registration_id)
 left join public.accounts a on a.user_id=p.account_user_id
 left join auth.users u on u.id=a.user_id
 left join cms_private.user_lifecycle_terminals t using(profile_id);

create table cms_private.registration_email_ownership (
 cycle_id uuid primary key references cms_private.user_profiles(profile_id),
 email_key text collate "C" not null check(length(email_key) between 3 and 254
  and email_key=translate(email_key,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz')
  and email_key ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' and email_key !~ '[[:cntrl:]]'),
 version integer not null default 1 check(version in (1,2)),
 released boolean not null default false,
 terminal_operation_id uuid unique references cms_private.user_lifecycle_terminals(operation_id),
 check((not released and version=1 and terminal_operation_id is null)
  or (released and version=2 and terminal_operation_id is not null))
);
-- Replaces GLOBAL intent-email uniqueness with cross-source LIVE-cycle uniqueness.
create unique index registration_email_one_live_owner on cms_private.registration_email_ownership(email_key) where not released;
alter table cms_private.registration_email_ownership enable row level security;
revoke all on cms_private.registration_email_ownership,cms_private.registration_cycles from public,anon,authenticated,service_role;

create function cms_private.assert_registration_cycle_catalog() returns void
language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select 1 from unnest(array['public.accounts'::regclass,'public.cms_admins'::regclass,'auth.users'::regclass,
  'cms_private.user_profiles'::regclass,'cms_private.user_registration_intents'::regclass,
  'cms_private.account_registration_links'::regclass,'cms_private.user_lifecycle_terminals'::regclass,
  'cms_private.registration_email_ownership'::regclass]) x where row_security_active(x)) then raise exception 'Cycle visibility unavailable' using errcode='55000';end if;
 if exists(select 1 from cms_private.registration_cycles where not consistent or email_key is null)
  or exists(select 1 from public.accounts a where not exists(select 1 from cms_private.user_profiles p where p.account_user_id=a.user_id))
  or exists(select 1 from cms_private.user_registration_intents i where not exists(select 1 from cms_private.user_profiles p where p.registration_id=i.registration_id))
  or exists(select 1 from cms_private.account_registration_links l where not exists(select 1 from cms_private.user_profiles p where p.registration_id=l.registration_id and p.account_user_id=l.account_user_id))
  or exists(select 1 from public.cms_admins m where not exists(select 1 from public.accounts a where a.user_id=m.user_id and a.status='active' and a.role='administrator')) then
  raise exception 'Ambiguous/orphan cycle; no guessed backfill' using errcode='23514';end if;
end;$$;
-- Validate BEFORE any uniqueness replacement. Bad historical overlaps abort the
-- whole migration, leaving previous constraints/data untouched.
select cms_private.assert_registration_cycle_catalog();
insert into cms_private.registration_email_ownership(cycle_id,email_key,released,version,terminal_operation_id)
 select c.cycle_id,c.email_key,t.profile_id is not null,case when t.profile_id is null then 1 else 2 end,t.operation_id
 from cms_private.registration_cycles c left join cms_private.user_lifecycle_terminals t on t.profile_id=c.cycle_id;

-- No PK, Auth FK, link uniqueness or history correlation is removed. This exact
-- constraint is safe to replace only AFTER the cross-source backfill succeeded.
alter table cms_private.user_registration_intents drop constraint user_registration_intents_email_key_key;
create index registration_intent_email_history on cms_private.user_registration_intents(email_key);

create function cms_private.guard_cycle_profile_identity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.profile_id is distinct from old.profile_id or new.registration_id is distinct from old.registration_id
  or new.created_at is distinct from old.created_at
  or (new.account_user_id is distinct from old.account_user_id and
   (old.account_user_id is not null or new.account_user_id is null or not exists(
    select 1 from cms_private.account_registration_links l where l.registration_id=old.registration_id
     and l.account_user_id=new.account_user_id and l.auth_user_id=new.account_user_id))) then
  raise exception 'Immutable cycle identity; only canonical linking allowed' using errcode='23514';end if;
 return new;
end;$$;
create trigger cycle_identity_preserved before update on cms_private.user_profiles for each row execute function cms_private.guard_cycle_profile_identity();

create function cms_private.guard_cycle_email_ownership() returns trigger
language plpgsql security definer set search_path='' as $$
declare c record;t cms_private.user_lifecycle_terminals;
begin
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 if TG_OP in ('DELETE','TRUNCATE') then raise exception 'Email ownership history preserved' using errcode='42501';end if;
 select * into strict c from cms_private.registration_cycles where cycle_id=new.cycle_id;
 if c.email_key is distinct from new.email_key then raise exception 'Cycle email mismatch' using errcode='23514';end if;
 if TG_OP='INSERT' then
  if not c.consistent or new.released or new.version<>1 or new.terminal_operation_id is not null or c.terminal_state is not null then raise exception 'Inconsistent/noninitial claim' using errcode='23514';end if;
 else
  select * into t from cms_private.user_lifecycle_terminals where profile_id=old.cycle_id;
  if (new.cycle_id,new.email_key) is distinct from (old.cycle_id,old.email_key) or old.released or not new.released
   or new.version<>old.version+1 or t.operation_id is null or new.terminal_operation_id is distinct from t.operation_id then
   raise exception 'Only atomic terminal release permitted' using errcode='23514';end if;
 end if;
 return new;
end;$$;
create trigger cycle_email_guard before insert or update or delete on cms_private.registration_email_ownership for each row execute function cms_private.guard_cycle_email_ownership();
create trigger cycle_email_no_truncate before truncate on cms_private.registration_email_ownership for each statement execute function cms_private.guard_cycle_email_ownership();

create function cms_private.claim_registration_cycle_email() returns trigger
language plpgsql security definer set search_path='' as $$
declare k text;
begin
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 select email_key into strict k from cms_private.registration_cycles where cycle_id=new.profile_id;
 insert into cms_private.registration_email_ownership(cycle_id,email_key) values(new.profile_id,k);
 return new;
end;$$;
create trigger cycle_email_claimed after insert on cms_private.user_profiles for each row execute function cms_private.claim_registration_cycle_email();

create function cms_private.release_registration_cycle_email() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 update cms_private.registration_email_ownership set released=true,version=version+1,terminal_operation_id=new.operation_id
  where cycle_id=new.profile_id and not released and version=1;
 if not found then raise exception 'Missing/stale email ownership' using errcode='40001';end if;
 return new;
end;$$;
create trigger cycle_email_released after insert on cms_private.user_lifecycle_terminals for each row execute function cms_private.release_registration_cycle_email();

-- All ordinary source writers are checked at transaction completion. Account
-- insertion preceding canonical link is valid inside the transaction, but may
-- NOT commit without its profile/cycle. Unsupported old create paths fail closed.
create function cms_private.check_registration_cycle_commit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 perform cms_private.assert_registration_cycle_catalog();
 if exists(select 1 from cms_private.registration_cycles c left join cms_private.registration_email_ownership o using(cycle_id)
  where o.cycle_id is null or o.email_key is distinct from c.email_key or o.released is distinct from (c.terminal_state is not null)
   or (o.released and not exists(select 1 from cms_private.user_lifecycle_terminals t where t.profile_id=c.cycle_id and t.operation_id=o.terminal_operation_id))) then
  raise exception 'Cycle/ownership inconsistency at COMMIT' using errcode='23514';end if;
 return null;
end;$$;
do $deferred$
declare name text;
begin
 foreach name in array array['public.accounts','public.cms_admins','cms_private.user_profiles','cms_private.user_registration_intents',
  'cms_private.account_registration_links','cms_private.user_lifecycle_terminals','cms_private.registration_email_ownership'] loop
  execute format('create constraint trigger cycle_commit_consistency after insert or update or delete on %s deferrable initially deferred for each row execute function cms_private.check_registration_cycle_commit()',name);
 end loop;
end;$deferred$;

-- Auth catalog ownership is deliberately NOT assumed and no Auth trigger/grant
-- is installed. Read/command assertions detect email drift fail closed. Identity
-- changes for linked accounts also cannot commit through these CMS sources.
create function cms_private.account_cycle_is_consistent(p_actor uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 perform cms_private.assert_registration_cycle_ownership();
 if exists(select 1 from cms_private.registration_cycles c left join cms_private.registration_email_ownership o using(cycle_id)
  where c.account_user_id=p_actor and (o.cycle_id is null or o.email_key is distinct from c.email_key or o.released is distinct from (c.terminal_state is not null))) then
  raise exception 'Account cycle ownership unavailable' using errcode='55000';end if;
 return true;
end;$$;

create function cms_private.assert_registration_cycle_ownership() returns void
language plpgsql stable security definer set search_path='' as $$
begin
 perform cms_private.assert_registration_cycle_catalog();
 if exists(select 1 from cms_private.registration_cycles c left join cms_private.registration_email_ownership o using(cycle_id)
  where o.cycle_id is null or o.email_key is distinct from c.email_key or o.released is distinct from (c.terminal_state is not null)) then
  raise exception 'Cycle ownership unavailable' using errcode='55000';end if;
end;$$;

-- Shared classifier: reconcile ALL sources, never choose first intention or
-- account by email. The row set includes source keys separately to expose drift.
create function cms_private.classify_registration_cycle_email(k text) returns text
language plpgsql stable security definer set search_path='' as $$
declare live_count bigint;history_count bigint;legacy boolean;
begin
 perform cms_private.assert_registration_cycle_catalog();
 if k is null or k<>translate(k,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') or length(k)>254
  or k !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or k ~ '[[:cntrl:]]' then raise exception 'Invalid email key' using errcode='22023';end if;
 if to_regclass('cms_private.student_provisioning_operations') is not null then
  if row_security_active(to_regclass('cms_private.student_provisioning_operations')) then raise exception 'Legacy visibility unavailable' using errcode='55000';end if;
  execute 'select exists(select 1 from cms_private.student_provisioning_operations where email_conflict_key=$1 collate "C")' into legacy using k;
  if legacy then return 'inconsistent';end if;
 end if;
 if exists(select 1 from cms_private.registration_cycles c left join cms_private.registration_email_ownership o using(cycle_id)
  where o.cycle_id is null or o.email_key is distinct from c.email_key or o.released is distinct from (c.terminal_state is not null)) then return 'inconsistent';end if;
 select count(*) filter(where terminal_state is null),count(*) filter(where terminal_state is not null)
  into live_count,history_count from cms_private.registration_cycles where email_key=k collate "C";
 if live_count>1 then return 'inconsistent';end if;
 if live_count=1 then return 'nonterminal';end if;
 if history_count>0 then return 'terminal';end if;
 if exists(select 1 from auth.users u where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C") then return 'auth-unreconciled';end if;
 return 'unreserved';
end;$$;

-- Full private snapshot allows the TS boundary to reject contradictory or
-- truncated classification proofs; only minimal assessment is returned outward.
create function cms_private.registration_cycle_email_snapshot(k text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare legacy boolean:=false;
begin
 perform cms_private.assert_registration_cycle_catalog();
 if to_regclass('cms_private.student_provisioning_operations') is not null then
  if row_security_active(to_regclass('cms_private.student_provisioning_operations')) then raise exception 'Legacy visibility unavailable' using errcode='55000';end if;
  execute 'select exists(select 1 from cms_private.student_provisioning_operations where email_conflict_key=$1 collate "C")' into legacy using k;
 end if;
 return jsonb_build_object('emailKey',k,'complete',true,'legacyConflict',legacy,
  'authSubjects',(select coalesce(jsonb_agg(u.id order by u.id),'[]'::jsonb) from auth.users u where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C"),
  'cycles',(select coalesce(jsonb_agg(jsonb_build_object('cycleId',c.cycle_id,'registrationId',c.registration_id,
   'accountUserId',c.account_user_id,'authSubjectId',c.auth_subject_id,'emailKey',c.email_key,'status',c.status,
   'terminalState',c.terminal_state,'consistent',c.consistent,'ownership',case when o.cycle_id is null then null
    else jsonb_build_object('released',o.released,'version',o.version) end) order by c.cycle_id),'[]'::jsonb)
   from cms_private.registration_cycles c left join cms_private.registration_email_ownership o using(cycle_id) where c.email_key=k collate "C"));
end;$$;

-- Retire new legacy reservations, rather than claim bidirectional compatibility
-- for an unqualified external-effects protocol. Existing nonempty ledger aborted
-- above. Installing/replacing a legacy artifact later requires a separate review.
create function cms_private.reject_legacy_cycle_writer() returns trigger
language plpgsql security definer set search_path='' as $$
begin raise exception 'Legacy provisioning suspended; use qualified cycle protocol' using errcode='55000';end;$$;
do $legacy$
begin
 if to_regclass('cms_private.student_provisioning_operations') is not null then
  execute 'create trigger cycle_legacy_retired before insert or update or delete on cms_private.student_provisioning_operations for each row execute function cms_private.reject_legacy_cycle_writer()';
 end if;
end;$legacy$;

-- Existing reservation contract: RN-13 still blocked on historical keys.
create or replace function cms_private.reserve_user_registration(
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
 perform cms_private.assert_registration_cycle_catalog();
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
    values(p_registration,p_actor,p_email,p_name,p_role,p_photo) on conflict(registration_id) do nothing returning registration_id into inserted_id;
   if inserted_id is null then decision:='duplicate-email';end if;
  end if;
 end if;
 return jsonb_build_object('registration_id',p_registration,'actor_user_id',p_actor,'email',p_email,'email_key',k,
  'display_name',p_name,'role',p_role,'photo_requested',p_photo,'status','pending_invitation','version',1,'decision',decision);
end;
$$;

-- Existing reservation contract: RN-13 still blocked on historical keys.
create or replace function cms_private.reserve_user_registration(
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
 perform cms_private.assert_registration_cycle_catalog();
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
    values(p_registration,p_actor,p_email,p_name,p_role,p_photo,p_first,p_last) on conflict(registration_id) do nothing returning registration_id into inserted_id;
   if inserted_id is null then decision:='duplicate-email';end if;
  end if;
 end if;
 return jsonb_build_object('registration_id',p_registration,'actor_user_id',p_actor,'email',p_email,'email_key',k,
  'display_name',p_name,'role',p_role,'photo_requested',p_photo,'status','pending_invitation','version',1,'decision',decision,'first_name',p_first,'last_name',p_last,
  'profile_id',case when decision='accepted' then (select profile_id from cms_private.user_profiles where registration_id=p_registration) else null end);
end;
$$;

create or replace function cms_private.coordinate_user_lifecycle(w jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text:=w->>'action';actor uuid:=(w->>'actorUserId')::uuid;pid uuid:=(w->>'profileId')::uuid;
 op uuid:=(w->>'operationId')::uuid;target text:=w->>'targetId';expected integer:=(w->>'expectedVersion')::integer;
 p cms_private.user_profiles;d jsonb;status text;role text;pending boolean;result jsonb;state text;k text;classification text;
begin
 if jsonb_typeof(w) is distinct from 'object' or actor is null or action is null or action not in ('delete','cancel','reactivate','assess-email') then raise exception 'Invalid lifecycle request' using errcode='22023';end if;
 perform cms_private.assert_registration_cycle_catalog();
 if action='assess-email' then
  if not(w ?& array['action','actorUserId','emailKey']) or w-array['action','actorUserId','emailKey']<>'{}'::jsonb then raise exception 'Invalid assessment' using errcode='22023';end if;
  if not exists(select 1 from public.accounts a join public.cms_admins m using(user_id) where a.user_id=actor and a.role='administrator' and a.status='active') then raise exception 'Current administrator required' using errcode='42501';end if;
  if row_security_active('public.accounts'::regclass) or row_security_active('cms_private.user_profiles'::regclass) or row_security_active('auth.users'::regclass) or row_security_active('cms_private.user_registration_intents'::regclass) or row_security_active('cms_private.user_lifecycle_terminals'::regclass) then raise exception 'Complete visibility required' using errcode='55000';end if;
  k:=w->>'emailKey';if k is null or length(k)>254 or k !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid email key' using errcode='22023';end if;
  classification:=cms_private.classify_registration_cycle_email(k);
  return jsonb_build_object('kind','email-assessment','actorUserId',actor,'state',classification,'assessment',cms_private.registration_cycle_email_snapshot(k),'reuse','blocked','reason','identity-and-cycle-contract-not-qualified');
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

do $reader$
begin
 if to_regprocedure('cms_private.read_current_account(uuid)') is not null then
  execute $ddl$create or replace function cms_private.read_current_account(p_actor uuid) returns jsonb
   language sql stable security definer set search_path='' as $body$
   select jsonb_build_object('kind','read','membership',case when m.user_id is null then null else jsonb_build_object('user_id',m.user_id) end,
    'account',case when a.user_id is null then null else jsonb_build_object('user_id',a.user_id,'role',a.role,'status',a.status) end)
    from (select p_actor as actor_id) input left join public.cms_admins m on m.user_id=input.actor_id
    left join public.accounts a on a.user_id=input.actor_id where cms_private.account_cycle_is_consistent(p_actor);
   $body$ $ddl$;
 end if;
end;$reader$;

do $reader$
begin
 if to_regprocedure('cms_private.read_administrative_account(uuid)') is not null then
  execute $ddl$create or replace function cms_private.read_administrative_account(p_actor uuid) returns jsonb
   language sql stable security definer set search_path='' as $body$
   select jsonb_build_object('kind','read','membership',case when m.user_id is null then null else jsonb_build_object('user_id',m.user_id) end,
    'account',case when a.user_id is null then null else jsonb_build_object('user_id',a.user_id,'role',a.role,'status',a.status) end)
    from (select p_actor as actor_id) input left join public.cms_admins m on m.user_id=input.actor_id
    left join public.accounts a on a.user_id=input.actor_id where cms_private.account_cycle_is_consistent(p_actor);
   $body$ $ddl$;
 end if;
end;$reader$;


-- Canonical cycle guard; existing contained behavior otherwise preserved.
create or replace function cms_private.coordinate_account_activation(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text;actor uuid;rid uuid;e jsonb;eid uuid;who uuid;
 reg cms_private.user_registration_intents;a cms_private.admin_invitation_attempts;
 l cms_private.account_registration_links;target public.accounts;saved cms_private.account_activation_receipts;
 result jsonb;member boolean;expected text[];
begin
 perform cms_private.assert_registration_cycle_ownership();
 action:=p->>'action';expected:=case when action='inspect' then array['action','registrationId','actorUserId'] else array['action','registrationId','actorUserId','evidence'] end;
 if jsonb_typeof(p) is distinct from 'object' or action is null or action not in ('inspect','link','activate')
  or not(p ?& expected) or p-expected<>'{}'::jsonb then raise exception 'Invalid activation command' using errcode='22023';end if;
 actor:=(p->>'actorUserId')::uuid;rid:=(p->>'registrationId')::uuid;
 if rid is null or rid='00000000-0000-0000-0000-000000000000'::uuid
  or (action='link' and (actor is null or actor='00000000-0000-0000-0000-000000000000'::uuid))
  or (action='activate' and actor is not null) then raise exception 'Invalid authority/intent' using errcode='22023';end if;
 if current_setting('transaction_isolation')<>'read committed' or current_setting('transaction_read_only')<>'off' then raise exception 'Owned READ COMMITTED write transaction required' using errcode='25000';end if;
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 if actor is not null then
  perform 1 from public.cms_admins where user_id=actor for update nowait;
  perform 1 from public.accounts where user_id=actor for update nowait;
  if not exists(select 1 from public.accounts x join public.cms_admins m using(user_id) where x.user_id=actor and x.role='administrator' and x.status='active') then raise exception 'Current administrator required' using errcode='42501';end if;
 end if;
 select * into reg from cms_private.user_registration_intents where registration_id=rid for update nowait;
 if not found then raise exception 'Unknown intent' using errcode='P0002';end if;
 select * into a from cms_private.admin_invitation_attempts where registration_id=rid order by version desc limit 1 for update nowait;
 select * into l from cms_private.account_registration_links where registration_id=rid for update nowait;
 if l.account_user_id is not null then
  perform 1 from public.cms_admins where user_id=l.account_user_id for update nowait;
  select * into target from public.accounts where user_id=l.account_user_id for update nowait;
 end if;
 member:=exists(select 1 from public.cms_admins where user_id=coalesce(l.account_user_id,a.auth_user_id));
 if action='inspect' then
  return jsonb_build_object('registration',jsonb_build_object('registrationId',reg.registration_id,'originActorUserId',reg.actor_user_id,'email',reg.email,'displayName',reg.display_name,'intendedRole',reg.intended_role),
   'current',case when a.attempt_id is null then null else jsonb_build_object('registrationId',rid,'attemptId',a.attempt_id,'version',a.version,'actorUserId',a.actor_user_id,'email',reg.email,'intendedRole',reg.intended_role,'state',a.state,'authUserId',a.auth_user_id) end,
   'link',case when l.registration_id is null then null else jsonb_build_object('authUserId',l.auth_user_id,'accountUserId',l.account_user_id,'originAttemptId',l.origin_attempt_id,'originVersion',l.origin_version) end,
   'account',case when target.user_id is null then null else jsonb_build_object('userId',target.user_id,'role',target.role,'status',target.status) end,'membership',member);
 end if;
 e:=p->'evidence';
 if jsonb_typeof(e) is distinct from 'object' or not(e ?& array['kind','evidenceId','registrationId','attemptId','version','authUserId','email','intendedRole','passwordStep'])
  or e-array['kind','evidenceId','registrationId','attemptId','version','authUserId','email','intendedRole','passwordStep']<>'{}'::jsonb then raise exception 'Invalid evidence observation' using errcode='22023';end if;
 eid:=(e->>'evidenceId')::uuid;who:=(e->>'authUserId')::uuid;
 if eid is null or eid='00000000-0000-0000-0000-000000000000'::uuid or who is null
  or reg.state<>'pending_invitation' or a.state is distinct from 'confirmed' or a.auth_user_id is distinct from who
  or (e->>'registrationId')::uuid is distinct from rid or (e->>'attemptId')::uuid is distinct from a.attempt_id
  or (e->>'version')::integer is distinct from a.version or e->>'email' is distinct from reg.email
  or e->>'intendedRole' is distinct from reg.intended_role then raise exception 'Stale/incompatible invitation evidence' using errcode='23514';end if;
 if row_security_active('auth.users'::regclass) then raise exception 'Complete Auth visibility required' using errcode='55000';end if;
 if not exists(select 1 from auth.users where id=who and email=reg.email) then raise exception 'Auth identity mismatch' using errcode='23514';end if;
 -- Observed legacy reservations still block the new protocol; no global uniqueness.
 if to_regclass('cms_private.student_provisioning_operations') is not null then
  if row_security_active(to_regclass('cms_private.student_provisioning_operations')) then raise exception 'Legacy visibility unavailable' using errcode='55000';end if;
  execute 'lock table cms_private.student_provisioning_operations in share row exclusive mode nowait';
  execute 'select exists(select 1 from cms_private.student_provisioning_operations where email_conflict_key=$1 collate "C")' into member using reg.email_key;
  if member then raise exception 'Legacy reservation requires reconciliation' using errcode='23514';end if;
 end if;
 member:=exists(select 1 from public.cms_admins where user_id=who);
 if exists(select 1 from auth.users u join public.accounts x on x.user_id=u.id
   where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=reg.email_key collate "C"
    and not(l.account_user_id is not null and x.user_id=l.account_user_id)) then raise exception 'CMS email conflict' using errcode='23514';end if;
 if action='link' then
  if e->>'kind' is distinct from 'identity-provenance' or e->>'passwordStep' is distinct from 'not-applicable' then raise exception 'Provenance required' using errcode='23514';end if;
  if l.registration_id is null then
   if exists(select 1 from public.accounts where user_id=who) or member
    or exists(select 1 from cms_private.account_registration_links where auth_user_id=who) then raise exception 'Preexisting association' using errcode='23514';end if;
   insert into public.accounts(user_id,role,status,display_name) values(who,reg.intended_role,'pending_invitation',reg.display_name) returning * into target;
   insert into cms_private.account_registration_links(registration_id,auth_user_id,account_user_id,origin_attempt_id,origin_version,intended_role,linked_by,provenance_reference)
    values(rid,who,who,a.attempt_id,a.version,reg.intended_role,actor,eid) returning * into l;
  elsif l.auth_user_id<>who or l.account_user_id is distinct from who or l.provenance_reference<>eid or l.intended_role<>reg.intended_role
   or l.origin_attempt_id<>a.attempt_id or l.origin_version<>a.version then raise exception 'Incompatible prior link' using errcode='23514';end if;
  if target.status is distinct from 'pending_invitation' or target.role is distinct from reg.intended_role or member then raise exception 'Link is not ineligible pending' using errcode='23514';end if;
 else
  if e->>'kind' is distinct from 'initial-invitation-completed' or e->>'passwordStep' is distinct from 'completed' then raise exception 'Initial invitation/password completion required' using errcode='23514';end if;
  if l.registration_id is null or l.auth_user_id<>who or l.account_user_id is distinct from who or l.intended_role<>reg.intended_role
   or target.role is distinct from reg.intended_role or target.status is null or target.status='disabled' then raise exception 'Revoked/missing/inconsistent account' using errcode='23514';end if;
  select * into saved from cms_private.account_activation_receipts where evidence_id=eid for update nowait;
  if found then
   if saved.registration_id<>rid or saved.attempt_id<>a.attempt_id or saved.version<>a.version or saved.auth_user_id<>who or saved.intended_role<>reg.intended_role
    or target.status<>'active' or member is distinct from (reg.intended_role='administrator') then raise exception 'Incompatible replay' using errcode='23514';end if;
   return saved.receipt;
  end if;
  if target.status<>'pending_invitation' or member or exists(select 1 from cms_private.account_activation_receipts where registration_id=rid) then raise exception 'Completion already consumed/ineligible' using errcode='23514';end if;
  update public.accounts set status='active',updated_at=transaction_timestamp() where user_id=who returning * into target;
  if reg.intended_role='administrator' then
   -- Preserve native membership generation/admission/revocation hooks, if present.
   insert into public.cms_admins(user_id) values(who);
  end if;
  member:=exists(select 1 from public.cms_admins where user_id=who);
  if member is distinct from (reg.intended_role='administrator') then raise exception 'Inconsistent activated membership' using errcode='23514';end if;
 end if;
 result:=jsonb_build_object('action',action,'evidenceId',eid,'registrationId',rid,'attemptId',a.attempt_id,'version',a.version,'authUserId',who,'intendedRole',reg.intended_role,
  'status',target.status,'membership',member,'profileComplete',false,'photoPersisted',false);
 if action='activate' then
  insert into cms_private.account_activation_receipts(evidence_id,registration_id,attempt_id,version,auth_user_id,intended_role,receipt)
   values(eid,rid,a.attempt_id,a.version,who,reg.intended_role,result);
 end if;
 return result;
end;
$$;

-- Canonical cycle guard; existing contained behavior otherwise preserved.
create or replace function cms_private.coordinate_admin_invitation(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid; reg_id uuid; next_id uuid; action text; prior uuid; observation jsonb; who uuid;
 reg cms_private.user_registration_intents; a cms_private.admin_invitation_attempts;
 prior_id uuid; next_version integer; legacy_conflict boolean:=false; k text; expected_keys text[];
begin
 perform cms_private.assert_registration_cycle_ownership();
 action:=p->>'action';
 expected_keys:=case action when 'inspect' then array['action','registrationId','actorUserId']
  when 'reserve' then array['action','registrationId','actorUserId','attemptId','previousAttemptId']
  when 'record' then array['action','registrationId','actorUserId','attemptId','version','observation']
  when 'resolve' then array['action','registrationId','actorUserId','attemptId','version','observation']
  when 'expire' then array['action','registrationId','actorUserId','attemptId','version','observation'] else null end;
 if jsonb_typeof(p) is distinct from 'object' or expected_keys is null or not(p ?& expected_keys)
  or p-expected_keys<>'{}'::jsonb then raise exception 'Invalid command' using errcode='22023';end if;
 actor:=(p->>'actorUserId')::uuid; reg_id:=(p->>'registrationId')::uuid;
 if actor is null or actor='00000000-0000-0000-0000-000000000000'::uuid or reg_id is null then raise exception 'Invalid actor/intent' using errcode='22023';end if;
 if current_setting('transaction_isolation')<>'read committed' or current_setting('transaction_read_only')<>'off' then raise exception 'Owned READ COMMITTED write transaction required' using errcode='25000';end if;
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 perform 1 from public.cms_admins where user_id=actor for update nowait;
 perform 1 from public.accounts where user_id=actor for update nowait;
 if not exists(select 1 from public.accounts x join public.cms_admins m using(user_id)
  where x.user_id=actor and x.role='administrator' and x.status='active') then raise exception 'Active administrator required' using errcode='42501';end if;
 select * into reg from cms_private.user_registration_intents where registration_id=reg_id for update nowait;
 if not found then raise exception 'Unknown registration' using errcode='P0002';end if;
 if reg.state<>'pending_invitation' then raise exception 'Incompatible registration' using errcode='23514';end if;
 select * into a from cms_private.admin_invitation_attempts where registration_id=reg_id order by version desc limit 1 for update nowait;
 if action='reserve' then
  prior_id:=a.attempt_id;
  prior:=(p->>'previousAttemptId')::uuid; next_id:=(p->>'attemptId')::uuid;
  if next_id is null or prior is distinct from prior_id or (prior_id is not null and a.state not in ('failed','expired')) then raise exception 'Attempt already owns dispatch' using errcode='23514';end if;
  if row_security_active('auth.users'::regclass) then raise exception 'Complete Auth visibility required' using errcode='55000';end if;
  k:=reg.email_key;
  if exists(select 1 from auth.users u join public.accounts x on x.user_id=u.id
    where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C" and not exists(select 1 from cms_private.account_registration_links l where l.registration_id=reg_id and l.auth_user_id=a.auth_user_id and l.account_user_id=x.user_id and x.user_id=a.auth_user_id and x.role=reg.intended_role and x.status='pending_invitation' and not exists(select 1 from public.cms_admins m where m.user_id=x.user_id))) then
   raise exception 'Existing CMS account cannot be invited' using errcode='23514';end if;
  if a.auth_user_id is null then
   if exists(select 1 from auth.users u where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C") then raise exception 'Auth identity requires reconciliation' using errcode='23514';end if;
  elsif not exists(select 1 from auth.users u where u.id=a.auth_user_id and u.email=reg.email)
   or exists(select 1 from public.accounts x where x.user_id=a.auth_user_id and not exists(select 1 from cms_private.account_registration_links l where l.registration_id=reg_id and l.auth_user_id=a.auth_user_id and l.account_user_id=x.user_id and x.user_id=a.auth_user_id and x.role=reg.intended_role and x.status='pending_invitation' and not exists(select 1 from public.cms_admins m where m.user_id=x.user_id))) then raise exception 'Owned identity unavailable/ineligible' using errcode='23514';end if;
  -- Defense against observed old reservations; NOT a bidirectional protocol.
  -- Legacy remains unexposed and must be retired/coordinated before any binding.
  if to_regclass('cms_private.student_provisioning_operations') is not null then
   if row_security_active(to_regclass('cms_private.student_provisioning_operations')) then raise exception 'Legacy visibility unavailable' using errcode='55000';end if;
   execute 'lock table cms_private.student_provisioning_operations in share row exclusive mode nowait';
   execute 'select exists(select 1 from cms_private.student_provisioning_operations where email_conflict_key=$1 collate "C")' into legacy_conflict using k;
   if legacy_conflict then raise exception 'Legacy reservation requires reconciliation' using errcode='23514';end if;
  end if;
  next_version:=coalesce(a.version,0)+1;
  insert into cms_private.admin_invitation_attempts(attempt_id,registration_id,version,actor_user_id,updated_by,state,auth_user_id)
   values(next_id,reg_id,next_version,actor,actor,'processing',a.auth_user_id) returning * into a;
 elsif action in ('record','resolve','expire') then
  if a.attempt_id is null or a.attempt_id is distinct from (p->>'attemptId')::uuid or a.version is distinct from (p->>'version')::integer then raise exception 'Stale attempt' using errcode='23514';end if;
  if action='record' and (a.state<>'processing' or a.actor_user_id<>actor) then raise exception 'Not the reserved executor' using errcode='42501';end if;
  if action='resolve' and a.state not in ('processing','uncertain','partial') then raise exception 'Not reconcilable' using errcode='23514';end if;
  if action='expire' and a.state<>'confirmed' then raise exception 'Not an accepted invitation' using errcode='23514';end if;
  observation:=p->'observation';
  if jsonb_typeof(observation) is distinct from 'object' or not(observation ?& array['kind','authUserId']) or observation-array['kind','authUserId']<>'{}'::jsonb
   or observation->>'kind' is null or observation->>'kind' not in ('confirmed','failed','partial','uncertain','blocked','expired') then raise exception 'Invalid observation' using errcode='22023';end if;
  if (action='expire' and observation->>'kind'<>'expired') or (action<>'expire' and observation->>'kind'='expired')
   or (action='resolve' and observation->>'kind' not in ('confirmed','failed','blocked'))
   or (a.state='partial' and observation->>'kind'='failed') then raise exception 'Unsupported evidence transition' using errcode='23514';end if;
  who:=(observation->>'authUserId')::uuid;
  if observation->>'kind'='failed' and who is distinct from a.auth_user_id then raise exception 'No-effect failure cannot add identity' using errcode='23514';end if;
  if a.auth_user_id is not null and who is distinct from a.auth_user_id then raise exception 'Cannot replace owned identity' using errcode='23514';end if;
  if who is not null then
   if row_security_active('auth.users'::regclass) then raise exception 'Complete Auth visibility required' using errcode='55000';end if;
   if not exists(select 1 from auth.users u where u.id=who and u.email=reg.email)
    or exists(select 1 from public.accounts x where x.user_id=who and not exists(select 1 from cms_private.account_registration_links l where l.registration_id=reg_id and l.auth_user_id=who and l.account_user_id=x.user_id and x.user_id=who and x.role=reg.intended_role and x.status='pending_invitation' and not exists(select 1 from public.cms_admins m where m.user_id=x.user_id)))
    or exists(select 1 from auth.users u join public.accounts x on x.user_id=u.id
      where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=reg.email_key collate "C" and not exists(select 1 from cms_private.account_registration_links l where l.registration_id=reg_id and l.auth_user_id=who and l.account_user_id=x.user_id and x.user_id=who and x.role=reg.intended_role and x.status='pending_invitation' and not exists(select 1 from public.cms_admins m where m.user_id=x.user_id)))
    or exists(select 1 from cms_private.admin_invitation_attempts x where x.auth_user_id=who and x.registration_id<>reg_id) then
     raise exception 'Identity conflict; no association' using errcode='23514';end if;
  end if;
  update cms_private.admin_invitation_attempts set state=observation->>'kind',auth_user_id=who,updated_by=actor,updated_at=transaction_timestamp()
   where attempt_id=a.attempt_id returning * into a;
 end if;
 return jsonb_build_object('action',action,'actorUserId',actor,
  'registration',jsonb_build_object('registrationId',reg.registration_id,'originActorUserId',reg.actor_user_id,'email',reg.email,'displayName',reg.display_name,'intendedRole',reg.intended_role),
  'current',case when a.attempt_id is null then null else jsonb_build_object('registrationId',reg_id,'attemptId',a.attempt_id,'version',a.version,'actorUserId',a.actor_user_id,
    'email',reg.email,'intendedRole',reg.intended_role,'state',a.state,'authUserId',a.auth_user_id) end);
end;
$$;

-- Canonical cycle guard; existing contained behavior otherwise preserved.
create or replace function cms_private.coordinate_user_profile(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text;actor uuid;pid uuid;b jsonb;o cms_private.profile_photo_attempts;
 profile cms_private.user_profiles;photo cms_private.profile_photo_attempts;expected text[];operation uuid;outcome text;
begin
 perform cms_private.assert_registration_cycle_ownership();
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

-- Canonical cycle guard; existing contained behavior otherwise preserved.
create or replace function cms_private.coordinate_admin_user_edit(w jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text:=w->>'action';actor uuid:=(w->>'actorUserId')::uuid;target text:=w->>'targetId';
 op uuid:=(w->>'operationId')::uuid;expected integer:=(w->>'expectedVersion')::integer;
 p cms_private.user_profiles;a public.accounts;d jsonb;patch jsonb;first text;last text;new_role text;
 b jsonb;e cms_private.user_edit_photo_attempts;result jsonb;changed boolean:=false;names_changed boolean:=false;keys text[];prior jsonb;photo_request jsonb;continuation jsonb;
begin
 perform cms_private.assert_registration_cycle_ownership();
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


-- Canonical read guard, original projection/pagination unchanged.
create or replace function cms_private.admin_user_edit_detail(p_actor uuid,p_target text) returns jsonb
language sql stable security definer set search_path='' as $$
 with authorized as materialized (
  select a.user_id from public.accounts a join public.cms_admins m using(user_id)
   where a.user_id=p_actor and a.role='administrator' and a.status='active'
    and cms_private.account_cycle_is_consistent(p_actor)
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

-- Canonical read guard, original projection/pagination unchanged.
create or replace function cms_private.read_admin_user_list(p_actor uuid,p_query text,p_filter text,p_page integer) returns jsonb
language sql stable security definer set search_path='' as $$
 with authorized as materialized (
  select a.user_id from public.accounts a join public.cms_admins m using(user_id)
   where a.user_id=p_actor and a.role='administrator' and a.status='active'
    and cms_private.account_cycle_is_consistent(p_actor)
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

create or replace function cms_private.manage_account_contained(
  p_operation uuid,p_actor uuid,p_target uuid,p_command text,p_role text default null
) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor public.accounts%rowtype; target public.accounts%rowtype;
  updated public.accounts%rowtype; admin_count bigint; changed boolean;
begin
  perform cms_private.assert_registration_cycle_ownership();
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

create or replace function cms_private.is_active_student() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.accounts where user_id=auth.uid() and role='student' and status='active')
  and cms_private.account_cycle_is_consistent(auth.uid());
$$;

-- New objects: owner-only, including inherited/default ACL checks. Existing
-- function ACLs preserved by CREATE OR REPLACE, never new operational grants.
do $acl$
declare r record;f record;owner_id oid;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 for f in select oid::regprocedure as signature from pg_proc where pronamespace='cms_private'::regnamespace and proname in
  ('assert_registration_cycle_catalog','assert_registration_cycle_ownership','guard_cycle_profile_identity','guard_cycle_email_ownership','claim_registration_cycle_email',
   'release_registration_cycle_email','check_registration_cycle_commit','account_cycle_is_consistent','classify_registration_cycle_email','registration_cycle_email_snapshot','reject_legacy_cycle_writer') loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);
  for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop
   execute format('revoke all on function %s from %I',f.signature,r.rolname);
  end loop;
  if exists(select 1 from pg_proc p,lateral aclexplode(p.proacl) x where p.oid=f.signature::oid and x.grantee<>owner_id) then raise exception 'Unexpected function default ACL';end if;
 end loop;
 for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop
  execute format('revoke all on cms_private.registration_email_ownership,cms_private.registration_cycles from %I',r.rolname);
 end loop;
 if exists(select 1 from pg_class c,lateral aclexplode(c.relacl) x where c.oid in ('cms_private.registration_email_ownership'::regclass,'cms_private.registration_cycles'::regclass) and x.grantee<>owner_id) then raise exception 'Unexpected relation default ACL';end if;
end;$acl$;
commit;
