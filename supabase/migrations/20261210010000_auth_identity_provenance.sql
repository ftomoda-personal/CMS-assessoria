-- CONTAINED / UNAPPLIED. Increment 02; synthetic evidence ONLY. No Auth writes,
-- operational grants, session issuance, final activation or automatic retries.
begin;
lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
lock table cms_private.user_profiles,cms_private.account_registration_links,
 cms_private.admin_invitation_attempts,cms_private.registration_email_ownership in share row exclusive mode nowait;
do $gate$
declare owner_id oid;r record;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 if owner_id<>current_user::regrole then raise exception 'Qualified common owner required';end if;
 perform cms_private.assert_registration_cycle_ownership();
 for r in select * from pg_class where oid in ('public.accounts'::regclass,'public.cms_admins'::regclass,
 'cms_private.user_profiles'::regclass,'cms_private.account_registration_links'::regclass,'cms_private.admin_invitation_attempts'::regclass,
 'cms_private.user_lifecycle_terminals'::regclass,'cms_private.registration_email_ownership'::regclass) loop
  if r.relowner<>owner_id or not r.relrowsecurity or r.relforcerowsecurity or row_security_active(r.oid) then raise exception 'Qualified common owner/full RLS visibility required';end if;
 end loop;
 for r in with recursive reachable(oid) as (
 select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\'
 union select m.roleid from pg_auth_members m join reachable x on m.member=x.oid
 ) select p.* from pg_roles p join reachable x on x.oid=p.oid loop
  if r.oid=owner_id or r.rolsuper or r.rolcreaterole or has_schema_privilege(r.oid,'cms_private','CREATE') then raise exception 'Untrusted owner reachability';end if;
 end loop;
end;$gate$;

-- Account state belongs to the cycle; Auth remains the sole authentication ID.
-- Retain every original accounts/profile/link row and FK unchanged. New account
-- slots use the EXISTING cycle PK, never a fictitious Auth UUID.
create table cms_private.cycle_accounts (
 cycle_id uuid primary key references cms_private.user_profiles(profile_id),
 registration_id uuid unique references cms_private.user_registration_intents(registration_id),
 legacy_account_user_id uuid unique references public.accounts(user_id) on delete restrict,
 role text not null check(role in ('student','administrator')),
 status text not null check(status in ('pending_invitation','active','disabled'))
);
create table cms_private.cycle_auth_links (
 cycle_id uuid primary key references cms_private.cycle_accounts(cycle_id),
 subject_id uuid not null references auth.users(id) on delete restrict,
 is_current boolean not null,
 provenance_reference uuid not null unique,
 evidence_mode text not null check(evidence_mode in ('historical-id-backfill','synthetic-only')),
 unique(cycle_id,subject_id)
);
create unique index cycle_one_current_subject on cms_private.cycle_auth_links(subject_id) where is_current;
create table cms_private.cycle_memberships (
 cycle_id uuid primary key,
 subject_id uuid not null,
 foreign key(cycle_id,subject_id) references cms_private.cycle_auth_links(cycle_id,subject_id)
);
create table cms_private.cycle_reconciliation_decisions (
 evidence_id uuid primary key,cycle_id uuid not null unique references cms_private.cycle_accounts(cycle_id),
 subject_id uuid not null references auth.users(id),origin_cycle_id uuid references cms_private.cycle_accounts(cycle_id),
 actor_user_id uuid not null,origin_case text not null check(origin_case in ('terminal-owned','unmanaged-qualified')),
 expected_version integer not null check(expected_version>0),
 observed_at_ms bigint not null,valid_until_ms bigint not null,
 evidence_mode text not null check(evidence_mode='synthetic-only'),
 check(valid_until_ms>observed_at_ms and valid_until_ms-observed_at_ms<=86400000),
 check((origin_case='terminal-owned')=(origin_cycle_id is not null))
);
-- Backfill by immutable references, NOT email matching. Historical terminal
-- links remain recorded but are never current. No state/membership is created.
insert into cms_private.cycle_accounts(cycle_id,registration_id,legacy_account_user_id,role,status)
 select p.profile_id,p.registration_id,p.account_user_id,coalesce(a.role,i.intended_role),coalesce(a.status,'pending_invitation')
 from cms_private.user_profiles p left join public.accounts a on a.user_id=p.account_user_id
 left join cms_private.user_registration_intents i using(registration_id);
insert into cms_private.cycle_auth_links(cycle_id,subject_id,is_current,provenance_reference,evidence_mode)
 select p.profile_id,p.account_user_id,not exists(select 1 from cms_private.user_lifecycle_terminals t where t.profile_id=p.profile_id),p.profile_id,'historical-id-backfill'
 from cms_private.user_profiles p where p.account_user_id is not null;
insert into cms_private.cycle_memberships(cycle_id,subject_id)
 select l.cycle_id,l.subject_id from cms_private.cycle_auth_links l join public.cms_admins m on m.user_id=l.subject_id where l.is_current;

alter table cms_private.admin_invitation_attempts add column cms_superseded boolean not null default false;
-- Replace exact index: one eligible current attempt still protected across all
-- protocols; historical state is preserved when CMS supersedes a known attempt.
drop index cms_private.admin_invitation_one_live;
create unique index admin_invitation_one_live on cms_private.admin_invitation_attempts(registration_id)
 where state not in ('failed','expired') and not cms_superseded;
create table cms_private.cycle_evidence_bindings (
 reference uuid primary key,cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),
 registration_id uuid not null references cms_private.user_registration_intents(registration_id),
 attempt_id uuid references cms_private.admin_invitation_attempts(attempt_id) deferrable initially deferred,
 version integer,purpose text not null check(purpose in ('register','reserve','record','resolve','bind','verify')),
 check((purpose='register' and attempt_id is null and version is null) or (purpose<>'register' and attempt_id is not null and version is not null and version>0))
);
alter table cms_private.cycle_reconciliation_decisions add constraint cycle_reconciliation_evidence_ref foreign key(evidence_id) references cms_private.cycle_evidence_bindings(reference);
create table cms_private.cycle_invitation_provenance (
 attempt_id uuid primary key references cms_private.admin_invitation_attempts(attempt_id),
 cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),
 registration_id uuid not null references cms_private.user_registration_intents(registration_id),
 version integer not null check(version>0),operation_id uuid not null unique,
 origin_case text not null check(origin_case in ('absent','terminal-owned','unmanaged-qualified','owned-current')),
 origin_reference uuid not null unique references cms_private.cycle_evidence_bindings(reference),
 subject_id uuid references auth.users(id),provider_reference uuid unique references cms_private.cycle_evidence_bindings(reference),
 acceptance_reference uuid unique references cms_private.cycle_evidence_bindings(reference),
 effect text not null check(effect in ('none','confirmed','indeterminate')),
 evidence_mode text not null check(evidence_mode='synthetic-only'),
 unique(attempt_id,cycle_id,version)
);
create table cms_private.cycle_invitation_challenges (
 attempt_id uuid primary key references cms_private.cycle_invitation_provenance(attempt_id),
 digest text not null unique check(digest ~ '^[0-9a-f]{64}$'),
 issued_at_ms bigint not null check(issued_at_ms>=0),expires_at_ms bigint not null,
 state text not null check(state in ('reserved','issued','verified','expired','revoked','superseded','consumed','uncertain')),
 check(expires_at_ms-issued_at_ms between 1000 and 86400000)
);
create table cms_private.cycle_invitation_verifications (
 evidence_id uuid primary key references cms_private.cycle_evidence_bindings(reference),attempt_id uuid not null unique references cms_private.cycle_invitation_challenges(attempt_id),
 cycle_id uuid not null,version integer not null,subject_id uuid not null references auth.users(id),
 profile_version integer not null check(profile_version>0),verified_at_ms bigint not null,valid_until_ms bigint not null,
 foreign key(attempt_id,cycle_id,version) references cms_private.cycle_invitation_provenance(attempt_id,cycle_id,version),
 check(valid_until_ms>verified_at_ms and valid_until_ms-verified_at_ms<=86400000)
);
create table cms_private.cycle_invitation_consumptions (
 evidence_id uuid primary key references cms_private.cycle_invitation_verifications(evidence_id),
 attempt_id uuid not null unique references cms_private.cycle_invitation_challenges(attempt_id),
 cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),operation_id uuid not null unique,
 consumed_at_ms bigint not null
);

