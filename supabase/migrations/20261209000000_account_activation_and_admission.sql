-- SOURCE ONLY / UNAPPLIED. Requires foundation, I-01, registration and invitations.
begin;
do $gate$
declare owner_id oid;r record;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 if owner_id<>current_user::regrole then raise exception 'Qualified existing owner required';end if;
 for r in select * from pg_class where oid in ('public.accounts'::regclass,'public.cms_admins'::regclass,'cms_private.user_registration_intents'::regclass,'cms_private.admin_invitation_attempts'::regclass) loop
  if r.relowner<>owner_id or not r.relrowsecurity or r.relforcerowsecurity then raise exception 'Unexpected owner/RLS';end if;
 end loop;
 if exists(select 1 from pg_policy where polrelid in ('public.accounts'::regclass,'cms_private.user_registration_intents'::regclass,'cms_private.admin_invitation_attempts'::regclass))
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
create table cms_private.account_registration_links (
 registration_id uuid primary key references cms_private.user_registration_intents(registration_id),
 -- Auth UUID retained as historical correlation if Auth/account is deleted.
 auth_user_id uuid not null unique check(auth_user_id<>'00000000-0000-0000-0000-000000000000'::uuid),
 account_user_id uuid unique references public.accounts(user_id) on delete set null,
 origin_attempt_id uuid not null references cms_private.admin_invitation_attempts(attempt_id),
 origin_version integer not null check(origin_version>0),
 intended_role text not null check(intended_role in ('student','administrator')),
 linked_by uuid not null,
 provenance_reference uuid not null unique check(provenance_reference<>'00000000-0000-0000-0000-000000000000'::uuid),
 created_at timestamptz not null default transaction_timestamp(),
 check(account_user_id is null or account_user_id=auth_user_id)
);
create table cms_private.account_activation_receipts (
 evidence_id uuid primary key check(evidence_id<>'00000000-0000-0000-0000-000000000000'::uuid),
 registration_id uuid not null unique references cms_private.account_registration_links(registration_id),
 attempt_id uuid not null references cms_private.admin_invitation_attempts(attempt_id),
 version integer not null check(version>0),
 auth_user_id uuid not null,
 intended_role text not null check(intended_role in ('student','administrator')),
 receipt jsonb not null,
 recorded_at timestamptz not null default transaction_timestamp()
);
alter table cms_private.account_registration_links enable row level security;
alter table cms_private.account_activation_receipts enable row level security;
revoke all on cms_private.account_registration_links,cms_private.account_activation_receipts from public,anon,authenticated,service_role;
create function cms_private.preserve_account_activation_history() returns trigger
language plpgsql security invoker set search_path='' as $$
begin raise exception 'Activation history preserved' using errcode='42501';end;
$$;
create trigger account_activation_receipts_preserved before update or delete or truncate on cms_private.account_activation_receipts
 for each statement execute function cms_private.preserve_account_activation_history();
create trigger account_registration_links_preserved before delete or truncate on cms_private.account_registration_links
 for each statement execute function cms_private.preserve_account_activation_history();
create function cms_private.guard_account_registration_link() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 -- Only native account deletion may null the live FK; historical identity stays.
 if (new.registration_id,new.auth_user_id,new.origin_attempt_id,new.origin_version,new.intended_role,new.linked_by,new.provenance_reference,new.created_at)
  is distinct from (old.registration_id,old.auth_user_id,old.origin_attempt_id,old.origin_version,old.intended_role,old.linked_by,old.provenance_reference,old.created_at)
  or old.account_user_id is null or new.account_user_id is not null
  or exists(select 1 from public.accounts where user_id=old.account_user_id) then
  raise exception 'Immutable link except deleted-account tombstone' using errcode='42501';end if;
 return new;
end;
$$;
create trigger account_registration_link_guard before update on cms_private.account_registration_links
 for each row execute function cms_private.guard_account_registration_link();

-- Trusted private policy verifies evidence. SQL validates the current native
-- linkage/state, not a Supabase proof/token. Never grant this function to APIs.
create function cms_private.coordinate_account_activation(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare action text;actor uuid;rid uuid;e jsonb;eid uuid;who uuid;
 reg cms_private.user_registration_intents;a cms_private.admin_invitation_attempts;
 l cms_private.account_registration_links;target public.accounts;saved cms_private.account_activation_receipts;
 result jsonb;member boolean;expected text[];
begin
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

-- Narrow additive compatibility for invitation attempts on a canonical pending
-- account. Same function signature and ownership; no historical migration edited.
-- All other coordination/evidence/legacy guards are preserved.
create or replace function cms_private.coordinate_admin_invitation(p jsonb) returns jsonb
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
revoke all on function cms_private.coordinate_account_activation(jsonb),cms_private.preserve_account_activation_history(),cms_private.guard_account_registration_link() from public,anon,authenticated,service_role;
do $acl$
declare r record;owner_id oid;
begin
 select nspowner into owner_id from pg_namespace where nspname='cms_private';
 for r in select rolname from pg_roles where oid<>owner_id and rolname like 'cms\_%' escape '\' loop
  execute format('revoke all on cms_private.account_registration_links,cms_private.account_activation_receipts from %I',r.rolname);
  execute format('revoke all on function cms_private.coordinate_account_activation(jsonb),cms_private.preserve_account_activation_history(),cms_private.guard_account_registration_link() from %I',r.rolname);
 end loop;
 if exists(select 1 from pg_class c,lateral aclexplode(c.relacl) x where c.oid in ('cms_private.account_registration_links'::regclass,'cms_private.account_activation_receipts'::regclass) and x.grantee<>owner_id)
 or exists(select 1 from pg_proc p,lateral aclexplode(p.proacl) x where p.oid in ('cms_private.coordinate_account_activation(jsonb)'::regprocedure,'cms_private.preserve_account_activation_history()'::regprocedure,
  'cms_private.guard_account_registration_link()'::regprocedure,'cms_private.coordinate_admin_invitation(jsonb)'::regprocedure) and x.grantee<>owner_id) then raise exception 'Unexpected new/existing function default ACL';end if;
end;
$acl$;
commit;
