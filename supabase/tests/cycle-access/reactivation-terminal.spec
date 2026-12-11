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
step "a_activate" { select i03_test.activate('student','cccccccc-cccc-4ccc-8ccc-111111111111'); }
step "a_disable" { select i03_test.manage('disable','student'); }
step "a_begin" { begin isolation level read committed; }
step "a_reactivate" { select i03_test.manage('reactivate','student'); }
step "a_commit" { commit; }
step "verify" { do $$begin if cms_private.cycle_session_admitted('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-111111111111') or (select phase from cms_private.cycle_access_state s join i03_test.fixtures f on f.pid=s.cycle_id where f.name='student') is distinct from 'closed' then raise exception 'Terminal reactivation reopened eligibility';end if;end;$$; }
session "b"
step "b_busy" { do $$begin begin perform i03_test.terminal('student');exception when lock_not_available then return;end;raise exception 'Expected terminal lock refusal';end;$$; }
step "b_terminal" { select i03_test.terminal('student'); }
step "b_denied" { do $$begin begin perform i03_test.capture('student','admit');exception when sqlstate '22024' then return;end;raise exception 'Terminal capture accepted';end;$$; }
permutation "a_activate" "a_disable" "a_begin" "a_reactivate" "b_busy" "a_commit" "b_terminal" "b_denied" "verify"