create table cms_private.cycle_identity_operation_receipts (
 operation_id uuid not null,actor_user_id uuid not null,cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),
 attempt_id uuid not null references cms_private.cycle_invitation_provenance(attempt_id),
 command text not null check(command in ('reserve','record','resolve','bind','verify','revoke')),primary key(operation_id,command)
);

create function cms_private.assert_cycle_subject_mapping() returns void
language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select 1 from unnest(array['cms_private.cycle_accounts'::regclass,'cms_private.cycle_auth_links'::regclass,
 'cms_private.cycle_memberships'::regclass,'auth.users'::regclass,'cms_private.user_profiles'::regclass,
 'cms_private.registration_email_ownership'::regclass,'cms_private.user_lifecycle_terminals'::regclass]) x where row_security_active(x)) then raise exception 'Complete cycle mapping visibility required' using errcode='55000';end if;
 if exists(select 1 from cms_private.user_profiles p left join cms_private.cycle_accounts a on a.cycle_id=p.profile_id where a.cycle_id is null or a.registration_id is distinct from p.registration_id or a.legacy_account_user_id is distinct from p.account_user_id)
 or exists(select 1 from cms_private.cycle_accounts a join public.accounts old on old.user_id=a.legacy_account_user_id where (a.role,a.status) is distinct from (old.role,old.status))
 or exists(select 1 from cms_private.cycle_auth_links l join cms_private.cycle_accounts a using(cycle_id) left join cms_private.user_lifecycle_terminals t on t.profile_id=l.cycle_id
  where l.is_current and t.profile_id is not null)
 or exists(select 1 from cms_private.cycle_auth_links l join cms_private.cycle_accounts a using(cycle_id)
  join auth.users u on u.id=l.subject_id join cms_private.registration_email_ownership o using(cycle_id)
  left join cms_private.user_registration_intents i on i.registration_id=a.registration_id
  where l.is_current and (o.released or translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C" is distinct from o.email_key
   or (i.registration_id is not null and i.email is distinct from u.email)))
 or exists(select 1 from public.cms_admins m where not exists(select 1 from cms_private.cycle_auth_links l join cms_private.cycle_accounts a using(cycle_id)
  join cms_private.cycle_memberships c using(cycle_id,subject_id) where l.subject_id=m.user_id and l.is_current and a.legacy_account_user_id=m.user_id and a.status='active' and a.role='administrator'))
 or exists(select 1 from cms_private.cycle_memberships m join cms_private.cycle_auth_links l using(cycle_id,subject_id) join cms_private.cycle_accounts a using(cycle_id)
  where not l.is_current or a.role<>'administrator' or a.status<>'active' or exists(select 1 from cms_private.user_lifecycle_terminals t where t.profile_id=a.cycle_id)) then
  raise exception 'Ambiguous/inconsistent cycle subject mapping' using errcode='23514';end if;
end;$$;
select cms_private.assert_cycle_subject_mapping();

create function cms_private.guard_cycle_account_state() returns trigger
language plpgsql security definer set search_path='' as $$
declare p cms_private.user_profiles;a public.accounts;i cms_private.user_registration_intents;
begin
 select * into strict p from cms_private.user_profiles where profile_id=new.cycle_id;
 if (new.registration_id,new.legacy_account_user_id) is distinct from (p.registration_id,p.account_user_id) then raise exception 'Cycle account correlation mismatch' using errcode='23514';end if;
 if TG_OP='UPDATE' and (new.cycle_id,new.registration_id) is distinct from (old.cycle_id,old.registration_id) then raise exception 'Immutable cycle account identity' using errcode='23514';end if;
 if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=new.cycle_id) then raise exception 'Terminal cycle account preserved' using errcode='22024';end if;
 if new.legacy_account_user_id is null then
  select * into strict i from cms_private.user_registration_intents where registration_id=new.registration_id;
  if new.status<>'pending_invitation' or new.role<>i.intended_role then raise exception 'New cycle activation belongs to Increment 03' using errcode='0A000';end if;
 else
  select * into strict a from public.accounts where user_id=new.legacy_account_user_id;
  if (new.role,new.status) is distinct from (a.role,a.status) then raise exception 'Legacy account state mismatch' using errcode='23514';end if;
 end if;
 return new;
end;$$;
create trigger cycle_account_state_guard before insert or update on cms_private.cycle_accounts for each row execute function cms_private.guard_cycle_account_state();
create function cms_private.sync_legacy_cycle_state() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update cms_private.cycle_accounts set role=new.role,status=new.status where legacy_account_user_id=new.user_id;
 return new;
end;$$;
create trigger i02_legacy_cycle_state after update of role,status on public.accounts for each row execute function cms_private.sync_legacy_cycle_state();
create function cms_private.initialize_cycle_account() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into cms_private.cycle_accounts(cycle_id,registration_id,legacy_account_user_id,role,status)
 select new.profile_id,new.registration_id,new.account_user_id,coalesce(a.role,i.intended_role),coalesce(a.status,'pending_invitation')
 from (select 1) x left join public.accounts a on a.user_id=new.account_user_id left join cms_private.user_registration_intents i on i.registration_id=new.registration_id;
 if new.account_user_id is not null then
  insert into cms_private.cycle_auth_links(cycle_id,subject_id,is_current,provenance_reference,evidence_mode) values(new.profile_id,new.account_user_id,true,new.profile_id,'historical-id-backfill');
  if exists(select 1 from public.cms_admins where user_id=new.account_user_id) then insert into cms_private.cycle_memberships(cycle_id,subject_id) values(new.profile_id,new.account_user_id);end if;
 end if;
 return new;
end;$$;
create trigger i02_cycle_account_created after insert on cms_private.user_profiles for each row execute function cms_private.initialize_cycle_account();
-- The original canonical link still updates the same profile. Sync only its
-- legacy reference; new-model bindings never modify that historical column.
create function cms_private.follow_legacy_cycle_link() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.account_user_id is distinct from old.account_user_id then
  update cms_private.cycle_accounts set legacy_account_user_id=new.account_user_id,
   role=(select role from public.accounts where user_id=new.account_user_id),status=(select status from public.accounts where user_id=new.account_user_id)
   where cycle_id=new.profile_id;
  insert into cms_private.cycle_auth_links(cycle_id,subject_id,is_current,provenance_reference,evidence_mode)
   values(new.profile_id,new.account_user_id,true,new.profile_id,'historical-id-backfill');
 end if;
 return new;
end;$$;
create trigger i02_legacy_link_followed after update of account_user_id on cms_private.user_profiles for each row execute function cms_private.follow_legacy_cycle_link();

create function cms_private.archive_terminal_cycle_subject() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update cms_private.cycle_auth_links set is_current=false where cycle_id=new.profile_id and is_current;
 update cms_private.cycle_invitation_challenges set state='revoked' where attempt_id in(select attempt_id from cms_private.cycle_invitation_provenance where cycle_id=new.profile_id)
  and state in ('reserved','issued','verified','uncertain');
 return new;
end;$$;
create trigger i02_terminal_subject_archived after insert on cms_private.user_lifecycle_terminals for each row execute function cms_private.archive_terminal_cycle_subject();

