-- I-03 CONTAINED / UNAPPLIED. Synthetic evidence only. No Auth/Storage calls,
-- grants, session backfill, operational binding, retry or deployment permission.
begin;
lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
lock table cms_private.cycle_accounts,cms_private.cycle_auth_links,cms_private.cycle_memberships,
 cms_private.user_profiles,cms_private.admin_invitation_attempts in share row exclusive mode nowait;
do $gate$
declare owner_id oid;r record;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 if owner_id<>current_user::regrole then raise exception 'Qualified common owner required' using errcode='42501';end if;
 perform cms_private.assert_registration_cycle_ownership();perform cms_private.assert_cycle_subject_mapping();
 for r in select * from pg_class where oid in ('public.accounts'::regclass,'public.cms_admins'::regclass,'cms_private.user_profiles'::regclass,
 'cms_private.cycle_accounts'::regclass,'cms_private.cycle_auth_links'::regclass,'cms_private.cycle_memberships'::regclass) loop
  if r.relowner<>owner_id or not r.relrowsecurity or row_security_active(r.oid) then raise exception 'Qualified owner/visibility required' using errcode='55000';end if;
 end loop;
 for r in with recursive reachable(oid) as (
 select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\'
 union select m.roleid from pg_auth_members m join reachable x on m.member=x.oid
 ) select p.* from pg_roles p join reachable x on x.oid=p.oid loop
  if r.oid=owner_id or r.rolsuper or r.rolcreaterole or has_schema_privilege(r.oid,'cms_private','CREATE') then raise exception 'Untrusted owner reachability' using errcode='42501';end if;
 end loop;
end;$gate$;

-- Current membership projection retains its row on deactivation. History is
-- additionally keyed by cycle/generation; never delete history to reuse Auth ID.
alter table cms_private.cycle_memberships add column is_active boolean not null default true;
create table cms_private.cycle_access_state(
 cycle_id uuid primary key references cms_private.cycle_accounts(cycle_id),
 generation bigint not null check(generation>0),epoch bigint not null check(epoch>0),
 phase text not null check(phase in ('initial','eligible','awaiting-auth','reactivation-pending','closed'))
);
create table cms_private.cycle_access_epochs(
 cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),epoch bigint not null check(epoch>0),generation bigint not null check(generation>0),
 reason text not null check(reason in ('backfill','initial','reactivation','role-change')),opened_at_ms bigint not null check(opened_at_ms>=0),closed_at_ms bigint,
 authorized_by uuid,authorizer_cycle_id uuid references cms_private.cycle_accounts(cycle_id),authorizer_generation bigint,authorizer_epoch bigint,authorizer_legacy_generation bigint,
 primary key(cycle_id,epoch),check(closed_at_ms is null or closed_at_ms>=opened_at_ms),
 check((reason='reactivation')=(authorized_by is not null and authorizer_cycle_id is not null and authorizer_generation is not null and authorizer_epoch is not null))
);
create table cms_private.cycle_membership_periods(
 cycle_id uuid not null, generation bigint not null check(generation>0),subject_id uuid not null,role text not null check(role in ('student','administrator')),
 membership_at_open boolean not null,opened_at_ms bigint not null,closed_at_ms bigint,
 primary key(cycle_id,generation),foreign key(cycle_id,subject_id) references cms_private.cycle_auth_links(cycle_id,subject_id),
 check(not membership_at_open or role='administrator'),check(closed_at_ms is null or closed_at_ms>=opened_at_ms)
);
create table cms_private.cycle_completion_authorizations(
 cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),attempt_id uuid not null references cms_private.cycle_invitation_provenance(attempt_id),
 operation_id uuid primary key,actor_user_id uuid not null,actor_cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),
 actor_generation bigint not null,actor_epoch bigint not null,actor_legacy_generation bigint,profile_version integer not null,attempt_version integer not null,
 created_at_ms bigint not null,valid_until_ms bigint not null,check(valid_until_ms>created_at_ms)
);
create table cms_private.cycle_auth_captures(
 capture_id uuid primary key,cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),subject_id uuid not null references auth.users(id) on delete restrict,
 profile_version integer not null check(profile_version>0),generation bigint not null check(generation>0),epoch bigint not null check(epoch>0),
 mode text not null check(mode in ('initial','admit')),captured_at_ms bigint not null,valid_until_ms bigint not null,legacy_generation bigint,
 attempt_id uuid references cms_private.cycle_invitation_provenance(attempt_id),attempt_version integer,
 check(valid_until_ms-captured_at_ms between 1000 and 86400000),check((mode='initial' and attempt_id is not null and attempt_version is not null and attempt_version>0) or (mode='admit' and attempt_id is null and attempt_version is null))
);
create table cms_private.cycle_auth_evidence(
 reference uuid primary key,capture_id uuid not null unique references cms_private.cycle_auth_captures(capture_id),
 cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),subject_id uuid not null references auth.users(id) on delete restrict,
 kind text not null check(kind in ('password-grant','initial-completion')),session_id uuid,session_created_at_ms bigint,
 started_at_ms bigint not null,completed_at_ms bigint not null,expires_at_ms bigint not null,transaction_id text not null,
 check(completed_at_ms>=started_at_ms and expires_at_ms>completed_at_ms and expires_at_ms-started_at_ms<=86400000),
 check((kind='password-grant' and session_id is not null and session_created_at_ms is not null) or (kind='initial-completion' and session_id is null and session_created_at_ms is null))
);
create table cms_private.cycle_session_admissions(
 session_id uuid primary key,subject_id uuid not null,cycle_id uuid not null,epoch bigint not null,generation bigint not null,
 evidence_reference uuid not null unique references cms_private.cycle_auth_evidence(reference),operation_id uuid not null unique,
 admitted_at_ms bigint not null,expires_at_ms bigint not null,legacy_generation bigint,
 foreign key(cycle_id,subject_id) references cms_private.cycle_auth_links(cycle_id,subject_id),
 foreign key(cycle_id,epoch) references cms_private.cycle_access_epochs(cycle_id,epoch),check(expires_at_ms>admitted_at_ms)
);
create table cms_private.cycle_session_revocations(
 session_id uuid primary key,subject_id uuid not null,operation_id uuid not null unique,revoked_at_ms bigint not null
);
create table cms_private.cycle_access_receipts(
 operation_id uuid primary key,cycle_id uuid not null references cms_private.cycle_accounts(cycle_id),
 action text not null check(action in ('bind','complete','admit','disable','reactivate','change-role','logout')),
 actor_user_id uuid,actor_session_id uuid,transaction_id text not null,result jsonb not null,
 unique(cycle_id,transaction_id)
);

-- Bootstrap state/counters by existing immutable cycle references. No session,
-- password-grant proof, admission or completion authorization is fabricated.
insert into cms_private.cycle_access_state(cycle_id,generation,epoch,phase)
 select a.cycle_id,1,1,case when t.profile_id is not null or a.status='disabled' then 'closed' when a.status='active' then 'eligible' else 'initial' end
 from cms_private.cycle_accounts a left join cms_private.user_lifecycle_terminals t on t.profile_id=a.cycle_id;
insert into cms_private.cycle_access_epochs(cycle_id,epoch,generation,reason,opened_at_ms,closed_at_ms)
 select cycle_id,epoch,generation,'backfill',floor(extract(epoch from transaction_timestamp())*1000)::bigint,
 case when phase='closed' then floor(extract(epoch from transaction_timestamp())*1000)::bigint else null end from cms_private.cycle_access_state;
insert into cms_private.cycle_membership_periods(cycle_id,generation,subject_id,role,membership_at_open,opened_at_ms,closed_at_ms)
 select a.cycle_id,s.generation,l.subject_id,a.role,coalesce(m.is_active,false),e.opened_at_ms,e.closed_at_ms from cms_private.cycle_accounts a
 join cms_private.cycle_access_state s using(cycle_id) join cms_private.cycle_access_epochs e using(cycle_id,epoch)
 join cms_private.cycle_auth_links l using(cycle_id) left join cms_private.cycle_memberships m using(cycle_id,subject_id);

