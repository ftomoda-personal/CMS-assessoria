# PREPARED / NOT_EXECUTED. Fresh disposable DB per spec, preloaded in order:
# I-02 chain; fixtures.sql; I-03 migration; helpers.sql. Qualified owner ONLY.
# No Auth calls. NOWAIT refusal is caught/asserted; no operational retry.
setup
{
 select i03_test.authenticate('admin-a','aaaaaaaa-aaaa-4aaa-8aaa-111111111111');
 select i03_test.authenticate('admin-b','bbbbbbbb-bbbb-4bbb-8bbb-222222222222');
 select i03_test.manage('bind','student');
 create table i03_test.captures(name text primary key,id uuid not null);
 create function i03_test.expect_finish(p_name text,p_action text,p_sid uuid,p_state text) returns void language plpgsql as $$
 begin
  begin
   perform i03_test.finish('student',p_action,(select id from i03_test.captures where name=p_name),p_sid);
  exception when others then
   if sqlstate=p_state then return;end if;raise;
  end;
  raise exception 'Expected SQLSTATE % was not raised',p_state;
 end;$$;
 set constraints all immediate;
}
session "a"
step "a_helper" { create function i03_test.invitation(p_action text) returns void language plpgsql as $$
declare f i03_test.fixtures;n bigint;aid uuid;w jsonb;begin
 select * into strict f from i03_test.fixtures where name='student';n:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 aid:=case when p_action='reserve' then 'ffffffff-ffff-4fff-8fff-111111111111'::uuid else f.aid end;
 w:=jsonb_build_object('action',p_action,'actorUserId','22222222-2222-4222-8222-222222222222','cycleId',f.pid,'operationId',gen_random_uuid(),'mode','synthetic-only','expectedVersion',(select version from cms_private.user_profiles where profile_id=f.pid),'attemptId',aid,'version',case when p_action='reserve' then 2 else 1 end);
 if p_action='reserve' then w:=w||jsonb_build_object('previousAttemptId',f.aid,'digest',repeat('d',64),'issuedAtMs',n,'expiresAtMs',n+3600000,'observation',jsonb_build_object('case','owned-current','subjectId',f.subject_id,'reference',gen_random_uuid(),'observedAtMs',n,'validUntilMs',n+3600000,'effect','confirmed'));end if;
 perform cms_private.coordinate_cycle_identity_invitation(w);
end;$$;
 }
# I03-M1: revoke the executor of the current completion approval first.
step "a_executor_begin" { begin isolation level read committed; }
step "a_executor_disable" { select i03_test.manage('disable','admin-a','admin-b'); }
step "a_executor_commit" { commit; }
step "a_begin" { begin isolation level read committed; }
step "a_change" { select i03_test.invitation('revoke'); }
step "a_commit" { commit; }
step "verify" { do $$begin if exists(select 1 from cms_private.cycle_invitation_consumptions c join i03_test.fixtures f on f.pid=c.cycle_id where f.name='student') or exists(select 1 from cms_private.cycle_session_admissions a join i03_test.fixtures f on f.pid=a.cycle_id where f.name='student') then raise exception 'Unexpected activation/consumption/admission';end if;end;$$; }
session "b"
step "b_capture" { insert into i03_test.captures values('b',i03_test.capture('student','initial')); }
step "b_executor_busy" { select i03_test.expect_finish('b','complete','cccccccc-cccc-4ccc-8ccc-222222222222','55P03'); }
step "b_executor_revoked" { select i03_test.expect_finish('b','complete','cccccccc-cccc-4ccc-8ccc-222222222222','23514'); }
step "b_reauthorize" { select i03_test.manage('bind','student','admin-b'); }
step "b_recapture" { update i03_test.captures set id=i03_test.capture('student','initial') where name='b'; }
step "b_busy" { select i03_test.expect_finish('b','complete','cccccccc-cccc-4ccc-8ccc-222222222222','55P03'); }
step "b_ineligible" { select i03_test.expect_finish('b','complete','cccccccc-cccc-4ccc-8ccc-222222222222','23514'); }
permutation "a_helper" "b_capture" "a_executor_begin" "a_executor_disable" "b_executor_busy" "a_executor_commit" "b_executor_revoked" "b_reauthorize" "b_recapture" "a_begin" "a_change" "b_busy" "a_commit" "b_ineligible" "verify"
