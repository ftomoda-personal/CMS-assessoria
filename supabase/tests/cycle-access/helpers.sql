-- PREPARED / NOT_EXECUTED. Test helpers ONLY, after fixtures.sql and I-03.
-- Every observation is synthetic; these are not Auth SDK calls or issuers.
\set ON_ERROR_STOP on
create function i03_test.capture(p_key text,p_mode text) returns uuid language plpgsql as $$
declare f i03_test.fixtures;r jsonb;
begin
 select * into strict f from i03_test.fixtures where name=p_key;
 r:=cms_private.coordinate_cycle_access(jsonb_build_object('action','capture','operationId',gen_random_uuid(),'cycleId',f.pid,'expectedVersion',(select version from cms_private.user_profiles where profile_id=f.pid),'mode',p_mode,'validityMs',600000));
 if r->>'kind' is distinct from 'capture' or r#>>'{capture,id}' is null then raise exception 'Capture missing';end if;return (r#>>'{capture,id}')::uuid;
end;$$;
create function i03_test.finish(p_key text,p_action text,p_capture uuid,p_sid uuid,p_kind text default 'password-grant',p_reference uuid default gen_random_uuid()) returns jsonb language plpgsql as $$
declare f i03_test.fixtures;c cms_private.cycle_auth_captures;n bigint;w jsonb;
begin
 select * into strict f from i03_test.fixtures where name=p_key;select * into strict c from cms_private.cycle_auth_captures where capture_id=p_capture;
 n:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 w:=jsonb_build_object('action',p_action,'operationId',p_capture,'cycleId',f.pid,'expectedVersion',c.profile_version,'captureId',p_capture,'proof',jsonb_build_object(
 'kind',p_kind,'reference',p_reference,'subjectId',f.subject_id,'sessionId',p_sid,'sessionCreatedAtMs',case when p_sid is null then null else n end,
 'startedAtMs',greatest(n,c.captured_at_ms),'completedAtMs',greatest(n,c.captured_at_ms),'expiresAtMs',n+600000,'initialInvitationCompleted',p_action='complete','initialPasswordCompleted',p_action='complete','live',true));
 if p_action='complete' then w:=w||jsonb_build_object('digest',f.digest);end if;
 return cms_private.coordinate_cycle_access(w);
end;$$;
create function i03_test.authenticate(p_key text,p_sid uuid) returns jsonb language plpgsql as $$
begin return i03_test.finish(p_key,'admit',i03_test.capture(p_key,'admit'),p_sid);end;$$;
create function i03_test.activate(p_key text,p_sid uuid,p_kind text default 'password-grant') returns jsonb language plpgsql as $$
begin return i03_test.finish(p_key,'complete',i03_test.capture(p_key,'initial'),p_sid,p_kind);end;$$;
create function i03_test.manage(p_action text,p_key text,p_actor text default 'admin-a',p_role text default null) returns jsonb language plpgsql as $$
declare f i03_test.fixtures;a i03_test.fixtures;w jsonb;n bigint;
begin
 select * into strict f from i03_test.fixtures where name=p_key;select * into strict a from i03_test.fixtures where name=p_actor;
 w:=jsonb_build_object('action',p_action,'operationId',gen_random_uuid(),'cycleId',f.pid,'expectedVersion',(select version from cms_private.user_profiles where profile_id=f.pid),'actorUserId',a.subject_id,'actorSessionId',a.sid);
 if p_action='bind' then
  n:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
  w:=w||jsonb_build_object('observation',jsonb_build_object('case',case when f.old_pid is null then 'unmanaged-qualified' else 'terminal-owned' end,'subjectId',f.subject_id,'reference',gen_random_uuid(),'observedAtMs',n,'validUntilMs',n+600000,'effect','confirmed'));
 else w:=w||jsonb_build_object('confirmed',true);end if;
 if p_action='change-role' then w:=w||jsonb_build_object('role',p_role);end if;return cms_private.coordinate_cycle_access(w);
end;$$;
-- A fixture for a terminal writer under the same leading locks. It tests DB
-- invariants, NOT an operational lifecycle RPC/session-aware channel qualification.
create function i03_test.terminal(p_key text) returns void language plpgsql as $$
declare f i03_test.fixtures;p cms_private.user_profiles;status text;
begin
 lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
 select * into strict f from i03_test.fixtures where name=p_key;
 select * into strict p from cms_private.user_profiles where profile_id=f.pid for update nowait;
 select a.status into strict status from cms_private.cycle_accounts a where cycle_id=f.pid;
 if status not in ('pending_invitation','disabled') or exists(select 1 from cms_private.cycle_memberships where cycle_id=f.pid and is_active) then raise exception 'Fixture terminal precondition' using errcode='23514';end if;
 update cms_private.user_profiles set version=version+1 where profile_id=f.pid returning * into p;
 insert into cms_private.user_lifecycle_terminals(profile_id,operation_id,actor_user_id,target_id,state,before_status,version,external_reconciliation_required)
 values(f.pid,gen_random_uuid(),'11111111-1111-4111-8111-111111111111','account:'||f.subject_id::text,case when status='disabled' then 'deleted' else 'cancelled' end,status,p.version,status='pending_invitation');
end;$$;
