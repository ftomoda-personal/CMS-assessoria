-- SOURCE ONLY / UNAPPLIED. Requires foundation, I-01 and registration intents.
-- No Auth client, grant, identity creation, account activation or legacy removal.
begin;
do $gate$
declare owner_id oid; r record;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 if owner_id<>current_user::regrole then raise exception 'Qualified existing owner required';end if;
 for r in select * from pg_class where oid in ('public.cms_admins'::regclass,'public.accounts'::regclass,'cms_private.user_registration_intents'::regclass) loop
  if r.relowner<>owner_id or not r.relrowsecurity or r.relforcerowsecurity then raise exception 'Unexpected owner/RLS';end if;
 end loop;
 if exists(select 1 from pg_policy where polrelid in ('public.accounts'::regclass,'cms_private.user_registration_intents'::regclass))
  or row_security_active('auth.users'::regclass) or not has_column_privilege(current_user,'auth.users','id','SELECT')
  or not has_column_privilege(current_user,'auth.users','email','SELECT') then raise exception 'Complete private visibility required';end if;
 for r in with recursive reachable(oid) as (
  select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\'
  union select m.roleid from pg_auth_members m join reachable x on m.member=x.oid
 ) select p.* from pg_roles p join reachable x on x.oid=p.oid loop
  if r.oid=owner_id or r.rolsuper or r.rolcreaterole or has_schema_privilege(r.oid,'cms_private','CREATE') then raise exception 'Untrusted owner reachability';end if;
 end loop;
end;
$gate$;
create table cms_private.admin_invitation_attempts (
 attempt_id uuid primary key check(attempt_id<>'00000000-0000-0000-0000-000000000000'::uuid),
 registration_id uuid not null references cms_private.user_registration_intents(registration_id),
 version integer not null check(version>0),
 actor_user_id uuid not null check(actor_user_id<>'00000000-0000-0000-0000-000000000000'::uuid),
 updated_by uuid not null,
 state text not null check(state in ('processing','confirmed','failed','partial','uncertain','expired','blocked')),
 -- Historical correlated observation, not an Auth identity or account constructor.
 -- No cascade on Auth deletion, no tokens/raw provider response/proof secrets.
 auth_user_id uuid check(auth_user_id<>'00000000-0000-0000-0000-000000000000'::uuid),
 created_at timestamptz not null default transaction_timestamp(),
 updated_at timestamptz not null default transaction_timestamp(),
 unique(registration_id,version),
 check(state not in ('confirmed','expired') or auth_user_id is not null),
 check(state<>'blocked' or auth_user_id is null)
);
create unique index admin_invitation_one_live on cms_private.admin_invitation_attempts(registration_id)
 where state not in ('failed','expired');
alter table cms_private.admin_invitation_attempts enable row level security;
revoke all on cms_private.admin_invitation_attempts from public,anon,authenticated,service_role;

create function cms_private.guard_admin_invitation_attempt() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if TG_OP='DELETE' then raise exception 'Invitation history preserved' using errcode='42501';end if;
 if TG_OP='INSERT' then
  if new.state<>'processing' or new.updated_by<>new.actor_user_id then raise exception 'Invalid initial attempt' using errcode='23514';end if;
 else
  if (new.attempt_id,new.registration_id,new.version,new.actor_user_id,new.created_at)
   is distinct from (old.attempt_id,old.registration_id,old.version,old.actor_user_id,old.created_at)
   or (old.auth_user_id is not null and new.auth_user_id is distinct from old.auth_user_id)
   or not ((old.state='processing' and new.state in ('confirmed','failed','partial','uncertain','blocked'))
     or (old.state='uncertain' and new.state in ('confirmed','failed','blocked'))
     or (old.state='partial' and new.state in ('confirmed','blocked'))
     or (old.state='confirmed' and new.state='expired')) then
   raise exception 'Invalid invitation transition' using errcode='23514';end if;
 end if;
 return new;
end;
$$;
create trigger admin_invitation_attempt_guard before insert or update or delete on cms_private.admin_invitation_attempts
 for each row execute function cms_private.guard_admin_invitation_attempt();
create function cms_private.preserve_admin_invitation_history() returns trigger
language plpgsql security invoker set search_path='' as $$
begin raise exception 'Invitation history preserved' using errcode='42501';end;
$$;
create trigger admin_invitation_no_truncate before truncate on cms_private.admin_invitation_attempts
 for each statement execute function cms_private.preserve_admin_invitation_history();

-- Only a trusted, separately qualified server may supply an evidence observation.
-- SQL rechecks native identity correlation, but cannot prove external provenance.
create function cms_private.coordinate_admin_invitation(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare actor uuid; reg_id uuid; next_id uuid; action text; prior uuid; observation jsonb; who uuid;
 reg cms_private.user_registration_intents; a cms_private.admin_invitation_attempts;
 prior_id uuid; next_version integer; legacy_conflict boolean:=false; k text; expected_keys text[];
begin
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
    where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C") then
   raise exception 'Existing CMS account cannot be invited' using errcode='23514';end if;
  if a.auth_user_id is null then
   if exists(select 1 from auth.users u where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=k collate "C") then raise exception 'Auth identity requires reconciliation' using errcode='23514';end if;
  elsif not exists(select 1 from auth.users u where u.id=a.auth_user_id and u.email=reg.email)
   or exists(select 1 from public.accounts where user_id=a.auth_user_id) then raise exception 'Owned identity unavailable/ineligible' using errcode='23514';end if;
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
    or exists(select 1 from public.accounts where user_id=who)
    or exists(select 1 from auth.users u join public.accounts x on x.user_id=u.id
      where translate(u.email,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz') collate "C"=reg.email_key collate "C")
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
revoke all on function cms_private.coordinate_admin_invitation(jsonb),cms_private.guard_admin_invitation_attempt(),cms_private.preserve_admin_invitation_history() from public,anon,authenticated,service_role;
do $acl$
declare r record; owner_id oid;
begin
 select nspowner into owner_id from pg_namespace where nspname='cms_private';
 for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop
  execute format('revoke all on cms_private.admin_invitation_attempts from %I',r.rolname);
  execute format('revoke all on function cms_private.coordinate_admin_invitation(jsonb),cms_private.guard_admin_invitation_attempt(),cms_private.preserve_admin_invitation_history() from %I',r.rolname);
 end loop;
 if exists(select 1 from pg_class c,lateral aclexplode(c.relacl) x where c.oid='cms_private.admin_invitation_attempts'::regclass and x.grantee<>owner_id)
  or exists(select 1 from pg_proc p,lateral aclexplode(p.proacl) x where p.oid in ('cms_private.coordinate_admin_invitation(jsonb)'::regprocedure,
   'cms_private.guard_admin_invitation_attempt()'::regprocedure,'cms_private.preserve_admin_invitation_history()'::regprocedure) and x.grantee<>owner_id) then raise exception 'Unexpected default ACL';end if;
end;
$acl$;
commit;
