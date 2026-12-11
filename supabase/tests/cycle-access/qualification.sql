-- PREPARED / NOT_EXECUTED. Exclusive disposable synthetic DB through I-02.
-- Run as the qualified common owner; fixtures commit; discard whole DB afterwards.
\set ON_ERROR_STOP on
\ir fixtures.sql
\ir ../../migrations/20261210020000_cycle_activation_admission.sql
\ir helpers.sql
create function i03_test.assert_ok(ok boolean,label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'I03 assertion: %',label;end if;end;$$;
create function i03_test.snapshot_rollback_effects(p_cycle uuid) returns jsonb language plpgsql as $$
declare n text;rows jsonb;result jsonb:='{}'::jsonb;
begin
 foreach n in array array['cycle_accounts','cycle_memberships','cycle_access_state','cycle_access_epochs','cycle_membership_periods','cycle_auth_links','cycle_completion_authorizations','cycle_auth_captures','cycle_auth_evidence','cycle_session_admissions','cycle_access_receipts','cycle_invitation_verifications','cycle_invitation_consumptions','cycle_activation_receipts'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),''[]''::jsonb) from cms_private.%I t where cycle_id=$1',n) into rows using p_cycle;
  result:=result||jsonb_build_object(n,rows);
 end loop;
 result:=result||jsonb_build_object('profile',(select to_jsonb(p) from cms_private.user_profiles p where p.profile_id=p_cycle),
  'challenges',(select coalesce(jsonb_agg(to_jsonb(c) order by c.attempt_id),'[]'::jsonb) from cms_private.cycle_invitation_challenges c join cms_private.cycle_invitation_provenance v using(attempt_id) where v.cycle_id=p_cycle));
 return result;
end;$$;
select i03_test.assert_ok(not exists(select 1 from cms_private.cycle_session_admissions),'no sessions fabricated by backfill');
-- Separate committed operations. These are owner-injected synthetic observations,
-- not a demonstration of Supabase Auth or operational ACL/RLS binding.
select i03_test.authenticate('admin-a','aaaaaaaa-aaaa-4aaa-8aaa-111111111111');
select i03_test.authenticate('admin-b','bbbbbbbb-bbbb-4bbb-8bbb-222222222222');
select i03_test.manage('bind','student');
select i03_test.manage('bind','new-admin');
select i03_test.manage('bind','rollback');
select i03_test.assert_ok(not exists(select 1 from cms_private.cycle_memberships m join i03_test.fixtures f on f.pid=m.cycle_id where f.name in ('student','new-admin','rollback') and m.is_active),'binding does not activate membership');
-- I03-M1 PREPARED: one scoped approval, stale approval, revoked approval and
-- their exact combination. Ordinary test-owner profile DML represents a new
-- cadastral version; it neither retargets a historical row nor forges an approval.
do $$declare f i03_test.fixtures;v integer;cap uuid;before_effects jsonb;begin
 select * into strict f from i03_test.fixtures where name='rollback';
 select version into strict v from cms_private.user_profiles where profile_id=f.pid;
 perform i03_test.assert_ok(cms_private.cycle_completion_authorized(f.pid,f.aid,v),'one fully eligible approval');
 perform i03_test.assert_ok(not cms_private.cycle_completion_authorized(f.pid,f.aid,v+1),'expected version mismatch');
 perform i03_test.assert_ok(not cms_private.cycle_completion_authorized(f.pid,(select aid from i03_test.fixtures where name='student'),v),'other attempt/target cannot authorize');
 perform i03_test.assert_ok(not cms_private.cycle_completion_authorized((select pid from i03_test.fixtures where name='student'),f.aid,v),'other cycle cannot authorize');
 begin
  update cms_private.user_profiles set version=version+1 where profile_id=f.pid;
  perform i03_test.assert_ok(not cms_private.cycle_completion_authorized(f.pid,f.aid,v+1),'old live approval alone is outside version');
  perform i03_test.manage('bind','rollback','admin-b');
  perform i03_test.assert_ok(cms_private.cycle_completion_authorized(f.pid,f.aid,v+1),'second executor supplies fully eligible scope');
  cap:=i03_test.capture('rollback','initial');
  perform i03_test.manage('disable','admin-b','admin-a');
  perform i03_test.assert_ok(not cms_private.cycle_completion_authorized(f.pid,f.aid,v+1),'old live A plus current revoked B must refuse');
  before_effects:=i03_test.snapshot_rollback_effects(f.pid);
  begin
   perform i03_test.capture('rollback','initial');raise exception 'Revoked scope captured';
  exception when check_violation then null;end;
  begin
   perform i03_test.finish('rollback','complete',cap,'eeeeeeee-eeee-4eee-8eee-999999999999');raise exception 'Revoked scope activated';
  exception when check_violation then null;end;
  perform i03_test.assert_ok(i03_test.snapshot_rollback_effects(f.pid)=before_effects,'refusal has no incompatible durable effects');
  raise exception 'I03_AUTHORIZATION_MATRIX_ROLLBACK' using errcode='I3R01';
 exception when sqlstate 'I3R01' then null;end;
 -- A single current approval whose executor is revoked also refuses.
 begin
  perform i03_test.manage('disable','admin-a','admin-b');
  perform i03_test.assert_ok(not cms_private.cycle_completion_authorized(f.pid,f.aid,v),'current approval revoked, no alternative');
  raise exception 'I03_AUTHORIZATION_MATRIX_ROLLBACK' using errcode='I3R01';
 exception when sqlstate 'I3R01' then null;end;
 perform i03_test.assert_ok(cms_private.cycle_completion_authorized(f.pid,f.aid,v),'matrix leaves original approval and fixtures intact');