-- Existing optional ALS remains a revocation authority, never an admission
-- fallback. A separate cycle generation never inherits a historical subject's
-- membership counter. FORCE RLS incompatibility refuses, never disables RLS.
create function cms_private.cycle_legacy_generation(subject uuid) returns bigint
language plpgsql stable security definer set search_path='' as $$
declare result bigint;
begin
 if to_regclass('cms_private.cms_membership_generations') is null then return null;end if;
 if row_security_active(to_regclass('cms_private.cms_membership_generations')) then raise exception 'Qualified core visibility required' using errcode='55000';end if;
 execute 'select generation from cms_private.cms_membership_generations where user_id=$1' into result using subject;return result;
end;$$;
create function cms_private.cycle_core_session_rejected(subject uuid,sid uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare denied boolean;
begin
 if to_regclass('cms_private.cms_session_revocations') is null then return false;end if;
 if row_security_active(to_regclass('cms_private.cms_session_revocations')) then raise exception 'Qualified core revocation visibility required' using errcode='55000';end if;
 execute 'select exists(select 1 from cms_private.cms_session_revocations where session_id=$1)' into denied using sid;return denied;
end;$$;
create function cms_private.cycle_core_session_used(sid uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare used boolean;
begin
 if to_regclass('cms_private.cms_issuance_consumption') is null then return false;end if;
 if row_security_active(to_regclass('cms_private.cms_issuance_consumption')) then raise exception 'Qualified core consumption visibility required' using errcode='55000';end if;
 execute 'select exists(select 1 from cms_private.cms_issuance_consumption where session_id=$1)' into used using sid;return used;
end;$$;
create function cms_private.cycle_session_admitted(subject uuid,sid uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare r cms_private.cycle_session_admissions;now_ms bigint;
begin
 if subject is null or sid is null then return false;end if;
 perform cms_private.assert_cycle_subject_mapping();
 select x.* into r from cms_private.cycle_session_admissions x join cms_private.cycle_auth_links l using(cycle_id,subject_id)
  join cms_private.cycle_access_state s using(cycle_id) join cms_private.cycle_accounts a using(cycle_id)
  join cms_private.cycle_access_epochs e on e.cycle_id=s.cycle_id and e.epoch=s.epoch
 where x.session_id=sid and x.subject_id=subject and l.is_current and a.status='active' and s.phase='eligible'
  and x.epoch=s.epoch and x.generation=s.generation and e.generation=s.generation and e.closed_at_ms is null
  and not exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=x.cycle_id)
  and (a.role='administrator')=exists(select 1 from cms_private.cycle_memberships m where m.cycle_id=a.cycle_id and m.subject_id=subject and m.is_active);
 now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 return r.session_id is not null and r.expires_at_ms>now_ms and not cms_private.cycle_core_session_rejected(subject,sid)
  and r.legacy_generation is not distinct from cms_private.cycle_legacy_generation(subject)
  and not exists(select 1 from cms_private.cycle_session_revocations where session_id=sid);
end;$$;
create function cms_private.lock_cycle_core_authority(subject uuid) returns void
language plpgsql volatile security definer set search_path='' as $$
begin
 -- Same native membership -> generation order as the existing revocation core.
 perform 1 from public.cms_admins where user_id=subject for update nowait;
 if to_regclass('cms_private.cms_membership_generations') is not null then
  if row_security_active(to_regclass('cms_private.cms_membership_generations')) then raise exception 'Qualified core generation visibility required' using errcode='55000';end if;
  execute 'select 1 from cms_private.cms_membership_generations where user_id=$1 for update nowait' using subject;
 end if;
 if to_regclass('cms_private.cms_session_revocations') is not null then
  if row_security_active(to_regclass('cms_private.cms_session_revocations')) then raise exception 'Qualified core session visibility required' using errcode='55000';end if;
  execute 'lock table cms_private.cms_session_revocations in share row exclusive mode nowait';
 end if;
 if to_regclass('cms_private.cms_issuance_consumption') is not null then
  if row_security_active(to_regclass('cms_private.cms_issuance_consumption')) then raise exception 'Qualified core consumption visibility required' using errcode='55000';end if;
  execute 'lock table cms_private.cms_issuance_consumption in share row exclusive mode nowait';
 end if;
end;$$;
create function cms_private.require_cycle_session_administrator(subject uuid,sid uuid) returns uuid
language plpgsql volatile security definer set search_path='' as $$
declare pid uuid;
begin
 if current_setting('transaction_isolation')<>'read committed' or current_setting('transaction_read_only')<>'off' then raise exception 'Owned RC transaction required' using errcode='25000';end if;
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 select l.cycle_id into pid from cms_private.cycle_auth_links l join cms_private.cycle_accounts a using(cycle_id)
 where l.subject_id=subject and l.is_current and a.role='administrator' and a.status='active' for update of a nowait;
 perform cms_private.lock_cycle_core_authority(subject);
 if pid is null or not cms_private.cycle_session_admitted(subject,sid) then raise exception 'Current admitted administrator required' using errcode='42501';end if;
 return pid;
end;$$;
create function cms_private.cycle_completion_authorized(pid uuid,aid uuid,expected_profile_version integer) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 return exists(select 1 from cms_private.cycle_completion_authorizations z join cms_private.cycle_auth_links l on l.cycle_id=z.actor_cycle_id and l.subject_id=z.actor_user_id
 join cms_private.cycle_accounts a on a.cycle_id=z.actor_cycle_id join cms_private.cycle_access_state s on s.cycle_id=z.actor_cycle_id
 -- ONE logical approval must satisfy scope, bind receipt and current authority.
 -- Its operation is the earlier explicit bind, not the automatic completion ID.
 join cms_private.user_profiles p on p.profile_id=z.cycle_id and p.version=z.profile_version and p.version=expected_profile_version
 join cms_private.admin_invitation_attempts t on t.attempt_id=z.attempt_id and t.registration_id=p.registration_id and t.version=z.attempt_version
 join cms_private.cycle_invitation_provenance v on v.attempt_id=t.attempt_id and v.cycle_id=z.cycle_id and v.registration_id=p.registration_id and v.version=t.version
 join cms_private.cycle_access_receipts r on r.operation_id=z.operation_id and r.cycle_id=z.cycle_id and r.actor_user_id=z.actor_user_id and r.action='bind'
 where r.result#>>'{snapshot,cycleId}'=z.cycle_id::text and r.result#>>'{snapshot,profileVersion}'=z.profile_version::text
  and r.result#>>'{snapshot,subjectId}'=v.subject_id::text
  and r.result#>>'{snapshot,attempt,registrationId}'=p.registration_id::text
  and r.result#>>'{snapshot,attempt,attemptId}'=z.attempt_id::text
  and r.result#>>'{snapshot,attempt,version}'=z.attempt_version::text
  and t.state='confirmed' and not t.cms_superseded
  and t.version=(select max(x.version) from cms_private.admin_invitation_attempts x where x.registration_id=p.registration_id)
  and z.created_at_ms<=floor(extract(epoch from clock_timestamp())*1000)::bigint
  and z.cycle_id=pid and z.attempt_id=aid and z.valid_until_ms>floor(extract(epoch from clock_timestamp())*1000)::bigint
  and l.is_current and a.status='active' and a.role='administrator' and s.phase='eligible' and s.generation=z.actor_generation and s.epoch=z.actor_epoch
  and z.actor_legacy_generation is not distinct from cms_private.cycle_legacy_generation(z.actor_user_id)
  and exists(select 1 from cms_private.cycle_memberships m where m.cycle_id=z.actor_cycle_id and m.subject_id=z.actor_user_id and m.is_active)
  and not exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=z.actor_cycle_id));
end;$$;

create or replace function cms_private.assert_cycle_subject_mapping() returns void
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
  join cms_private.cycle_memberships c using(cycle_id,subject_id) where c.is_active and l.subject_id=m.user_id and l.is_current and a.legacy_account_user_id=m.user_id and a.status='active' and a.role='administrator'))
 or exists(select 1 from cms_private.cycle_accounts a join cms_private.cycle_auth_links l using(cycle_id)
  where l.is_current and a.status='active' and (a.role='administrator') is distinct from exists(select 1 from cms_private.cycle_memberships m where m.cycle_id=a.cycle_id and m.subject_id=l.subject_id and m.is_active))
 or exists(select 1 from cms_private.cycle_memberships m join cms_private.cycle_auth_links l using(cycle_id,subject_id) join cms_private.cycle_accounts a using(cycle_id)
  where m.is_active and (not l.is_current or a.role<>'administrator' or a.status<>'active' or exists(select 1 from cms_private.user_lifecycle_terminals t where t.profile_id=a.cycle_id))) then
  raise exception 'Ambiguous/inconsistent cycle subject mapping' using errcode='23514';end if;