create function cms_private.guard_cycle_subject_link() returns trigger
language plpgsql security definer set search_path='' as $$
declare a cms_private.cycle_accounts;p cms_private.user_profiles;k text;
begin
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 if TG_OP='UPDATE' then
  if (new.cycle_id,new.subject_id,new.provenance_reference,new.evidence_mode) is distinct from (old.cycle_id,old.subject_id,old.provenance_reference,old.evidence_mode)
   or not old.is_current or new.is_current or not exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=old.cycle_id) then raise exception 'Immutable subject history; only terminal archive' using errcode='23514';end if;
  return new;
 end if;
 select * into strict a from cms_private.cycle_accounts where cycle_id=new.cycle_id;
 select * into strict p from cms_private.user_profiles where profile_id=new.cycle_id;
 if not new.is_current or exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=new.cycle_id) then raise exception 'Terminal/noncurrent new link forbidden' using errcode='22024';end if;
 if a.legacy_account_user_id is not null then
  if new.subject_id<>a.legacy_account_user_id or new.evidence_mode<>'historical-id-backfill' then raise exception 'Legacy subject mismatch' using errcode='23514';end if;
 else
  if a.status<>'pending_invitation' or new.evidence_mode<>'synthetic-only' or not exists(select 1 from cms_private.cycle_invitation_provenance v join cms_private.admin_invitation_attempts t using(attempt_id)
    join cms_private.cycle_invitation_challenges c using(attempt_id)
    where v.cycle_id=new.cycle_id and v.subject_id=new.subject_id and v.provider_reference=new.provenance_reference and v.effect='confirmed' and t.state='confirmed' and not t.cms_superseded
    and c.state='issued' and c.expires_at_ms>floor(extract(epoch from clock_timestamp())*1000)::bigint
    and t.version=(select max(version) from cms_private.admin_invitation_attempts where registration_id=p.registration_id)) then raise exception 'Current qualified provenance required' using errcode='23514';end if;
 end if;
 select email_key into strict k from cms_private.registration_email_ownership where cycle_id=new.cycle_id and not released;
 if not exists(select 1 from auth.users where id=new.subject_id and translate(email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C") then raise exception 'Auth subject conflict' using errcode='23514';end if;
 return new;
end;$$;
create trigger cycle_subject_guard before insert or update on cms_private.cycle_auth_links for each row execute function cms_private.guard_cycle_subject_link();

create function cms_private.guard_cycle_membership() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='INSERT' and not exists(select 1 from cms_private.cycle_accounts a join cms_private.cycle_auth_links l using(cycle_id)
  join public.cms_admins m on m.user_id=l.subject_id where a.cycle_id=new.cycle_id and l.subject_id=new.subject_id and l.is_current
   and a.legacy_account_user_id=m.user_id and a.role='administrator' and a.status='active') then raise exception 'New cycle membership belongs to Increment 03' using errcode='0A000';end if;
 if TG_OP='UPDATE' then raise exception 'Membership identity immutable' using errcode='23514';end if;
 return case when TG_OP='DELETE' then old else new end;
end;$$;
create trigger cycle_membership_guard before insert or update or delete on cms_private.cycle_memberships for each row execute function cms_private.guard_cycle_membership();
create function cms_private.sync_legacy_cycle_membership() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='DELETE' then delete from cms_private.cycle_memberships where cycle_id in(select cycle_id from cms_private.cycle_accounts where legacy_account_user_id=old.user_id);return old;end if;
 insert into cms_private.cycle_memberships(cycle_id,subject_id) select cycle_id,subject_id from cms_private.cycle_auth_links where subject_id=new.user_id and is_current on conflict(cycle_id) do nothing;
 return new;
end;$$;
create trigger i02_cycle_membership_synced after insert or delete on public.cms_admins for each row execute function cms_private.sync_legacy_cycle_membership();

create function cms_private.require_current_cycle_administrator(actor uuid) returns void
language plpgsql volatile security definer set search_path='' as $$
begin
 if current_setting('transaction_isolation')<>'read committed' or current_setting('transaction_read_only')<>'off' then raise exception 'Owned RC write transaction required' using errcode='25000';end if;
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 perform 1 from public.cms_admins where user_id=actor for update nowait;
 perform 1 from public.accounts where user_id=actor for update nowait;
 perform cms_private.assert_cycle_subject_mapping();
 if actor is null or not exists(select 1 from cms_private.cycle_auth_links l join cms_private.cycle_accounts a using(cycle_id)
  join cms_private.cycle_memberships m using(cycle_id,subject_id) where l.subject_id=actor and l.is_current and a.role='administrator' and a.status='active'
   and not exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=l.cycle_id)) then raise exception 'Current administrator required' using errcode='42501';end if;
end;$$;

-- Explicit owner/private synthetic reconciliation command. Not an operational
-- alternative to the historical reservation. Proof is a qualified server input,
-- NOT an HTTP shape/SDK response; raw Auth lookup only revalidates its subject.
create function cms_private.reserve_reconciled_cycle_registration(actor uuid,rid uuid,p_email text,p_first text,p_last text,p_role text,e jsonb,p_photo boolean default false) returns uuid
language plpgsql volatile security definer set search_path='' as $$
declare k text;who uuid;origin uuid;pid uuid;ref uuid;now_ms bigint;display text;
begin
 perform cms_private.require_current_cycle_administrator(actor);
 now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 if jsonb_typeof(e) is distinct from 'object' or not(e ?& array['mode','case','subjectId','originCycleId','reference','observedAtMs','validUntilMs'])
  or e-array['mode','case','subjectId','originCycleId','reference','observedAtMs','validUntilMs']<>'{}'::jsonb
  or e->>'mode' is distinct from 'synthetic-only' or e->>'case' not in ('terminal-owned','unmanaged-qualified')
  or e->>'case' is null or (e->>'observedAtMs')::bigint>now_ms or (e->>'observedAtMs')::bigint<0 or (e->>'validUntilMs')::bigint<=now_ms
  or (e->>'validUntilMs')::bigint-(e->>'observedAtMs')::bigint not between 1 and 86400000 then raise exception 'Qualified synthetic decision required' using errcode='23514';end if;
 who:=(e->>'subjectId')::uuid;origin:=(e->>'originCycleId')::uuid;ref:=(e->>'reference')::uuid;
 if p_photo is null or who is null or ref is null or who='00000000-0000-0000-0000-000000000000'::uuid or ref='00000000-0000-0000-0000-000000000000'::uuid
  or rid is null or rid='00000000-0000-0000-0000-000000000000'::uuid or p_email is null or p_email<>btrim(p_email)
  or length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or p_email ~ '[[:cntrl:]]'
  or p_first is null or p_first='' or p_first<>btrim(p_first) or p_last is null or p_last<>btrim(p_last)
  or p_role is null or p_role not in ('student','administrator') then raise exception 'Invalid explicit registration' using errcode='22023';end if;
 display:=concat_ws(' ',p_first,nullif(p_last,''));
 if length(display)>200 or display ~ '[[:cntrl:]]' then raise exception 'Invalid names' using errcode='22023';end if;
 k:=translate(p_email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz');
 if row_security_active('auth.users'::regclass) or not exists(select 1 from auth.users u where u.id=who and u.email=p_email)
  or exists(select 1 from cms_private.cycle_auth_links where subject_id=who and is_current)
  or exists(select 1 from cms_private.registration_email_ownership where email_key=k collate "C" and not released) then raise exception 'Existing/divergent current ownership' using errcode='23514';end if;
 if e->>'case'='terminal-owned' then
  if origin is null or not exists(select 1 from cms_private.cycle_auth_links l join cms_private.user_lifecycle_terminals t on t.profile_id=l.cycle_id
   join cms_private.registration_email_ownership o on o.cycle_id=l.cycle_id where l.cycle_id=origin and l.subject_id=who and not l.is_current and o.released and o.email_key=k collate "C") then raise exception 'Historical subject provenance required' using errcode='23514';end if;
 elsif origin is not null or exists(select 1 from cms_private.cycle_auth_links where subject_id=who) or exists(select 1 from public.accounts where user_id=who) then raise exception 'Not an unmanaged subject' using errcode='23514';end if;
 insert into cms_private.user_registration_intents(registration_id,actor_user_id,email,display_name,intended_role,photo_requested,first_name,last_name)
  values(rid,actor,p_email,display,p_role,p_photo,p_first,p_last);
 select profile_id into strict pid from cms_private.user_profiles where registration_id=rid;
 insert into cms_private.cycle_evidence_bindings(reference,cycle_id,registration_id,purpose) values(ref,pid,rid,'register');
 insert into cms_private.cycle_reconciliation_decisions(evidence_id,cycle_id,subject_id,origin_cycle_id,actor_user_id,origin_case,expected_version,observed_at_ms,valid_until_ms,evidence_mode)
  values(ref,pid,who,origin,actor,e->>'case',1,(e->>'observedAtMs')::bigint,(e->>'validUntilMs')::bigint,'synthetic-only');
 return pid;
end;$$;

create function cms_private.cycle_provenance_snapshot(pid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare p cms_private.user_profiles;a cms_private.cycle_accounts;v cms_private.cycle_invitation_provenance;t cms_private.admin_invitation_attempts;c cms_private.cycle_invitation_challenges;who uuid;
begin
 perform cms_private.assert_cycle_subject_mapping();
 select * into strict p from cms_private.user_profiles where profile_id=pid;
 select * into strict a from cms_private.cycle_accounts where cycle_id=pid;
 if p.registration_id is null then raise exception 'No registration origin for invitation' using errcode='23514';end if;
 select * into t from cms_private.admin_invitation_attempts where registration_id=p.registration_id order by version desc limit 1;
 if t.attempt_id is not null then
  select * into v from cms_private.cycle_invitation_provenance where attempt_id=t.attempt_id;
  select * into c from cms_private.cycle_invitation_challenges where attempt_id=t.attempt_id;
  if v.attempt_id is null or c.attempt_id is null then raise exception 'Legacy attempt requires explicit reconciliation' using errcode='55000';end if;
 end if;
 select subject_id into who from cms_private.cycle_auth_links where cycle_id=pid;
 who:=coalesce(who,v.subject_id,(select subject_id from cms_private.cycle_reconciliation_decisions where cycle_id=pid));
 return jsonb_build_object('cycleId',pid,'registrationId',p.registration_id,'profileVersion',p.version,'intendedRole',a.role,'subjectId',who,
 'linked',exists(select 1 from cms_private.cycle_auth_links where cycle_id=pid and is_current),'terminal',exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=pid),
 'currentAttempt',case when t.attempt_id is null then null else jsonb_build_object('attemptId',t.attempt_id,'version',t.version,'state',t.state,
  'challengeState',c.state,'digest',c.digest,'issuedAtMs',c.issued_at_ms,'expiresAtMs',c.expires_at_ms) end);
end;$$;

create function cms_private.coordinate_cycle_identity_invitation(w jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text:=w->>'action';actor uuid:=(w->>'actorUserId')::uuid;pid uuid:=(w->>'cycleId')::uuid;
 op uuid:=(w->>'operationId')::uuid;aid uuid:=(w->>'attemptId')::uuid;prior uuid:=(w->>'previousAttemptId')::uuid;
 p cms_private.user_profiles;a cms_private.cycle_accounts;t cms_private.admin_invitation_attempts;
 v cms_private.cycle_invitation_provenance;c cms_private.cycle_invitation_challenges;e jsonb;who uuid;ref uuid;now_ms bigint;next_version integer;expected_keys text[];k text;next_challenge_state text;
begin
 expected_keys:=case action when 'inspect' then array['action','actorUserId','cycleId','operationId','mode']
 when 'reserve' then array['action','actorUserId','cycleId','operationId','mode','expectedVersion','attemptId','version','previousAttemptId','digest','issuedAtMs','expiresAtMs','observation']
 when 'verify' then array['action','actorUserId','cycleId','operationId','mode','expectedVersion','attemptId','version','digest','observation']
 when 'revoke' then array['action','actorUserId','cycleId','operationId','mode','expectedVersion','attemptId','version']
 else array['action','actorUserId','cycleId','operationId','mode','expectedVersion','attemptId','version','observation'] end;
 if jsonb_typeof(w) is distinct from 'object' or action is null or action not in ('inspect','reserve','record','resolve','bind','verify','revoke')
  or not(w ?& expected_keys) or w-expected_keys<>'{}'::jsonb or w->>'mode' is distinct from 'synthetic-only'
  or pid is null or op is null or op='00000000-0000-0000-0000-000000000000'::uuid then raise exception 'Invalid private command' using errcode='22023';end if;
 perform cms_private.require_current_cycle_administrator(actor);
 select * into strict p from cms_private.user_profiles where profile_id=pid for update nowait;
 select * into strict a from cms_private.cycle_accounts where cycle_id=pid for update nowait;
 if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=pid) then raise exception 'Terminal cycle' using errcode='22024',detail='cycle-terminal';end if;
 if p.registration_id is null or a.status<>'pending_invitation' then raise exception 'Pending registered cycle required' using errcode='23514';end if;
 if action='inspect' then return jsonb_build_object('action',action,'actorUserId',actor,'operationId',op,'snapshot',cms_private.cycle_provenance_snapshot(pid));end if;
 if (w->>'expectedVersion')::integer is distinct from p.version then raise exception 'Stale profile version' using errcode='40001';end if;
 select email_key into strict k from cms_private.registration_email_ownership where cycle_id=pid and not released;
 select * into t from cms_private.admin_invitation_attempts where registration_id=p.registration_id order by version desc limit 1 for update nowait;
 now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 if exists(select 1 from cms_private.cycle_identity_operation_receipts where operation_id=op and command=action) then raise exception 'Recorded operation; reconcile no retry' using errcode='23505';end if;
 if action='revoke' then
  if t.attempt_id is distinct from aid or t.version is distinct from (w->>'version')::integer then raise exception 'Stale attempt' using errcode='40001';end if;
  update cms_private.cycle_invitation_challenges set state='revoked' where attempt_id=aid and state in ('reserved','issued','verified','uncertain');
  if not found then raise exception 'Challenge not revocable' using errcode='23514';end if;
  insert into cms_private.cycle_identity_operation_receipts(operation_id,actor_user_id,cycle_id,attempt_id,command) values(op,actor,pid,aid,action);
  return jsonb_build_object('action',action,'actorUserId',actor,'operationId',op,'snapshot',cms_private.cycle_provenance_snapshot(pid));
 end if;
 e:=w->'observation';
 if jsonb_typeof(e) is distinct from 'object' or not(e ?& array['case','subjectId','reference','observedAtMs','validUntilMs','effect'])
  or e-array['case','subjectId','reference','observedAtMs','validUntilMs','effect']<>'{}'::jsonb or e->>'case' is null
  or e->>'effect' is null or e->>'effect' not in ('confirmed','none','indeterminate')
  or (e->>'observedAtMs')::bigint is null or (e->>'validUntilMs')::bigint is null or (e->>'observedAtMs')::bigint<0
  or (e->>'observedAtMs')::bigint>now_ms or (e->>'validUntilMs')::bigint<=now_ms
  or (e->>'validUntilMs')::bigint-(e->>'observedAtMs')::bigint not between 1 and 86400000 then raise exception 'Current qualified observation required' using errcode='23514';end if;
 who:=(e->>'subjectId')::uuid;ref:=(e->>'reference')::uuid;
 if ref is null or ref='00000000-0000-0000-0000-000000000000'::uuid or who='00000000-0000-0000-0000-000000000000'::uuid then raise exception 'Invalid evidence reference' using errcode='22023';end if;
 insert into cms_private.cycle_evidence_bindings(reference,cycle_id,registration_id,attempt_id,version,purpose) values(ref,pid,p.registration_id,aid,(w->>'version')::integer,action);
 if action='reserve' then
  if aid is null or aid='00000000-0000-0000-0000-000000000000'::uuid or t.attempt_id is distinct from prior then raise exception 'Attempt CAS conflict' using errcode='40001';end if;
  if t.attempt_id is not null then
   select * into v from cms_private.cycle_invitation_provenance where attempt_id=t.attempt_id for update nowait;
   if v.attempt_id is null or t.state not in ('failed','expired','confirmed') or v.effect='indeterminate' then raise exception 'Prior external result requires reconciliation' using errcode='55000';end if;
  end if;
  next_version:=coalesce(t.version,0)+1;
  if (w->>'version')::integer is distinct from next_version or w->>'digest' is null or w->>'digest' !~ '^[0-9a-f]{64}$'
   or (w->>'issuedAtMs')::bigint is null or (w->>'expiresAtMs')::bigint is null or (w->>'issuedAtMs')::bigint>now_ms
   or (w->>'issuedAtMs')::bigint<0 or (w->>'expiresAtMs')::bigint<=now_ms
   or (w->>'expiresAtMs')::bigint-(w->>'issuedAtMs')::bigint not between 1000 and 86400000 then raise exception 'Invalid challenge contract' using errcode='22023';end if;
  if e->>'case'='absent' then
   if who is not null or e->>'effect'<>'none' or exists(select 1 from auth.users where translate(email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C") then raise exception 'Absence not established' using errcode='23514';end if;
  elsif e->>'case'='owned-current' then
   if who is null or e->>'effect'<>'confirmed' or not exists(select 1 from cms_private.cycle_auth_links where cycle_id=pid and subject_id=who and is_current)
    or t.state is distinct from 'confirmed' or v.subject_id is distinct from who or v.effect<>'confirmed'
    or not exists(select 1 from auth.users where id=who and email=(select email from cms_private.user_registration_intents where registration_id=p.registration_id)) then raise exception 'Current cycle ownership required' using errcode='23514';end if;
  elsif e->>'case' in ('terminal-owned','unmanaged-qualified') then
   if who is null or e->>'effect'<>'confirmed' or not exists(select 1 from cms_private.cycle_reconciliation_decisions d where d.cycle_id=pid and d.subject_id=who and d.origin_case=e->>'case'
     and d.valid_until_ms>now_ms and d.expected_version<=p.version) then raise exception 'Explicit reconciliation decision required' using errcode='23514';end if;
   if not exists(select 1 from auth.users where id=who and email=(select email from cms_private.user_registration_intents where registration_id=p.registration_id))
    or exists(select 1 from cms_private.cycle_auth_links where subject_id=who and is_current and cycle_id<>pid) then raise exception 'Subject unavailable' using errcode='23514';end if;
  else raise exception 'Identity cannot progress' using errcode='23514';end if;
  if t.attempt_id is not null then
   update cms_private.admin_invitation_attempts set cms_superseded=true where attempt_id=t.attempt_id;
   update cms_private.cycle_invitation_challenges set state='superseded' where attempt_id=t.attempt_id and state<>'consumed';
  end if;
  insert into cms_private.admin_invitation_attempts(attempt_id,registration_id,version,actor_user_id,updated_by,state,auth_user_id)
   values(aid,p.registration_id,next_version,actor,actor,'processing',who);
  insert into cms_private.cycle_invitation_provenance(attempt_id,cycle_id,registration_id,version,operation_id,origin_case,origin_reference,subject_id,effect,evidence_mode)
   values(aid,pid,p.registration_id,next_version,op,e->>'case',ref,who,'none','synthetic-only');
  insert into cms_private.cycle_invitation_challenges(attempt_id,digest,issued_at_ms,expires_at_ms,state)
   values(aid,w->>'digest',(w->>'issuedAtMs')::bigint,(w->>'expiresAtMs')::bigint,'reserved');
 else
  if t.attempt_id is distinct from aid or t.version is distinct from (w->>'version')::integer or t.cms_superseded then raise exception 'Stale/current attempt mismatch' using errcode='40001';end if;
  select * into strict v from cms_private.cycle_invitation_provenance where attempt_id=aid and cycle_id=pid for update nowait;
  select * into strict c from cms_private.cycle_invitation_challenges where attempt_id=aid for update nowait;
  if action not in ('record','resolve') and (c.state in ('expired','revoked','superseded','consumed') or c.expires_at_ms<=now_ms) then raise exception 'Expired/terminal challenge' using errcode='22024',detail='challenge-ineligible';end if;
  if action in ('record','resolve') then
   -- Audit knowledge may progress without restoring an ineligible challenge.
   -- Terminal cycles/superseded attempts were refused above; no history bypass.
   next_challenge_state:=case when c.state='revoked' then 'revoked' when c.expires_at_ms<=now_ms or c.state='expired' then 'expired' else null end;
   if (action='record' and (t.state<>'processing' or t.actor_user_id<>actor or c.state not in ('reserved','expired','revoked')))
    or (action='resolve' and (t.state not in ('processing','partial','uncertain') or c.state not in ('reserved','uncertain','expired','revoked'))) then raise exception 'Observation CAS mismatch' using errcode='40001';end if;
   if v.subject_id is not null and who is distinct from v.subject_id and e->>'effect'<>'none' then raise exception 'Cannot replace subject' using errcode='23514';end if;
   if v.effect='confirmed' and e->>'effect'<>'confirmed' then raise exception 'Known external effect cannot be erased' using errcode='23514';end if;
   if e->>'case'='no-effect' then
    if who is not null or e->>'effect'<>'none' or v.effect='confirmed' then raise exception 'No-effect contradicts known effect' using errcode='23514';end if;
    update cms_private.admin_invitation_attempts set state='failed',updated_by=actor,updated_at=clock_timestamp() where attempt_id=aid;
    update cms_private.cycle_invitation_provenance set effect='none',provider_reference=ref where attempt_id=aid;
    next_challenge_state:=coalesce(next_challenge_state,'revoked');
   elsif e->>'case'='indeterminate' then
    if e->>'effect'<>'indeterminate' then raise exception 'Invalid indetermination' using errcode='23514';end if;
    update cms_private.admin_invitation_attempts set state='uncertain',updated_by=actor,updated_at=clock_timestamp() where attempt_id=aid and state<>'uncertain';
    update cms_private.cycle_invitation_provenance set effect='indeterminate' where attempt_id=aid;
    next_challenge_state:=coalesce(next_challenge_state,'uncertain');
   elsif e->>'case'='identity-only' then
    if who is null or e->>'effect'<>'confirmed' or (v.origin_case='absent' and exists(select 1 from cms_private.cycle_auth_links where subject_id=who)) or not exists(select 1 from auth.users where id=who and email=(select email from cms_private.user_registration_intents where registration_id=p.registration_id))
     or exists(select 1 from cms_private.cycle_auth_links where subject_id=who and is_current and cycle_id<>pid) then raise exception 'Partial identity evidence conflict' using errcode='23514';end if;
    update cms_private.admin_invitation_attempts set state='partial',auth_user_id=who,updated_by=actor,updated_at=clock_timestamp() where attempt_id=aid and state<>'partial';
    update cms_private.cycle_invitation_provenance set effect='confirmed',subject_id=who,provider_reference=coalesce(provider_reference,ref) where attempt_id=aid;
    next_challenge_state:=coalesce(next_challenge_state,'uncertain');
   elsif e->>'case' in ('created-by-attempt','terminal-owned','unmanaged-qualified','owned-current') then
    if who is null or e->>'effect'<>'confirmed' or not exists(select 1 from auth.users where id=who and email=(select email from cms_private.user_registration_intents where registration_id=p.registration_id))
     or exists(select 1 from cms_private.cycle_auth_links where subject_id=who and is_current and cycle_id<>pid)
     or (v.origin_case='absent' and (e->>'case'<>'created-by-attempt' or exists(select 1 from cms_private.cycle_auth_links where subject_id=who))) or (v.origin_case<>'absent' and (e->>'case'<>v.origin_case or who is distinct from v.subject_id)) then raise exception 'Qualified current subject required' using errcode='23514';end if;
    update cms_private.admin_invitation_attempts set state='confirmed',auth_user_id=who,updated_by=actor,updated_at=clock_timestamp() where attempt_id=aid;
    update cms_private.cycle_invitation_provenance set effect='confirmed',subject_id=who,provider_reference=coalesce(provider_reference,ref),acceptance_reference=ref where attempt_id=aid;
    next_challenge_state:=coalesce(next_challenge_state,'issued');
   else raise exception 'Unsupported external observation' using errcode='23514';end if;
   update cms_private.cycle_invitation_challenges set state=next_challenge_state where attempt_id=aid and state is distinct from next_challenge_state;
  elsif action='bind' then
   if t.state<>'confirmed' or v.effect<>'confirmed' or who is distinct from v.subject_id or e->>'effect'<>'confirmed'
    or e->>'case' not in ('created-by-attempt','terminal-owned','unmanaged-qualified','owned-current') then raise exception 'Qualified identity binding required' using errcode='23514';end if;
   if exists(select 1 from cms_private.cycle_auth_links where cycle_id=pid) then raise exception 'Binding already recorded; reconcile, no replay' using errcode='23505';end if;
   insert into cms_private.cycle_auth_links(cycle_id,subject_id,is_current,provenance_reference,evidence_mode) values(pid,who,true,v.provider_reference,'synthetic-only');
  elsif action='verify' then
   if c.state<>'issued' or t.state<>'confirmed' or v.effect<>'confirmed' or v.subject_id is distinct from who
    or e->>'case'<>'verification' or e->>'effect'<>'confirmed' or w->>'digest' is distinct from c.digest
    or not exists(select 1 from cms_private.cycle_auth_links where cycle_id=pid and subject_id=who and is_current) then raise exception 'Current challenge and Auth evidence required' using errcode='23514';end if;
   insert into cms_private.cycle_invitation_verifications(evidence_id,attempt_id,cycle_id,version,subject_id,profile_version,verified_at_ms,valid_until_ms)
    values(ref,aid,pid,t.version,who,p.version,now_ms,least(c.expires_at_ms,(e->>'validUntilMs')::bigint));
   update cms_private.cycle_invitation_challenges set state='verified' where attempt_id=aid;
  end if;
 end if;
 insert into cms_private.cycle_identity_operation_receipts(operation_id,actor_user_id,cycle_id,attempt_id,command) values(op,actor,pid,aid,action);
 return jsonb_build_object('action',action,'actorUserId',actor,'operationId',op,'snapshot',cms_private.cycle_provenance_snapshot(pid));
end;$$;

create or replace function cms_private.guard_admin_invitation_attempt() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if TG_OP='INSERT' and new.cms_superseded then raise exception 'New attempt cannot start superseded' using errcode='23514';end if;
 if TG_OP='UPDATE' and new.cms_superseded is distinct from old.cms_superseded then
  if old.cms_superseded or not new.cms_superseded
   or (to_jsonb(new)-'cms_superseded') is distinct from (to_jsonb(old)-'cms_superseded')
   or old.state not in ('failed','expired','confirmed')
   or not exists(select 1 from cms_private.cycle_invitation_provenance v where v.attempt_id=old.attempt_id and v.effect<>'indeterminate') then
   raise exception 'Unsafe supersession; external reconciliation required' using errcode='23514';end if;
  return new;
 end if;
 if TG_OP='UPDATE' and old.cms_superseded then raise exception 'Superseded attempt immutable' using errcode='22024';end if;

 if TG_OP='DELETE' then raise exception 'Invitation history preserved' using errcode='42501';end if;
 if TG_OP='INSERT' then
  if new.state<>'processing' or new.updated_by<>new.actor_user_id then raise exception 'Invalid initial attempt' using errcode='23514';end if;
 else
  if (new.attempt_id,new.registration_id,new.version,new.actor_user_id,new.created_at)
   is distinct from (old.attempt_id,old.registration_id,old.version,old.actor_user_id,old.created_at)
   or (old.auth_user_id is not null and new.auth_user_id is distinct from old.auth_user_id)
   or not ((old.state='processing' and new.state in ('confirmed','failed','partial','uncertain','blocked'))
     or (old.state='uncertain' and (new.state in ('confirmed','failed','blocked') or (new.state='partial' and exists(select 1 from cms_private.cycle_invitation_provenance where attempt_id=old.attempt_id))))
     or (old.state='partial' and new.state in ('confirmed','blocked'))
     or (old.state='confirmed' and new.state='expired')) then
   raise exception 'Invalid invitation transition' using errcode='23514';end if;
 end if;
 return new;
end;
$$;

create function cms_private.guard_cycle_challenge_state() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='INSERT' then
  if new.state<>'reserved' then raise exception 'Challenge must start reserved' using errcode='23514';end if;
 elsif (new.attempt_id,new.digest,new.issued_at_ms,new.expires_at_ms) is distinct from (old.attempt_id,old.digest,old.issued_at_ms,old.expires_at_ms)
  or not ((old.state='reserved' and new.state in ('issued','revoked','uncertain','expired','superseded'))
   or (old.state='issued' and new.state in ('verified','revoked','expired','superseded'))
   or (old.state='verified' and new.state in ('consumed','revoked','expired','superseded'))
   or (old.state='uncertain' and new.state in ('issued','revoked','expired'))
   or (old.state in ('revoked','expired') and new.state='superseded')) then raise exception 'Invalid/terminal challenge transition' using errcode='22024';end if;
 return new;
end;$$;
create trigger cycle_challenge_state_guard before insert or update on cms_private.cycle_invitation_challenges for each row execute function cms_private.guard_cycle_challenge_state();

-- Future I-03 transaction must create a qualified completion receipt, update
-- cycle account/membership and consume together. No writer of that receipt or
-- new-cycle active state exists in this increment.
create table cms_private.cycle_activation_receipts (
 evidence_id uuid primary key references cms_private.cycle_invitation_verifications(evidence_id),
 cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),
 attempt_id uuid not null unique references cms_private.cycle_invitation_provenance(attempt_id),
 operation_id uuid not null unique
);
create function cms_private.consume_verified_cycle_invitation(eid uuid,op uuid) returns void
language plpgsql volatile security definer set search_path='' as $$
declare e cms_private.cycle_invitation_verifications;p cms_private.user_profiles;a cms_private.cycle_accounts;
 t cms_private.admin_invitation_attempts;c cms_private.cycle_invitation_challenges;now_ms bigint;
begin
 if current_setting('transaction_isolation')<>'read committed' or current_setting('transaction_read_only')<>'off' then raise exception 'Owned RC transaction required' using errcode='25000';end if;
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 select * into strict e from cms_private.cycle_invitation_verifications where evidence_id=eid for update nowait;
 select * into strict p from cms_private.user_profiles where profile_id=e.cycle_id for update nowait;
 select * into strict a from cms_private.cycle_accounts where cycle_id=e.cycle_id for update nowait;
 select * into strict t from cms_private.admin_invitation_attempts where attempt_id=e.attempt_id for update nowait;
 select * into strict c from cms_private.cycle_invitation_challenges where attempt_id=e.attempt_id for update nowait;
 now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 if op is null or op='00000000-0000-0000-0000-000000000000'::uuid or exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=p.profile_id)
  or t.cms_superseded or t.version<>e.version or t.version<>(select max(version) from cms_private.admin_invitation_attempts where registration_id=p.registration_id)
  or p.version<>e.profile_version or t.state<>'confirmed' or c.state<>'verified' or c.expires_at_ms<=now_ms or e.valid_until_ms<=now_ms
  or not exists(select 1 from cms_private.cycle_auth_links where cycle_id=e.cycle_id and subject_id=e.subject_id and is_current) then raise exception 'Stale/terminal evidence' using errcode='22024';end if;
 if a.status<>'active' or not exists(select 1 from cms_private.cycle_activation_receipts r where r.evidence_id=eid and r.cycle_id=e.cycle_id and r.attempt_id=e.attempt_id and r.operation_id=op)
  or (a.role='administrator') is distinct from exists(select 1 from cms_private.cycle_memberships where cycle_id=e.cycle_id and subject_id=e.subject_id) then
  raise exception 'Final qualified activation transaction required; not implemented in Increment 02' using errcode='55000';end if;
 insert into cms_private.cycle_invitation_consumptions(evidence_id,attempt_id,cycle_id,operation_id,consumed_at_ms) values(eid,e.attempt_id,e.cycle_id,op,now_ms);
 update cms_private.cycle_invitation_challenges set state='consumed' where attempt_id=e.attempt_id and state='verified';
 if not found then raise exception 'Consumption CAS conflict' using errcode='40001';end if;
end;$$;
create function cms_private.guard_cycle_finalization_receipt() returns trigger
language plpgsql security definer set search_path='' as $$
declare now_ms bigint;
begin
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 if not exists(select 1 from cms_private.cycle_invitation_verifications e join cms_private.cycle_accounts a using(cycle_id)
  join cms_private.cycle_auth_links l using(cycle_id,subject_id) join cms_private.user_profiles p on p.profile_id=e.cycle_id
  join cms_private.admin_invitation_attempts t on t.attempt_id=e.attempt_id
  join cms_private.cycle_invitation_challenges c on c.attempt_id=e.attempt_id
  where e.evidence_id=new.evidence_id and e.cycle_id=new.cycle_id and e.attempt_id=new.attempt_id and l.is_current and a.status='active'
   and p.version=e.profile_version and not t.cms_superseded and t.state='confirmed' and t.version=e.version
   and t.version=(select max(version) from cms_private.admin_invitation_attempts where registration_id=p.registration_id)
   and e.valid_until_ms>now_ms and c.expires_at_ms>now_ms and c.state='verified'
   and (a.role='administrator')=exists(select 1 from cms_private.cycle_memberships m where m.cycle_id=e.cycle_id and m.subject_id=e.subject_id)
   and not exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=e.cycle_id)) then raise exception 'Qualified final activation state required' using errcode='55000';end if;
 if TG_TABLE_NAME='cycle_invitation_consumptions' and not exists(select 1 from cms_private.cycle_activation_receipts r
  where r.evidence_id=new.evidence_id and r.cycle_id=new.cycle_id and r.attempt_id=new.attempt_id and r.operation_id=new.operation_id) then raise exception 'Activation receipt required in same transaction' using errcode='55000';end if;
 return new;
end;$$;
create trigger cycle_final_receipt_guard before insert on cms_private.cycle_activation_receipts for each row execute function cms_private.guard_cycle_finalization_receipt();
create trigger cycle_consumption_guard before insert on cms_private.cycle_invitation_consumptions for each row execute function cms_private.guard_cycle_finalization_receipt();

create function cms_private.expire_cycle_invitation(aid uuid) returns void
language plpgsql volatile security definer set search_path='' as $$
begin
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 update cms_private.cycle_invitation_challenges set state='expired' where attempt_id=aid and expires_at_ms<=floor(extract(epoch from clock_timestamp())*1000)::bigint and state in ('reserved','issued','verified','uncertain');
 if not found then raise exception 'Not expired/current' using errcode='23514';end if;
end;$$;

create function cms_private.assert_cycle_invitation_catalog() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform cms_private.assert_cycle_subject_mapping();
 if exists(select 1 from cms_private.cycle_invitation_provenance v join cms_private.cycle_accounts a using(cycle_id)
  join cms_private.admin_invitation_attempts t using(attempt_id) where v.registration_id is distinct from a.registration_id or v.registration_id<>t.registration_id or v.version<>t.version
   or (v.effect='confirmed' and (v.subject_id is null or v.provider_reference is null)) or (t.state='confirmed' and v.acceptance_reference is null))
 or exists(select 1 from cms_private.cycle_evidence_bindings e join cms_private.cycle_invitation_provenance v on v.attempt_id=e.attempt_id where (e.cycle_id,e.registration_id,e.version) is distinct from (v.cycle_id,v.registration_id,v.version))
 or exists(select 1 from cms_private.cycle_identity_operation_receipts x join cms_private.cycle_invitation_provenance v using(attempt_id) where x.cycle_id<>v.cycle_id)
 or exists(select 1 from cms_private.cycle_invitation_verifications e join cms_private.cycle_invitation_provenance v using(attempt_id)
  where (e.cycle_id,e.version,e.subject_id) is distinct from (v.cycle_id,v.version,v.subject_id))
 or exists(select 1 from cms_private.cycle_invitation_consumptions x join cms_private.cycle_invitation_verifications e using(evidence_id)
  where (x.attempt_id,x.cycle_id) is distinct from (e.attempt_id,e.cycle_id)
   or not exists(select 1 from cms_private.cycle_invitation_challenges c where c.attempt_id=x.attempt_id and c.state='consumed')
   or not exists(select 1 from cms_private.cycle_activation_receipts r where r.evidence_id=e.evidence_id and r.cycle_id=e.cycle_id and r.attempt_id=e.attempt_id and r.operation_id=x.operation_id))
 or exists(select 1 from cms_private.cycle_activation_receipts r where not exists(select 1 from cms_private.cycle_invitation_consumptions x where x.evidence_id=r.evidence_id and x.cycle_id=r.cycle_id and x.attempt_id=r.attempt_id and x.operation_id=r.operation_id))
 or exists(select 1 from cms_private.cycle_invitation_challenges c where c.state='consumed' and not exists(select 1 from cms_private.cycle_invitation_consumptions x where x.attempt_id=c.attempt_id)) then
  raise exception 'Cycle invitation integrity mismatch' using errcode='23514';end if;
 return null;
end;$$;

-- Existing code that identifies an account only via profile.account_user_id is
-- blocked for a new-model link. Do not pick the historical account for that UUID.
create function cms_private.require_legacy_cycle_target(rid uuid,pid uuid,target text) returns void
language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select 1 from cms_private.cycle_accounts a join cms_private.cycle_auth_links l using(cycle_id)
  where a.legacy_account_user_id is null and (a.registration_id=rid or a.cycle_id=pid or target='intent:'||a.registration_id::text or target='account:'||l.subject_id::text))
  or exists(select 1 from cms_private.cycle_invitation_provenance where registration_id=rid or cycle_id=pid) then
  raise exception 'Use cycle-aware coordinator; legacy projection/activation blocked' using errcode='55000';end if;