end;$$;
select i03_test.activate('student','cccccccc-cccc-4ccc-8ccc-111111111111');
select i03_test.activate('new-admin',null,'initial-completion');
select i03_test.assert_ok((select a.status='active' and a.role='administrator' and exists(select 1 from cms_private.cycle_memberships m where m.cycle_id=a.cycle_id and m.is_active) and not exists(select 1 from cms_private.cycle_session_admissions x where x.cycle_id=a.cycle_id) from cms_private.cycle_accounts a join i03_test.fixtures f on f.pid=a.cycle_id where f.name='new-admin'),'initial completion activates without inventing authentication');
select i03_test.authenticate('new-admin','dddddddd-dddd-4ddd-8ddd-111111111111');
-- Inject an error after all preceding activation DML; a caught subtransaction
-- must roll back account, membership, consumption, receipt and admission together.
create function i03_test.reject_admission() returns trigger language plpgsql as $$
begin
 if new.session_id='eeeeeeee-eeee-4eee-8eee-111111111111'::uuid then
  -- Prove that all required effects have been reached before deliberately
  -- aborting this statement. A premature failure must never mimic this signal.
  if not exists(select 1 from i03_test.fixtures f join cms_private.cycle_accounts a on a.cycle_id=f.pid
    join cms_private.cycle_access_receipts r on r.cycle_id=f.pid and r.operation_id=new.operation_id and r.action='complete'
    join cms_private.cycle_auth_evidence x on x.reference=new.evidence_reference and x.cycle_id=f.pid
    join cms_private.cycle_activation_receipts ar on ar.operation_id=r.operation_id and ar.evidence_id=x.reference
    join cms_private.cycle_invitation_consumptions c on c.evidence_id=ar.evidence_id and c.operation_id=ar.operation_id
    join cms_private.cycle_invitation_challenges h on h.attempt_id=c.attempt_id
    where f.name='rollback' and a.status='active' and a.role='administrator' and h.state='consumed'
     and x.subject_id=new.subject_id and x.session_id=new.session_id and x.transaction_id=pg_current_xact_id()::text
     and exists(select 1 from cms_private.cycle_memberships m where m.cycle_id=f.pid and m.subject_id=f.subject_id and m.is_active)) then
   raise exception 'I03 injection preconditions were not reached' using errcode='23514';
  end if;
  raise exception 'I03_ADMISSION_FAULT_REACHED' using errcode='I3F01',detail=new.operation_id::text;
 end if;return new;
end;$$;
create trigger i03_fault before insert on cms_private.cycle_session_admissions for each row execute function i03_test.reject_admission();
do $$declare f i03_test.fixtures;p cms_private.user_profiles;cap uuid;before_effects jsonb;message text;detail text;injected boolean:=false;begin
 select * into strict f from i03_test.fixtures where name='rollback';
 select * into strict p from cms_private.user_profiles where profile_id=f.pid;
 perform i03_test.assert_ok((select a.status='pending_invitation' and a.role='administrator' from cms_private.cycle_accounts a where a.cycle_id=f.pid),'rollback fixture account present/pending');
 perform i03_test.assert_ok((select c.state='issued' and c.expires_at_ms>floor(extract(epoch from clock_timestamp())*1000)::bigint from cms_private.cycle_invitation_challenges c where c.attempt_id=f.aid),'rollback challenge present/issued/unexpired');
 perform i03_test.assert_ok((select count(*)=1 from cms_private.cycle_auth_links where cycle_id=f.pid and subject_id=f.subject_id and is_current),'rollback exact current binding');
 perform i03_test.assert_ok(cms_private.cycle_completion_authorized(f.pid,f.aid,p.version),'rollback fully scoped authorization');
 perform i03_test.assert_ok(not exists(select 1 from cms_private.cycle_memberships where cycle_id=f.pid and is_active),'rollback no initial membership');
 cap:=i03_test.capture('rollback','initial');
 before_effects:=i03_test.snapshot_rollback_effects(f.pid);
 begin
  perform i03_test.finish('rollback','complete',cap,'eeeeeeee-eeee-4eee-8eee-111111111111');
  raise exception 'Missing injected failure';
 exception when sqlstate 'I3F01' then
  get stacked diagnostics message=MESSAGE_TEXT,detail=PG_EXCEPTION_DETAIL;
  perform i03_test.assert_ok(message='I03_ADMISSION_FAULT_REACHED' and detail=cap::text,'exact injected failure and operation');
  injected:=true;
 end;
 perform i03_test.assert_ok(injected,'admission fault point reached');
 perform i03_test.assert_ok(i03_test.snapshot_rollback_effects(f.pid)=before_effects,'all activation/membership/evidence/challenge/receipt/admission effects rolled back');
 perform i03_test.assert_ok((select count(*)=1 from cms_private.cycle_invitation_challenges where attempt_id=f.aid and state='issued'),'challenge restored, not consumed or missing');
 perform i03_test.assert_ok(not exists(select 1 from cms_private.cycle_invitation_verifications where cycle_id=f.pid),'no partial verification');
 perform i03_test.assert_ok(not exists(select 1 from cms_private.cycle_auth_evidence where cycle_id=f.pid),'no partial authentication proof');
 perform i03_test.assert_ok(not exists(select 1 from cms_private.cycle_activation_receipts where cycle_id=f.pid),'no partial activation receipt');