end;$$;

create or replace function cms_private.consume_verified_cycle_invitation(eid uuid,op uuid) returns void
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
  or (a.role='administrator') is distinct from exists(select 1 from cms_private.cycle_memberships where cycle_id=e.cycle_id and subject_id=e.subject_id and is_active) then
  raise exception 'Final qualified activation transaction required; not implemented in Increment 02' using errcode='55000';end if;
 insert into cms_private.cycle_invitation_consumptions(evidence_id,attempt_id,cycle_id,operation_id,consumed_at_ms) values(eid,e.attempt_id,e.cycle_id,op,now_ms);
 update cms_private.cycle_invitation_challenges set state='consumed' where attempt_id=e.attempt_id and state='verified';
 if not found then raise exception 'Consumption CAS conflict' using errcode='40001';end if;
end;$$;

create or replace function cms_private.guard_cycle_finalization_receipt() returns trigger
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
   and (a.role='administrator')=exists(select 1 from cms_private.cycle_memberships m where m.cycle_id=e.cycle_id and m.subject_id=e.subject_id and m.is_active)
   and not exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=e.cycle_id)) then raise exception 'Qualified final activation state required' using errcode='55000';end if;
 if TG_TABLE_NAME='cycle_invitation_consumptions' and not exists(select 1 from cms_private.cycle_activation_receipts r
  where r.evidence_id=new.evidence_id and r.cycle_id=new.cycle_id and r.attempt_id=new.attempt_id and r.operation_id=new.operation_id) then raise exception 'Activation receipt required in same transaction' using errcode='55000';end if;
 return new;
end;$$;

-- A receipt created by this transaction authorizes a single guarded transition;
-- historical receipts cannot be replayed as authority. Runtime gets no table DML.
create function cms_private.cycle_transition_recorded(pid uuid,role_name text,status_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from cms_private.cycle_access_receipts r where r.cycle_id=pid and r.transaction_id=pg_current_xact_id()::text
  and r.result#>>'{snapshot,role}'=role_name and r.result#>>'{snapshot,status}'=status_name);
$$;
create or replace function cms_private.guard_cycle_account_state() returns trigger
language plpgsql security definer set search_path='' as $$
declare p cms_private.user_profiles;a public.accounts;i cms_private.user_registration_intents;
begin
 select * into strict p from cms_private.user_profiles where profile_id=new.cycle_id;
 if (new.registration_id,new.legacy_account_user_id) is distinct from (p.registration_id,p.account_user_id) then raise exception 'Cycle identity mismatch' using errcode='23514';end if;
 if TG_OP='UPDATE' and (new.cycle_id,new.registration_id,new.legacy_account_user_id) is distinct from (old.cycle_id,old.registration_id,old.legacy_account_user_id) then raise exception 'Immutable cycle account identity' using errcode='23514';end if;
 if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=new.cycle_id) then raise exception 'Terminal cycle preserved' using errcode='22024';end if;
 if new.legacy_account_user_id is not null then
  select * into strict a from public.accounts where user_id=new.legacy_account_user_id;
  if (new.role,new.status) is distinct from (a.role,a.status) then raise exception 'Legacy account mismatch' using errcode='23514';end if;
 end if;
 if TG_OP='INSERT' then
  if new.legacy_account_user_id is null then select * into strict i from cms_private.user_registration_intents where registration_id=new.registration_id;
   if new.status<>'pending_invitation' or new.role<>i.intended_role then raise exception 'Initial cycle must remain pending' using errcode='23514';end if;end if;
 elsif (new.role,new.status) is distinct from (old.role,old.status) and not cms_private.cycle_transition_recorded(new.cycle_id,new.role,new.status) then
  raise exception 'Qualified cycle transition receipt required' using errcode='42501';
 end if;
 return new;
end;$$;
create or replace function cms_private.guard_cycle_membership() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='DELETE' then raise exception 'Cycle membership history preserved' using errcode='42501';end if;
 if TG_OP='UPDATE' and (new.cycle_id,new.subject_id) is distinct from (old.cycle_id,old.subject_id) then raise exception 'Membership identity immutable' using errcode='23514';end if;
 if not exists(select 1 from cms_private.cycle_access_receipts r where r.cycle_id=new.cycle_id and r.transaction_id=pg_current_xact_id()::text)
  or (new.is_active and not exists(select 1 from cms_private.cycle_accounts a join cms_private.cycle_auth_links l using(cycle_id)
   where a.cycle_id=new.cycle_id and l.subject_id=new.subject_id and l.is_current and a.status='active' and a.role='administrator'
    and not exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=a.cycle_id))) then raise exception 'Qualified membership transition required' using errcode='42501';end if;
 return new;
end;$$;
create or replace function cms_private.sync_legacy_cycle_membership() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='DELETE' then update cms_private.cycle_memberships set is_active=false where cycle_id in(select cycle_id from cms_private.cycle_accounts where legacy_account_user_id=old.user_id);return old;end if;
 insert into cms_private.cycle_memberships(cycle_id,subject_id,is_active) select cycle_id,subject_id,true from cms_private.cycle_auth_links where subject_id=new.user_id and is_current
 on conflict(cycle_id) do update set is_active=true;return new;
end;$$;
create function cms_private.initialize_cycle_access_state() returns trigger
language plpgsql security definer set search_path='' as $$
declare n bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 insert into cms_private.cycle_access_state(cycle_id,generation,epoch,phase) values(new.profile_id,1,1,'initial');
 insert into cms_private.cycle_access_epochs(cycle_id,epoch,generation,reason,opened_at_ms) values(new.profile_id,1,1,'initial',n);return new;
end;$$;
create trigger z03_cycle_access_created after insert on cms_private.user_profiles for each row execute function cms_private.initialize_cycle_access_state();
create function cms_private.close_terminal_cycle_access() returns trigger
language plpgsql security definer set search_path='' as $$
declare n bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 update cms_private.cycle_access_epochs set closed_at_ms=greatest(n,opened_at_ms) where cycle_id=new.profile_id and closed_at_ms is null;
 update cms_private.cycle_membership_periods set closed_at_ms=greatest(n,opened_at_ms) where cycle_id=new.profile_id and closed_at_ms is null;
 update cms_private.cycle_access_state set generation=generation+1,phase='closed' where cycle_id=new.profile_id;
 if exists(select 1 from cms_private.cycle_memberships where cycle_id=new.profile_id and is_active) then raise exception 'Terminal must not retain active membership' using errcode='23514';end if;
 return new;