end;$$;
create function cms_private.require_legacy_cycle_directory() returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select 1 from cms_private.cycle_accounts a join cms_private.cycle_auth_links l using(cycle_id) where a.legacy_account_user_id is null and l.is_current) then raise exception 'Directory requires cycle-aware projection before exposure' using errcode='55000';end if;
 return true;
end;$$;

create function cms_private.read_cycle_account_authority(subject uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a cms_private.cycle_accounts;l cms_private.cycle_auth_links;member boolean;
begin
 perform cms_private.assert_cycle_subject_mapping();
 select * into l from cms_private.cycle_auth_links where subject_id=subject and is_current;
 if l.cycle_id is not null then
  select * into strict a from cms_private.cycle_accounts where cycle_id=l.cycle_id;
  if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=l.cycle_id) then raise exception 'Terminal current mapping' using errcode='55000';end if;
 end if;
 member:=exists(select 1 from cms_private.cycle_memberships where cycle_id=l.cycle_id and subject_id=subject);
 return jsonb_build_object('kind','read','membership',case when member then jsonb_build_object('user_id',subject) else null end,
  'account',case when a.cycle_id is null then null else jsonb_build_object('user_id',subject,'role',a.role,'status',a.status) end);
end;$$;

create function cms_private.coordinate_new_cycle_cancel(w jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid:=(w->>'actorUserId')::uuid;pid uuid:=(w->>'profileId')::uuid;op uuid:=(w->>'operationId')::uuid;p cms_private.user_profiles;subject uuid;pending boolean;
begin
 if jsonb_typeof(w) is distinct from 'object' or not(w ?& array['action','actorUserId','targetId','profileId','expectedVersion','confirmed','operationId'])
  or w-array['action','actorUserId','targetId','profileId','expectedVersion','confirmed','operationId']<>'{}'::jsonb or w->>'action'<>'cancel' or w->'confirmed' is distinct from 'true'::jsonb
  or op is null or op='00000000-0000-0000-0000-000000000000'::uuid then raise exception 'Explicit cancellation required' using errcode='22023';end if;
 perform cms_private.require_current_cycle_administrator(actor);
 select * into strict p from cms_private.user_profiles where profile_id=pid for update nowait;
 select subject_id into strict subject from cms_private.cycle_auth_links where cycle_id=pid and is_current;
 if subject=actor then raise exception 'Own account protected' using errcode='42501';end if;
 if p.version is distinct from (w->>'expectedVersion')::integer or w->>'targetId' is distinct from 'account:'||subject::text then raise exception 'Stale cancellation target/version' using errcode='40001';end if;
 if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=pid) then raise exception 'Already terminal' using errcode='22024';end if;
 if not exists(select 1 from cms_private.cycle_accounts where cycle_id=pid and legacy_account_user_id is null and status='pending_invitation')
  or exists(select 1 from cms_private.cycle_memberships where cycle_id=pid) then raise exception 'Pending nonadmitted cycle required' using errcode='23514';end if;
 pending:=exists(select 1 from cms_private.cycle_invitation_provenance where cycle_id=pid and effect<>'none')
  or exists(select 1 from cms_private.cycle_invitation_challenges where attempt_id in(select attempt_id from cms_private.cycle_invitation_provenance where cycle_id=pid) and state in ('reserved','issued','verified','uncertain'));
 update cms_private.user_profiles set version=version+1 where profile_id=pid returning * into p;
 insert into cms_private.user_lifecycle_terminals(profile_id,operation_id,actor_user_id,target_id,state,before_status,version,external_reconciliation_required)
 values(pid,op,actor,w->>'targetId','cancelled','pending_invitation',p.version,pending);
 insert into cms_private.user_lifecycle_receipts(operation_id,actor_user_id,profile_id,command,request,result)
 values(op,actor,pid,'cancel',w,jsonb_build_object('kind','terminal','state','cancelled','version',p.version,'operationId',op,'actorUserId',actor,'targetId',w->>'targetId','profileId',pid,'externalReconciliationRequired',pending));
 return (select result from cms_private.user_lifecycle_receipts where operation_id=op);