end;$$;
drop trigger i03_fault on cms_private.cycle_session_admissions;
select i03_test.manage('disable','student');
select i03_test.assert_ok(not cms_private.cycle_session_admitted('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-111111111111'),'S1 denied after disable');
select i03_test.manage('reactivate','student');
select i03_test.assert_ok((select a.status='disabled' and s.phase='reactivation-pending' from cms_private.cycle_accounts a join cms_private.cycle_access_state s using(cycle_id) join i03_test.fixtures f on f.pid=a.cycle_id where f.name='student'),'B awaits new authentication');
do $$declare cap uuid;begin
 cap:=i03_test.capture('student','admit');
 begin perform i03_test.finish('student','admit',cap,'cccccccc-cccc-4ccc-8ccc-111111111111');raise exception 'Historical SID accepted';exception when unique_violation then null;end;
 begin perform i03_test.finish('student','admit',cap,'cccccccc-cccc-4ccc-8ccc-222222222222','refresh');raise exception 'Refresh accepted';exception when check_violation then null;end;
end;$$;
select i03_test.authenticate('student','cccccccc-cccc-4ccc-8ccc-222222222222');
select i03_test.authenticate('student','cccccccc-cccc-4ccc-8ccc-333333333333');
select i03_test.assert_ok(cms_private.cycle_session_admitted('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-222222222222') and cms_private.cycle_session_admitted('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-333333333333') and not cms_private.cycle_session_admitted('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-111111111111'),'two independent B sessions, S1 remains denied');
select cms_private.coordinate_cycle_access(jsonb_build_object('action','logout','operationId',gen_random_uuid(),'cycleId',(select pid from i03_test.fixtures where name='student'),'actorUserId','33333333-3333-4333-8333-333333333333','actorSessionId','cccccccc-cccc-4ccc-8ccc-222222222222'));
select i03_test.assert_ok(not cms_private.cycle_session_admitted('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-222222222222') and cms_private.cycle_session_admitted('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-333333333333'),'logout only its SID');
select i03_test.manage('change-role','student','admin-a','administrator');
select i03_test.assert_ok(not cms_private.cycle_session_admitted('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-333333333333'),'role change invalidates generation');
select i03_test.authenticate('student','cccccccc-cccc-4ccc-8ccc-444444444444');
do $$declare r cms_private.cycle_access_receipts;begin
 select x.* into strict r from cms_private.cycle_access_receipts x join i03_test.fixtures f on f.pid=x.cycle_id where f.name='student' and x.action='admit' order by (x.result#>>'{snapshot,profileVersion}')::int desc limit 1;
 begin perform cms_private.coordinate_cycle_access(jsonb_build_object('action','admit','operationId',r.operation_id,'cycleId',r.cycle_id,'expectedVersion',(select version from cms_private.user_profiles where profile_id=r.cycle_id),'captureId',r.operation_id,'proof','{}'::jsonb));raise exception 'Historical receipt accepted';exception when unique_violation then null;end;
 begin perform i03_test.manage('disable','admin-a');raise exception 'Own-account modification accepted';exception when insufficient_privilege then null;end;
end;$$;
select i03_test.terminal('rollback');
do $$begin
 begin perform i03_test.capture('rollback','initial');raise exception 'Terminal capture accepted';exception when sqlstate '22024' then null;end;
end;$$;
-- Full row comparison, including disabled native account and old profile.
select i03_test.assert_ok(not exists((select * from i03_test.history except all
 (select 'account',to_jsonb(a) from public.accounts a where a.user_id in ('33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444') union all select 'profile',to_jsonb(p) from cms_private.user_profiles p where p.profile_id in(select old_pid from i03_test.fixtures where old_pid is not null)))),'historical native rows unchanged');
select i03_test.assert_ok(not exists(select 1 from public.cms_admins where user_id in ('33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444')),'new admin cycle never reopens native membership');
select i03_test.assert_ok(not exists(select 1 from pg_proc p,lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where p.oid='cms_private.coordinate_cycle_access(jsonb)'::regprocedure and a.grantee<>p.proowner),'coordinator has no operational grants');
select 'I03 qualification complete' as sentinel;