end;$$;
create trigger z03_terminal_cycle_closed after insert on cms_private.user_lifecycle_terminals for each row execute function cms_private.close_terminal_cycle_access();
create function cms_private.guard_cycle_epoch_update() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if (to_jsonb(new)-'closed_at_ms') is distinct from (to_jsonb(old)-'closed_at_ms') or old.closed_at_ms is not null or new.closed_at_ms is null then raise exception 'Epoch/membership history immutable' using errcode='23514';end if;
 return new;
end;$$;
create trigger cycle_epoch_close_only before update on cms_private.cycle_access_epochs for each row execute function cms_private.guard_cycle_epoch_update();
create trigger cycle_period_close_only before update on cms_private.cycle_membership_periods for each row execute function cms_private.guard_cycle_epoch_update();

create function cms_private.cycle_access_snapshot(pid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare p cms_private.user_profiles;a cms_private.cycle_accounts;s cms_private.cycle_access_state;t cms_private.admin_invitation_attempts;c cms_private.cycle_invitation_challenges;who uuid;
begin
 perform cms_private.assert_cycle_subject_mapping();
 select * into strict p from cms_private.user_profiles where profile_id=pid;
 select * into strict a from cms_private.cycle_accounts where cycle_id=pid;
 select * into strict s from cms_private.cycle_access_state where cycle_id=pid;
 select subject_id into who from cms_private.cycle_auth_links where cycle_id=pid and is_current;
 if p.registration_id is not null then
  select * into t from cms_private.admin_invitation_attempts where registration_id=p.registration_id order by version desc limit 1;
  if t.attempt_id is not null then
   select * into c from cms_private.cycle_invitation_challenges where attempt_id=t.attempt_id;
   if c.attempt_id is null then raise exception 'Legacy invitation requires qualified migration/reconciliation' using errcode='55000';end if;
   who:=coalesce(who,(select subject_id from cms_private.cycle_invitation_provenance where attempt_id=t.attempt_id));
  end if;
 end if;
 if who is null then raise exception 'Qualified invitation subject required' using errcode='23514';end if;
 return jsonb_build_object('cycleId',pid,'subjectId',who,'profileVersion',p.version,'role',a.role,'status',a.status,
 'membership',exists(select 1 from cms_private.cycle_memberships where cycle_id=pid and subject_id=who and is_active),
 'generation',s.generation::text,'epoch',s.epoch::text,'phase',s.phase,
 'attempt',case when t.attempt_id is null then null else jsonb_build_object('registrationId',p.registration_id,'attemptId',t.attempt_id,'version',t.version,'digest',c.digest,'issuedAtMs',c.issued_at_ms,'expiresAtMs',c.expires_at_ms) end);
end;$$;
create function cms_private.cycle_access_result(action text,op uuid,kind text,pid uuid,cap jsonb,sid uuid,admitted boolean) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('action',action,'operationId',op,'kind',kind,'snapshot',case when pid is null then null else cms_private.cycle_access_snapshot(pid) end,
 'capture',cap,'sessionId',sid,'admission',admitted);
$$;

-- One STABLE statement owns both the eligibility decision and returned cycle
-- snapshot; a volatile multi-statement read could mix epochs across disable/B.
create function cms_private.read_cycle_session_access(w jsonb) returns jsonb
language sql stable security definer set search_path='' as $$
 with eligible as materialized (
  select l.cycle_id from cms_private.cycle_auth_links l
  where l.subject_id=(w->>'subjectId')::uuid and l.is_current
   and cms_private.cycle_session_admitted((w->>'subjectId')::uuid,(w->>'sessionId')::uuid)
 ) select case when exists(select 1 from eligible)
  then cms_private.cycle_access_result('read',(w->>'operationId')::uuid,'snapshot',(select cycle_id from eligible),null,(w->>'sessionId')::uuid,true)
  else cms_private.cycle_access_result('read',(w->>'operationId')::uuid,'denied',null,null,null,false) end;
$$;

-- Apply the account projection only after the transaction has a scoped receipt.
-- No native account/membership is created for a new model cycle. Existing legacy
-- rows are updated through ordinary DML and keep their hooks, FKs and identifiers.
create function cms_private.set_cycle_account(pid uuid,new_role text,new_status text) returns void
language plpgsql volatile security definer set search_path='' as $$
declare legacy uuid;who uuid;
begin
 select legacy_account_user_id into strict legacy from cms_private.cycle_accounts where cycle_id=pid;
 select subject_id into strict who from cms_private.cycle_auth_links where cycle_id=pid and is_current;
 if legacy is not null then
  if new_role<>'administrator' or new_status<>'active' then delete from public.cms_admins where user_id=legacy;end if;
  update public.accounts set role=new_role,status=new_status,updated_at=clock_timestamp() where user_id=legacy;
  if new_role='administrator' and new_status='active' and not exists(select 1 from public.cms_admins where user_id=legacy) then insert into public.cms_admins(user_id) values(legacy);end if;
 else update cms_private.cycle_accounts set role=new_role,status=new_status where cycle_id=pid;end if;
 if new_role='administrator' and new_status='active' then
  insert into cms_private.cycle_memberships(cycle_id,subject_id,is_active) values(pid,who,true) on conflict(cycle_id) do update set is_active=true;
 else update cms_private.cycle_memberships set is_active=false where cycle_id=pid and is_active;end if;
end;$$;

create function cms_private.coordinate_cycle_access(w jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text:=w->>'action';op uuid:=(w->>'operationId')::uuid;pid uuid:=(w->>'cycleId')::uuid;
 actor uuid:=(w->>'actorUserId')::uuid;actor_sid uuid:=(w->>'actorSessionId')::uuid;actor_pid uuid;who uuid;sid uuid;now_ms bigint;
 p cms_private.user_profiles;a cms_private.cycle_accounts;s cms_private.cycle_access_state;e cms_private.cycle_access_epochs;
 cap cms_private.cycle_auth_captures;t cms_private.admin_invitation_attempts;c cms_private.cycle_invitation_challenges;v cms_private.cycle_invitation_provenance;
 proof jsonb;ref uuid;kind text;result jsonb;snapshot jsonb;capture_json jsonb;expected text[];admitted boolean:=false;
 next_role text;next_status text;next_generation bigint;next_epoch bigint;next_phase text;final_kind text;legacy_generation bigint;requested_validity bigint;next_profile_version integer;native_membership boolean;authorization record;
begin
 expected:=case action when 'read' then array['action','operationId','subjectId','sessionId']
 when 'capture' then array['action','operationId','cycleId','expectedVersion','mode','validityMs']
 when 'complete' then array['action','operationId','cycleId','expectedVersion','captureId','proof','digest']
 when 'admit' then array['action','operationId','cycleId','expectedVersion','captureId','proof']
 when 'inspect' then array['action','operationId','cycleId','expectedVersion','actorUserId','actorSessionId']
 when 'bind' then array['action','operationId','cycleId','expectedVersion','actorUserId','actorSessionId','observation']
 when 'logout' then array['action','operationId','cycleId','actorUserId','actorSessionId']
 when 'change-role' then array['action','operationId','cycleId','expectedVersion','actorUserId','actorSessionId','confirmed','role']
 else array['action','operationId','cycleId','expectedVersion','actorUserId','actorSessionId','confirmed'] end;
 if jsonb_typeof(w) is distinct from 'object' or action is null or action not in ('read','capture','complete','admit','inspect','bind','logout','disable','reactivate','change-role')
  or not(w ?& expected) or w-expected<>'{}'::jsonb or op is null or op='00000000-0000-0000-0000-000000000000'::uuid then raise exception 'Invalid private cycle command' using errcode='22023';end if;
 if current_setting('transaction_isolation')<>'read committed' or current_setting('transaction_read_only')<>'off' then raise exception 'Owned RC write transaction required' using errcode='25000';end if;
 if action='read' then return cms_private.read_cycle_session_access(w);end if;
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 if action in ('inspect','bind','disable','reactivate','change-role') then actor_pid:=cms_private.require_cycle_session_administrator(actor,actor_sid);end if;
 select * into strict p from cms_private.user_profiles where profile_id=pid for update nowait;
 select * into strict a from cms_private.cycle_accounts where cycle_id=pid for update nowait;
 select * into strict s from cms_private.cycle_access_state where cycle_id=pid for update nowait;
 if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=pid) then raise exception 'Terminal cycle' using errcode='22024',detail='cycle-terminal';end if;
 if action<>'logout' and p.version is distinct from (w->>'expectedVersion')::integer then raise exception 'Stale cycle profile version' using errcode='40001';end if;
 perform 1 from cms_private.registration_email_ownership where cycle_id=pid and not released for update nowait;
 if not found then raise exception 'Current email ownership required' using errcode='23514';end if;
 now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 select * into strict e from cms_private.cycle_access_epochs where cycle_id=pid and epoch=s.epoch for update nowait;
 if p.registration_id is not null then
  select * into t from cms_private.admin_invitation_attempts where registration_id=p.registration_id order by version desc limit 1 for update nowait;
  if t.attempt_id is not null then
   select * into v from cms_private.cycle_invitation_provenance where attempt_id=t.attempt_id;
   select * into c from cms_private.cycle_invitation_challenges where attempt_id=t.attempt_id for update nowait;
  end if;
 end if;
 snapshot:=cms_private.cycle_access_snapshot(pid);who:=(snapshot->>'subjectId')::uuid;
 perform cms_private.lock_cycle_core_authority(who);
 if action='inspect' then return cms_private.cycle_access_result(action,op,'snapshot',pid,null,null,false);end if;
 if exists(select 1 from cms_private.cycle_access_receipts where operation_id=op) then raise exception 'Historical receipt is not current authority; reconcile, no retry' using errcode='23505';end if;
 if action='bind' then
  if a.status<>'pending_invitation' or s.phase<>'initial' or t.state is distinct from 'confirmed' or t.cms_superseded
   or c.state is distinct from 'issued' or c.expires_at_ms<=now_ms or v.effect is distinct from 'confirmed' then raise exception 'Eligible initial invitation required' using errcode='23514';end if;
  proof:=w->'observation';
  if not exists(select 1 from cms_private.cycle_auth_links where cycle_id=pid) then
   perform cms_private.coordinate_cycle_identity_invitation(jsonb_build_object('action','bind','actorUserId',actor,'cycleId',pid,'operationId',op,'mode','synthetic-only',
    'expectedVersion',p.version,'attemptId',t.attempt_id,'version',t.version,'observation',proof));
  else
   -- Reauthorization of a retained link still demands fresh qualified evidence;
   -- reserve/verify it via the I-02 validator in an isolated SQL subtransaction is
   -- not needed: validate the same exact private observation contract here.
   if jsonb_typeof(proof) is distinct from 'object' or not(proof ?& array['case','subjectId','reference','observedAtMs','validUntilMs','effect'])
    or proof-array['case','subjectId','reference','observedAtMs','validUntilMs','effect']<>'{}'::jsonb
    or proof->>'case' is null or proof->>'case' not in ('created-by-attempt','terminal-owned','unmanaged-qualified','owned-current')
    or proof->>'effect' is distinct from 'confirmed' or (proof->>'subjectId')::uuid is distinct from who
    or (proof->>'observedAtMs')::bigint is null or (proof->>'validUntilMs')::bigint is null
    or (proof->>'observedAtMs')::bigint>now_ms or (proof->>'validUntilMs')::bigint<=now_ms
    or (proof->>'validUntilMs')::bigint-(proof->>'observedAtMs')::bigint not between 1 and 86400000
    or not exists(select 1 from cms_private.cycle_auth_links where cycle_id=pid and subject_id=who and is_current) then raise exception 'Qualified binding evidence required' using errcode='23514';end if;
   insert into cms_private.cycle_evidence_bindings(reference,cycle_id,registration_id,attempt_id,version,purpose) values((proof->>'reference')::uuid,pid,p.registration_id,t.attempt_id,t.version,'bind');
  end if;
  insert into cms_private.cycle_completion_authorizations(cycle_id,attempt_id,operation_id,actor_user_id,actor_cycle_id,actor_generation,actor_epoch,actor_legacy_generation,profile_version,attempt_version,created_at_ms,valid_until_ms)
   values(pid,t.attempt_id,op,actor,actor_pid,(select generation from cms_private.cycle_access_state where cycle_id=actor_pid),(select epoch from cms_private.cycle_access_state where cycle_id=actor_pid),cms_private.cycle_legacy_generation(actor),p.version,t.version,now_ms,c.expires_at_ms);
  insert into cms_private.cycle_membership_periods(cycle_id,generation,subject_id,role,membership_at_open,opened_at_ms)
   values(pid,s.generation,who,a.role,false,now_ms) on conflict(cycle_id,generation) do nothing;
  result:=cms_private.cycle_access_result(action,op,'bound-pending',pid,null,null,false);
  insert into cms_private.cycle_access_receipts values(op,pid,action,actor,actor_sid,pg_current_xact_id()::text,result);return result;
 end if;
 if not exists(select 1 from cms_private.cycle_auth_links where cycle_id=pid and subject_id=who and is_current) then raise exception 'Current cycle binding required' using errcode='23514';end if;
 if action='capture' then
  if w->>'mode' is null or w->>'mode' not in ('initial','admit') then raise exception 'Capture mode required' using errcode='22023';end if;
  requested_validity:=(w->>'validityMs')::bigint;
  if requested_validity is null or requested_validity not between 1000 and 86400000 then raise exception 'Bounded private validity required' using errcode='22023';end if;
  if w->>'mode'='initial' then
   if a.status<>'pending_invitation' or s.phase<>'initial' or t.state is distinct from 'confirmed' or t.cms_superseded
    or c.state not in ('issued','verified') or c.expires_at_ms<=now_ms or not cms_private.cycle_completion_authorized(pid,t.attempt_id,p.version) then raise exception 'Initial completion preconditions absent' using errcode='23514';end if;
  elsif (a.status<>'active' and not(a.status='disabled' and s.phase='reactivation-pending')) or s.phase not in ('eligible','awaiting-auth','reactivation-pending') then raise exception 'Authentication not eligible for this cycle' using errcode='23514';end if;
  insert into cms_private.cycle_auth_captures(capture_id,cycle_id,subject_id,profile_version,generation,epoch,mode,captured_at_ms,valid_until_ms,legacy_generation,attempt_id,attempt_version)
   values(op,pid,who,p.version,s.generation,s.epoch,w->>'mode',now_ms,now_ms+requested_validity,cms_private.cycle_legacy_generation(who),case when w->>'mode'='initial' then t.attempt_id else null end,case when w->>'mode'='initial' then t.version else null end) returning * into cap;
  capture_json:=jsonb_build_object('id',cap.capture_id,'cycleId',pid,'subjectId',who,'profileVersion',p.version,'generation',s.generation::text,'epoch',s.epoch::text,'mode',cap.mode,
   'capturedAtMs',cap.captured_at_ms,'validUntilMs',cap.valid_until_ms,'legacyGeneration',cap.legacy_generation::text,'attempt',snapshot->'attempt');
  return cms_private.cycle_access_result(action,op,'capture',pid,capture_json,null,false);
 end if;
 next_role:=a.role;next_status:=a.status;next_generation:=s.generation;next_epoch:=s.epoch;next_phase:=s.phase;
 if action in ('complete','admit') then
  if action='complete' then
   for authorization in select distinct actor_user_id from cms_private.cycle_completion_authorizations where cycle_id=pid and attempt_id=t.attempt_id order by actor_user_id loop
    perform cms_private.lock_cycle_core_authority(authorization.actor_user_id);
   end loop;
  elsif s.phase='reactivation-pending' then perform cms_private.lock_cycle_core_authority(e.authorized_by);end if;
  select * into strict cap from cms_private.cycle_auth_captures where capture_id=(w->>'captureId')::uuid for update nowait;
  if (cap.cycle_id,cap.subject_id,cap.profile_version,cap.generation,cap.epoch) is distinct from (pid,who,p.version,s.generation,s.epoch)
   or cap.valid_until_ms<=now_ms or e.closed_at_ms is not null or cap.captured_at_ms<e.opened_at_ms
   or cap.legacy_generation is distinct from cms_private.cycle_legacy_generation(who) or cap.mode is distinct from case when action='complete' then 'initial' else 'admit' end then raise exception 'Stale authentication capture' using errcode='40001';end if;
  proof:=w->'proof';kind:=proof->>'kind';ref:=(proof->>'reference')::uuid;sid:=(proof->>'sessionId')::uuid;
  if jsonb_typeof(proof) is distinct from 'object' or not(proof ?& array['kind','reference','subjectId','sessionId','sessionCreatedAtMs','startedAtMs','completedAtMs','expiresAtMs','initialInvitationCompleted','initialPasswordCompleted','live'])
   or proof-array['kind','reference','subjectId','sessionId','sessionCreatedAtMs','startedAtMs','completedAtMs','expiresAtMs','initialInvitationCompleted','initialPasswordCompleted','live']<>'{}'::jsonb
   or kind is null or kind not in ('password-grant','initial-completion') or proof->'live' is distinct from 'true'::jsonb
   or ref is null or ref='00000000-0000-0000-0000-000000000000'::uuid or (proof->>'subjectId')::uuid is distinct from who
   or (proof->>'startedAtMs')::bigint is null or (proof->>'completedAtMs')::bigint is null or (proof->>'expiresAtMs')::bigint is null
   or (proof->>'startedAtMs')::bigint<cap.captured_at_ms or (proof->>'completedAtMs')::bigint<(proof->>'startedAtMs')::bigint
   or (proof->>'completedAtMs')::bigint>now_ms or (proof->>'expiresAtMs')::bigint<=now_ms
   or (proof->>'expiresAtMs')::bigint-(proof->>'startedAtMs')::bigint>86400000 then raise exception 'Qualified observed authentication required' using errcode='23514';end if;
  if kind='password-grant' then
   if sid is null or sid='00000000-0000-0000-0000-000000000000'::uuid or (proof->>'sessionCreatedAtMs')::bigint is null
    or (proof->>'sessionCreatedAtMs')::bigint<cap.captured_at_ms or (proof->>'sessionCreatedAtMs')::bigint>(proof->>'completedAtMs')::bigint
    or cms_private.cycle_core_session_used(sid) or cms_private.cycle_core_session_rejected(who,sid) or exists(select 1 from cms_private.cycle_session_revocations where session_id=sid)
    then raise exception 'Fresh qualified session required' using errcode='23514';end if;
   admitted:=true;
  elsif action<>'complete' or sid is not null or proof->'sessionCreatedAtMs' is distinct from 'null'::jsonb then raise exception 'Initial completion is not a password grant' using errcode='23514';end if;
  if exists(select 1 from cms_private.cycle_evidence_bindings where reference=ref) then raise exception 'Evidence already used' using errcode='23505';end if;
  if action='complete' then
   if a.status<>'pending_invitation' or s.phase<>'initial' or t.attempt_id is distinct from cap.attempt_id or t.version is distinct from cap.attempt_version
    or t.cms_superseded or t.state is distinct from 'confirmed' or v.subject_id is distinct from who or v.effect is distinct from 'confirmed'
    or c.state not in ('issued','verified') or c.expires_at_ms<=now_ms or w->>'digest' is distinct from c.digest
    or proof->'initialInvitationCompleted' is distinct from 'true'::jsonb or proof->'initialPasswordCompleted' is distinct from 'true'::jsonb
    or not cms_private.cycle_completion_authorized(pid,t.attempt_id,p.version) then raise exception 'Qualified initial completion required' using errcode='23514';end if;
   if c.state='verified' then raise exception 'Pre-I03 verification requires fresh cycle completion, no evidence substitution' using errcode='55000';end if;
   next_status:='active';next_phase:=case when admitted then 'eligible' else 'awaiting-auth' end;final_kind:='activated';
  else
   if kind<>'password-grant' or (a.status<>'active' and not(a.status='disabled' and s.phase='reactivation-pending')) or s.phase not in ('eligible','awaiting-auth','reactivation-pending') then raise exception 'Admission requires observed password grant' using errcode='23514';end if;
   if s.phase='reactivation-pending' and not exists(select 1 from cms_private.cycle_auth_links l join cms_private.cycle_access_state z using(cycle_id)
    join cms_private.cycle_accounts x using(cycle_id) where l.cycle_id=e.authorizer_cycle_id and l.subject_id=e.authorized_by and l.is_current and x.status='active' and x.role='administrator'
    and z.generation=e.authorizer_generation and z.epoch=e.authorizer_epoch and e.authorizer_legacy_generation is not distinct from cms_private.cycle_legacy_generation(e.authorized_by) and z.phase='eligible'
    and exists(select 1 from cms_private.cycle_memberships m where m.cycle_id=l.cycle_id and m.is_active)) then raise exception 'Reactivation authorization revoked' using errcode='42501';end if;
   next_status:='active';next_phase:='eligible';final_kind:='admitted';
  end if;
  insert into cms_private.cycle_auth_evidence(reference,capture_id,cycle_id,subject_id,kind,session_id,session_created_at_ms,started_at_ms,completed_at_ms,expires_at_ms,transaction_id)
   values(ref,cap.capture_id,pid,who,kind,sid,(proof->>'sessionCreatedAtMs')::bigint,(proof->>'startedAtMs')::bigint,(proof->>'completedAtMs')::bigint,(proof->>'expiresAtMs')::bigint,pg_current_xact_id()::text);
 elsif action='logout' then
  if actor is distinct from who or not cms_private.cycle_session_admitted(actor,actor_sid) then raise exception 'Current own admitted session required' using errcode='42501';end if;
  insert into cms_private.cycle_session_revocations values(actor_sid,actor,op,now_ms);final_kind:='logged-out';
 else
  if w->'confirmed' is distinct from 'true'::jsonb or actor_pid=pid then raise exception 'Explicit confirmation/own-account protection' using errcode='42501';end if;
  if a.role='administrator' and a.status='active' and (action='disable' or (action='change-role' and w->>'role'<>'administrator'))
   and (select count(*) from cms_private.cycle_accounts x join cms_private.cycle_auth_links l using(cycle_id) join cms_private.cycle_memberships m using(cycle_id,subject_id)
    where x.role='administrator' and x.status='active' and l.is_current and m.is_active)<=1 then raise exception 'Last active administrator protected' using errcode='23514';end if;
  if action='disable' then
   if a.status<>'active' and not(a.status='disabled' and s.phase='reactivation-pending') then raise exception 'Only eligible account can be disabled' using errcode='23514';end if;
   next_status:='disabled';next_generation:=s.generation+1;next_phase:='closed';final_kind:='disabled';
  elsif action='reactivate' then
   if a.status<>'disabled' or s.phase not in ('closed','reactivation-pending') then raise exception 'Only disabled nonterminal account can be reactivated' using errcode='23514';end if;
   next_generation:=s.generation+1;next_epoch:=s.epoch+1;next_phase:='reactivation-pending';final_kind:='reactivation-pending';
  elsif action='change-role' then
   if a.status<>'active' or w->>'role' is null or w->>'role' not in ('student','administrator') or a.role=w->>'role' then raise exception 'Active distinct role required' using errcode='23514';end if;
   next_role:=w->>'role';next_generation:=s.generation+1;next_epoch:=s.epoch+1;next_phase:='awaiting-auth';final_kind:='role-changed';
  end if;
 end if;
 -- Preserve existing account/membership edit-version hooks. Native changes
 -- invalidate once for account state and once for native membership if changed;
 -- new slots invalidate explicitly. Receipt mismatch rolls everything back.
 next_profile_version:=p.version;
 if a.legacy_account_user_id is not null then
  native_membership:=exists(select 1 from public.cms_admins where user_id=a.legacy_account_user_id);
  if action in ('complete','admit','disable','change-role') and (next_role,next_status) is distinct from (a.role,a.status) then
   next_profile_version:=next_profile_version+1;
   if native_membership is distinct from (next_role='administrator' and next_status='active') then next_profile_version:=next_profile_version+1;end if;
  end if;
  if action='reactivate' then next_profile_version:=next_profile_version+1;end if;
 elsif action in ('complete','disable','reactivate','change-role') or (action='admit' and next_status is distinct from a.status) then next_profile_version:=next_profile_version+1;
 end if;
 -- Record the exact intended result in this transaction before guarded DML.
 snapshot:=snapshot||jsonb_build_object('role',next_role,'status',next_status,'membership',next_status='active' and next_role='administrator',
  'generation',next_generation::text,'epoch',next_epoch::text,'phase',next_phase,'profileVersion',next_profile_version);
 result:=jsonb_build_object('action',action,'operationId',op,'kind',final_kind,'snapshot',snapshot,'capture',null,'sessionId',case when admitted then sid else null end,'admission',admitted);
 insert into cms_private.cycle_access_receipts values(op,pid,action,actor,actor_sid,pg_current_xact_id()::text,result);
 if next_generation<>s.generation then
  update cms_private.cycle_membership_periods set closed_at_ms=greatest(now_ms,opened_at_ms) where cycle_id=pid and closed_at_ms is null;
  update cms_private.cycle_access_epochs set closed_at_ms=greatest(now_ms,opened_at_ms) where cycle_id=pid and closed_at_ms is null;
 end if;
 if next_epoch<>s.epoch then
  insert into cms_private.cycle_access_epochs(cycle_id,epoch,generation,reason,opened_at_ms,authorized_by,authorizer_cycle_id,authorizer_generation,authorizer_epoch,authorizer_legacy_generation)
   values(pid,next_epoch,next_generation,case when action='reactivate' then 'reactivation' else 'role-change' end,now_ms,
    case when action='reactivate' then actor else null end,case when action='reactivate' then actor_pid else null end,
    case when action='reactivate' then (select generation from cms_private.cycle_access_state where cycle_id=actor_pid) else null end,
    case when action='reactivate' then (select epoch from cms_private.cycle_access_state where cycle_id=actor_pid) else null end,
    case when action='reactivate' then cms_private.cycle_legacy_generation(actor) else null end);
 end if;
 update cms_private.cycle_access_state set generation=next_generation,epoch=next_epoch,phase=next_phase where cycle_id=pid;
 if action in ('complete','admit','disable','change-role') then perform cms_private.set_cycle_account(pid,next_role,next_status);end if;
 if (a.legacy_account_user_id is null and next_profile_version<>p.version) or action='reactivate' then update cms_private.user_profiles set version=next_profile_version where profile_id=pid;end if;
 if next_generation<>s.generation then
  insert into cms_private.cycle_membership_periods(cycle_id,generation,subject_id,role,membership_at_open,opened_at_ms,closed_at_ms)
   values(pid,next_generation,who,next_role,next_status='active' and next_role='administrator',now_ms,case when next_phase='closed' then now_ms else null end);
 end if;
 if action='complete' then
  -- All four effects are in the SAME transaction: account, membership, evidence
  -- verification/consumption, challenge consumption and completion receipt.
  insert into cms_private.cycle_evidence_bindings(reference,cycle_id,registration_id,attempt_id,version,purpose) values(ref,pid,p.registration_id,t.attempt_id,t.version,'verify');
  insert into cms_private.cycle_invitation_verifications(evidence_id,attempt_id,cycle_id,version,subject_id,profile_version,verified_at_ms,valid_until_ms)
   values(ref,t.attempt_id,pid,t.version,who,next_profile_version,now_ms,least(c.expires_at_ms,(proof->>'expiresAtMs')::bigint));
  update cms_private.cycle_invitation_challenges set state='verified' where attempt_id=t.attempt_id;
  insert into cms_private.cycle_activation_receipts(evidence_id,cycle_id,attempt_id,operation_id) values(ref,pid,t.attempt_id,op);
  perform cms_private.consume_verified_cycle_invitation(ref,op);
 end if;
 if admitted then
  insert into cms_private.cycle_session_admissions(session_id,subject_id,cycle_id,epoch,generation,evidence_reference,operation_id,admitted_at_ms,expires_at_ms,legacy_generation)
   values(sid,who,pid,next_epoch,next_generation,ref,op,now_ms,(proof->>'expiresAtMs')::bigint,cms_private.cycle_legacy_generation(who));
 end if;
 return result;
end;$$;

create function cms_private.guard_cycle_security_state() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='INSERT' then
  if new.generation<>1 or new.epoch<>1 then raise exception 'New cycle starts its own counters' using errcode='23514';end if;return new;
 end if;
 if new.cycle_id<>old.cycle_id or new.generation not in (old.generation,old.generation+1) or new.epoch not in (old.epoch,old.epoch+1)
  or (old.phase='closed' and new.phase not in ('closed','reactivation-pending')) then raise exception 'Invalid cycle period transition' using errcode='23514';end if;
 if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=new.cycle_id) then
  if new.phase<>'closed' or new.generation<>old.generation+1 or new.epoch<>old.epoch then raise exception 'Terminal epoch cannot reopen' using errcode='22024';end if;
 elsif not exists(select 1 from cms_private.cycle_access_receipts r where r.cycle_id=new.cycle_id and r.transaction_id=pg_current_xact_id()::text
  and r.result#>>'{snapshot,generation}'=new.generation::text and r.result#>>'{snapshot,epoch}'=new.epoch::text and r.result#>>'{snapshot,phase}'=new.phase) then raise exception 'Scoped current transition required' using errcode='42501';end if;
 return new;
end;$$;
create trigger cycle_security_owned before insert or update on cms_private.cycle_access_state for each row execute function cms_private.guard_cycle_security_state();

-- A proof reference cannot be laundered into the older invitation namespace.
-- The only overlap is the verification created by initial completion in THIS tx.
create function cms_private.guard_cycle_auth_reference() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from cms_private.cycle_auth_evidence where reference=new.reference)
  and not exists(select 1 from cms_private.cycle_auth_evidence x join cms_private.cycle_auth_captures c on c.capture_id=x.capture_id
   where x.reference=new.reference and x.transaction_id=pg_current_xact_id()::text and c.mode='initial' and new.purpose='verify'
    and c.cycle_id=new.cycle_id and c.attempt_id=new.attempt_id and c.attempt_version=new.version) then raise exception 'Authentication evidence already consumed' using errcode='23505';end if;
 return new;
