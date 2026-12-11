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
step "a_capture" { insert into i03_test.captures values('a',i03_test.capture('student','initial')); }
step "a_begin" { begin isolation level read committed; }
step "a_finish" { select i03_test.finish('student','complete',(select id from i03_test.captures where name='a'),'cccccccc-cccc-4ccc-8ccc-111111111111'); }
step "a_commit" { commit; }
step "verify" { do $$begin if (select count(*) from cms_private.cycle_invitation_consumptions c join i03_test.fixtures f on f.pid=c.cycle_id where f.name='student')<>1 or (select count(*) from cms_private.cycle_session_admissions a join i03_test.fixtures f on f.pid=a.cycle_id where f.name='student')<>1 then raise exception 'Exactly one winner required';end if;end;$$; }
session "b"
step "b_capture" { insert into i03_test.captures values('b',i03_test.capture('student','initial')); }
step "b_busy" { select i03_test.expect_finish('b','complete','cccccccc-cccc-4ccc-8ccc-222222222222','55P03'); }
step "b_stale" { select i03_test.expect_finish('b','complete','cccccccc-cccc-4ccc-8ccc-222222222222','40001'); }
permutation "a_capture" "b_capture" "a_begin" "a_finish" "b_busy" "a_commit" "b_stale" "verify"
