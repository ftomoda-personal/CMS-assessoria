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
step "a_begin" { begin isolation level read committed; }
step "a_disable" { select i03_test.manage('disable','student'); }
step "a_commit" { commit; }
step "verify" { do $$begin if cms_private.cycle_session_admitted('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-111111111111') or exists(select 1 from cms_private.cycle_session_admissions where session_id='cccccccc-cccc-4ccc-8ccc-222222222222') then raise exception 'Disabled period authorized a session';end if;end;$$; }
session "b"
step "b_capture" { insert into i03_test.captures values('b',i03_test.capture('student','admit')); }
step "b_busy" { select i03_test.expect_finish('b','admit','cccccccc-cccc-4ccc-8ccc-222222222222','55P03'); }
step "b_stale" { select i03_test.expect_finish('b','admit','cccccccc-cccc-4ccc-8ccc-222222222222','40001'); }
permutation "a_activate" "b_capture" "a_begin" "a_disable" "b_busy" "a_commit" "b_stale" "verify"