end;$$;
create trigger cycle_auth_reference_guard before insert on cms_private.cycle_evidence_bindings for each row execute function cms_private.guard_cycle_auth_reference();

create function cms_private.assert_cycle_access_integrity() returns trigger
language plpgsql security definer set search_path='' as $$
declare r record;snapshot jsonb;
begin
 perform cms_private.assert_cycle_subject_mapping();
 if exists(select 1 from cms_private.cycle_accounts a left join cms_private.cycle_access_state s using(cycle_id) where s.cycle_id is null)
  or exists(select 1 from cms_private.cycle_access_state s left join cms_private.cycle_access_epochs e using(cycle_id,epoch)
   where e.cycle_id is null or (s.phase='closed') is distinct from (e.closed_at_ms is not null)
    or (s.phase<>'closed' and s.generation<>e.generation)) then raise exception 'Cycle epoch integrity mismatch' using errcode='23514';end if;
 for r in select * from cms_private.cycle_access_receipts where transaction_id=pg_current_xact_id()::text loop
  snapshot:=cms_private.cycle_access_snapshot(r.cycle_id);
  if r.result->'snapshot' is distinct from snapshot then raise exception 'Atomic transition receipt mismatch' using errcode='23514';end if;
  if r.action='complete' and not exists(select 1 from cms_private.cycle_auth_evidence x join cms_private.cycle_auth_captures cap using(capture_id)
   join cms_private.cycle_activation_receipts a on a.evidence_id=x.reference and a.cycle_id=x.cycle_id and a.attempt_id=cap.attempt_id
   join cms_private.cycle_invitation_consumptions c on c.evidence_id=x.reference and c.operation_id=a.operation_id
   join cms_private.cycle_invitation_challenges h on h.attempt_id=a.attempt_id
   where x.cycle_id=r.cycle_id and x.transaction_id=r.transaction_id and a.operation_id=r.operation_id and h.state='consumed'
    and snapshot->>'status'='active') then raise exception 'Activation/consumption/receipt must commit together' using errcode='23514';end if;
  if (r.result->>'admission')::boolean and not exists(select 1 from cms_private.cycle_session_admissions a
   join cms_private.cycle_auth_evidence x on x.reference=a.evidence_reference join cms_private.cycle_auth_captures cap using(capture_id)
   where a.operation_id=r.operation_id and a.cycle_id=r.cycle_id and a.session_id=(r.result->>'sessionId')::uuid
    and a.subject_id=(snapshot->>'subjectId')::uuid and a.epoch=(snapshot->>'epoch')::bigint and a.generation=(snapshot->>'generation')::bigint
    and x.kind='password-grant' and x.subject_id=a.subject_id and x.session_id=a.session_id and cap.cycle_id=a.cycle_id
    and x.transaction_id=r.transaction_id and a.expires_at_ms=x.expires_at_ms) then raise exception 'Qualified admission tuple missing' using errcode='23514';end if;
 end loop;
 if exists(select 1 from cms_private.cycle_auth_evidence x where x.transaction_id=pg_current_xact_id()::text and not exists(
  select 1 from cms_private.cycle_access_receipts r where r.cycle_id=x.cycle_id and r.transaction_id=x.transaction_id and r.action in ('complete','admit')
   and (x.kind='initial-completion' or exists(select 1 from cms_private.cycle_session_admissions a where a.evidence_reference=x.reference and a.operation_id=r.operation_id)))) then raise exception 'Evidence cannot commit without its transition/admission' using errcode='23514';end if;
 return null;