end;$$;

create function cms_private.guard_cycle_provenance_history() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if (new.attempt_id,new.cycle_id,new.registration_id,new.version,new.operation_id,new.origin_case,new.origin_reference,new.evidence_mode)
  is distinct from (old.attempt_id,old.cycle_id,old.registration_id,old.version,old.operation_id,old.origin_case,old.origin_reference,old.evidence_mode)
  or (old.subject_id is not null and new.subject_id is distinct from old.subject_id)
  or (old.provider_reference is not null and new.provider_reference is distinct from old.provider_reference)
  or (old.acceptance_reference is not null and new.acceptance_reference is distinct from old.acceptance_reference)
  or (old.effect='confirmed' and (to_jsonb(new)-'acceptance_reference') is distinct from (to_jsonb(old)-'acceptance_reference')) then raise exception 'Provenance history immutable' using errcode='23514';end if;
 return new;
end;$$;
create trigger cycle_provenance_immutable before update on cms_private.cycle_invitation_provenance for each row execute function cms_private.guard_cycle_provenance_history();

-- Explicit compatibility gate; original contained contract preserved.
create or replace function cms_private.coordinate_account_activation(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text;actor uuid;rid uuid;e jsonb;eid uuid;who uuid;
 reg cms_private.user_registration_intents;a cms_private.admin_invitation_attempts;
 l cms_private.account_registration_links;target public.accounts;saved cms_private.account_activation_receipts;
 result jsonb;member boolean;expected text[];
begin
 if p->>'action' is distinct from 'inspect' then raise exception 'Use cycle-aware provenance; legacy progression disabled' using errcode='0A000';end if;
 perform cms_private.require_legacy_cycle_target((p->>'registrationId')::uuid,null,null);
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

-- Explicit compatibility gate; original contained contract preserved.
create or replace function cms_private.coordinate_admin_invitation(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid; reg_id uuid; next_id uuid; action text; prior uuid; observation jsonb; who uuid;
 reg cms_private.user_registration_intents; a cms_private.admin_invitation_attempts;
 prior_id uuid; next_version integer; legacy_conflict boolean:=false; k text; expected_keys text[];
begin
 if p->>'action' is distinct from 'inspect' then raise exception 'Use cycle-aware provenance; legacy progression disabled' using errcode='0A000';end if;
 perform cms_private.require_legacy_cycle_target((p->>'registrationId')::uuid,null,null);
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

-- Explicit compatibility gate; original contained contract preserved.
create or replace function cms_private.coordinate_user_profile(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text;actor uuid;pid uuid;b jsonb;o cms_private.profile_photo_attempts;
 profile cms_private.user_profiles;photo cms_private.profile_photo_attempts;expected text[];operation uuid;outcome text;
begin
 perform cms_private.require_legacy_cycle_target(null,(p->>'profileId')::uuid,null);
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

-- Explicit compatibility gate; original contained contract preserved.
create or replace function cms_private.coordinate_admin_user_edit(w jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text:=w->>'action';actor uuid:=(w->>'actorUserId')::uuid;target text:=w->>'targetId';
 op uuid:=(w->>'operationId')::uuid;expected integer:=(w->>'expectedVersion')::integer;
 p cms_private.user_profiles;a public.accounts;d jsonb;patch jsonb;first text;last text;new_role text;
 b jsonb;e cms_private.user_edit_photo_attempts;result jsonb;changed boolean:=false;names_changed boolean:=false;keys text[];prior jsonb;photo_request jsonb;continuation jsonb;
begin
 perform cms_private.require_legacy_cycle_target(null,null,w->>'targetId');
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

-- Explicit compatibility gate; original contained contract preserved.
create or replace function cms_private.coordinate_user_lifecycle(w jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text:=w->>'action';actor uuid:=(w->>'actorUserId')::uuid;pid uuid:=(w->>'profileId')::uuid;
 op uuid:=(w->>'operationId')::uuid;target text:=w->>'targetId';expected integer:=(w->>'expectedVersion')::integer;
 p cms_private.user_profiles;d jsonb;status text;role text;pending boolean;result jsonb;state text;k text;classification text;
begin
 perform cms_private.assert_cycle_subject_mapping();
 if w->>'action'='cancel' and exists(select 1 from cms_private.cycle_accounts a join cms_private.cycle_auth_links l using(cycle_id) where a.cycle_id=(w->>'profileId')::uuid and a.legacy_account_user_id is null and l.is_current) then
  return cms_private.coordinate_new_cycle_cancel(w);
 end if;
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

create or replace function cms_private.read_admin_user_list(p_actor uuid,p_query text,p_filter text,p_page integer) returns jsonb
language sql stable security definer set search_path='' as $$
 with authorized as materialized (
  select a.user_id from public.accounts a join public.cms_admins m using(user_id)
   where a.user_id=p_actor and a.role='administrator' and a.status='active'
    and cms_private.account_cycle_is_consistent(p_actor) and cms_private.require_legacy_cycle_directory()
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

create or replace function cms_private.admin_user_edit_detail(p_actor uuid,p_target text) returns jsonb
language sql stable security definer set search_path='' as $$
 with authorized as materialized (
  select a.user_id from public.accounts a join public.cms_admins m using(user_id)
   where a.user_id=p_actor and a.role='administrator' and a.status='active'
    and cms_private.account_cycle_is_consistent(p_actor) and cms_private.require_legacy_cycle_directory()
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

do $reader$
begin
 if to_regprocedure('cms_private.read_current_account(uuid)') is not null then
  execute $ddl$create or replace function cms_private.read_current_account(p_actor uuid) returns jsonb
  language sql stable security definer set search_path='' as $body$select cms_private.read_cycle_account_authority(p_actor);$body$ $ddl$;
 end if;
end;$reader$;

do $reader$
begin
 if to_regprocedure('cms_private.read_administrative_account(uuid)') is not null then
  execute $ddl$create or replace function cms_private.read_administrative_account(p_actor uuid) returns jsonb
  language sql stable security definer set search_path='' as $body$select cms_private.read_cycle_account_authority(p_actor);$body$ $ddl$;
 end if;
end;$reader$;

-- No ambiguous Auth-only selection by direct legacy student channels.
create or replace function cms_private.account_cycle_is_consistent(p_actor uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 perform cms_private.assert_registration_cycle_ownership();
 perform cms_private.assert_cycle_subject_mapping();
 if exists(select 1 from cms_private.cycle_auth_links l join cms_private.cycle_accounts a using(cycle_id)
  where l.subject_id=p_actor and l.is_current and a.legacy_account_user_id is null) then raise exception 'Cycle-aware channel required before admission' using errcode='55000';end if;
 return true;
end;$$;

do $containment$
declare name text;r record;f record;owner_id oid;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 foreach name in array array['cycle_accounts','cycle_auth_links','cycle_memberships','cycle_reconciliation_decisions','cycle_invitation_provenance','cycle_invitation_challenges',
  'cycle_invitation_verifications','cycle_invitation_consumptions','cycle_activation_receipts','cycle_identity_operation_receipts','cycle_evidence_bindings'] loop
  execute format('alter table cms_private.%I enable row level security',name);
  execute format('revoke all on cms_private.%I from public,anon,authenticated,service_role',name);
  if name<>'cycle_memberships' then
   execute format('create trigger cycle_history_preserved before delete or truncate on cms_private.%I for each statement execute function cms_private.preserve_account_management_receipt()',name);
  else
   execute format('create trigger cycle_history_no_truncate before truncate on cms_private.%I for each statement execute function cms_private.preserve_account_management_receipt()',name);
  end if;
  if name in ('cycle_reconciliation_decisions','cycle_invitation_verifications','cycle_invitation_consumptions','cycle_activation_receipts','cycle_identity_operation_receipts','cycle_evidence_bindings') then
   execute format('create trigger cycle_evidence_immutable before update on cms_private.%I for each statement execute function cms_private.preserve_account_management_receipt()',name);
  end if;
  execute format('create constraint trigger i02_cycle_consistency after insert or update or delete on cms_private.%I deferrable initially deferred for each row execute function cms_private.assert_cycle_invitation_catalog()',name);
  for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop execute format('revoke all on cms_private.%I from %I',name,r.rolname);end loop;
  if exists(select 1 from pg_class c,lateral aclexplode(c.relacl) x where c.oid=('cms_private.'||name)::regclass and x.grantee<>owner_id) then raise exception 'Unexpected relation default ACL';end if;
 end loop;
 -- Include source relations: source state or late old writers may not leave an
 -- incoherent mapping. No Auth schema trigger/ownership is assumed.
 foreach name in array array['public.accounts','public.cms_admins','cms_private.user_profiles','cms_private.admin_invitation_attempts','cms_private.user_lifecycle_terminals'] loop
  execute format('create constraint trigger i02_source_consistency after insert or update or delete on %s deferrable initially deferred for each row execute function cms_private.assert_cycle_invitation_catalog()',name);
 end loop;
 for f in select oid::regprocedure as signature from pg_proc where pronamespace='cms_private'::regnamespace and proname in
  ('assert_cycle_subject_mapping','guard_cycle_account_state','sync_legacy_cycle_state','initialize_cycle_account','follow_legacy_cycle_link','archive_terminal_cycle_subject',
   'guard_cycle_subject_link','guard_cycle_membership','sync_legacy_cycle_membership','require_current_cycle_administrator','reserve_reconciled_cycle_registration',
   'cycle_provenance_snapshot','coordinate_cycle_identity_invitation','guard_cycle_challenge_state','consume_verified_cycle_invitation','expire_cycle_invitation',
   'assert_cycle_invitation_catalog','guard_cycle_finalization_receipt','require_legacy_cycle_target','require_legacy_cycle_directory','read_cycle_account_authority','coordinate_new_cycle_cancel','guard_cycle_provenance_history') loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);
  for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop execute format('revoke all on function %s from %I',f.signature,r.rolname);end loop;
  if exists(select 1 from pg_proc p,lateral aclexplode(p.proacl) x where p.oid=f.signature::oid and x.grantee<>owner_id) then raise exception 'Unexpected function default ACL';end if;
 end loop;
end;$containment$;
select cms_private.assert_cycle_subject_mapping();
commit;