end;$$;

-- Non-session-aware sources remain unavailable after this evolution. No native
-- UUID lookup, status-only guard or existing operational composition is a fallback.
create or replace function cms_private.read_cycle_account_authority(subject uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin raise exception 'Cycle/session/epoch reader required' using errcode='0A000';end;$$;
create or replace function cms_private.account_cycle_is_consistent(p_actor uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin raise exception 'Cycle/session-aware protected channel required' using errcode='0A000';end;$$;

create function cms_private.guard_cycle_session_admission() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from cms_private.cycle_auth_evidence x join cms_private.cycle_auth_captures cap using(capture_id)
  join cms_private.cycle_access_state s on s.cycle_id=x.cycle_id join cms_private.cycle_accounts a on a.cycle_id=s.cycle_id
  join cms_private.cycle_access_epochs e on e.cycle_id=s.cycle_id and e.epoch=s.epoch
  join cms_private.cycle_auth_links l on l.cycle_id=s.cycle_id and l.subject_id=x.subject_id
  join cms_private.cycle_access_receipts r on r.cycle_id=s.cycle_id and r.operation_id=new.operation_id
  where x.reference=new.evidence_reference and x.kind='password-grant' and x.transaction_id=pg_current_xact_id()::text and r.transaction_id=x.transaction_id
   and x.subject_id=new.subject_id and x.session_id=new.session_id and cap.cycle_id=new.cycle_id and cap.subject_id=new.subject_id
   and cap.epoch=new.epoch and cap.generation=new.generation and s.epoch=new.epoch and s.generation=new.generation
   and l.is_current and a.status='active' and s.phase='eligible' and e.closed_at_ms is null and e.generation=s.generation
   and x.started_at_ms>=cap.captured_at_ms and cap.captured_at_ms>=e.opened_at_ms and x.session_created_at_ms>=cap.captured_at_ms
   and x.expires_at_ms=new.expires_at_ms and new.expires_at_ms>floor(extract(epoch from clock_timestamp())*1000)::bigint
   and r.result->'admission'='true'::jsonb and (r.result->>'sessionId')::uuid=new.session_id
   and new.legacy_generation is not distinct from cms_private.cycle_legacy_generation(new.subject_id)
   and not exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=s.cycle_id))
  or cms_private.cycle_core_session_rejected(new.subject_id,new.session_id) or cms_private.cycle_core_session_used(new.session_id)
  or exists(select 1 from cms_private.cycle_session_revocations where session_id=new.session_id) then raise exception 'Qualified current admission transaction required' using errcode='23514';end if;
 return new;
end;$$;
create trigger cycle_session_admission_guard before insert on cms_private.cycle_session_admissions for each row execute function cms_private.guard_cycle_session_admission();

do $containment$
declare n text;r record;f record;owner_id oid;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 foreach n in array array['cycle_access_state','cycle_access_epochs','cycle_membership_periods','cycle_completion_authorizations','cycle_auth_captures','cycle_auth_evidence','cycle_session_admissions','cycle_session_revocations','cycle_access_receipts'] loop
  execute format('alter table cms_private.%I enable row level security',n);
  execute format('revoke all on cms_private.%I from public,anon,authenticated,service_role',n);
  execute format('create trigger cycle_access_history_preserved before delete or truncate on cms_private.%I for each statement execute function cms_private.preserve_account_management_receipt()',n);
  if n not in ('cycle_access_state','cycle_access_epochs','cycle_membership_periods') then
   execute format('create trigger cycle_access_evidence_immutable before update on cms_private.%I for each statement execute function cms_private.preserve_account_management_receipt()',n);
  end if;
  execute format('create constraint trigger cycle_access_integrity after insert or update or delete on cms_private.%I deferrable initially deferred for each row execute function cms_private.assert_cycle_access_integrity()',n);
  for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop execute format('revoke all on cms_private.%I from %I',n,r.rolname);end loop;
  if exists(select 1 from pg_class c,lateral aclexplode(c.relacl) a where c.oid=('cms_private.'||n)::regclass and a.grantee<>owner_id) then raise exception 'Unexpected table default ACL';end if;
 end loop;
 for f in select oid::regprocedure as signature from pg_proc where pronamespace='cms_private'::regnamespace and proname in
  ('cycle_legacy_generation','cycle_core_session_used','cycle_core_session_rejected','cycle_session_admitted','lock_cycle_core_authority','read_cycle_session_access','require_cycle_session_administrator','cycle_completion_authorized','cycle_transition_recorded',
   'initialize_cycle_access_state','close_terminal_cycle_access','guard_cycle_epoch_update','cycle_access_snapshot','cycle_access_result','set_cycle_account','coordinate_cycle_access',
   'guard_cycle_security_state','guard_cycle_auth_reference','guard_cycle_session_admission','assert_cycle_access_integrity') loop
  execute format('revoke all on function %s from public,anon,authenticated,service_role',f.signature);
  for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop execute format('revoke all on function %s from %I',f.signature,r.rolname);end loop;
  if exists(select 1 from pg_proc p,lateral aclexplode(p.proacl) a where p.oid=f.signature::oid and a.grantee<>owner_id) then raise exception 'Unexpected function default ACL';end if;
 end loop;
end;$containment$;
select cms_private.assert_cycle_subject_mapping();
commit;
