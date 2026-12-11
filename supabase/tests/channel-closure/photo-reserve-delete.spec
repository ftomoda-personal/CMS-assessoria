# I04-L1 / L03 PREPARED / NOT_EXECUTED.
# Fresh DB: lifecycle -> photo-fixtures.sql -> I01. Synthetic owner only.
# Two independent native disabled targets; no pending photo at either start.
# Lock probes/post-commit assertions are test steps, not application retries.
setup {
 select i04_photo.target('reserve-first',true);select i04_photo.target('delete-first',true);
 select i04_photo.assert_empty_disabled('reserve-first');select i04_photo.assert_empty_disabled('delete-first');
}
session "photo"
step "p_begin" { begin isolation level read committed; }
step "p_reserve" { select i04_photo.command('reserve-first','reserve');select i04_photo.assert_context('reserve-first',null,'processing',1); }
step "p_commit" { commit; }
step "p_busy" { select i04_photo.expect('delete-first','reserve','55P03'); }
step "p_terminal" {
 -- Fresh binding uses CURRENT post-delete version, so CAS passes up to terminal INSERT guard.
 select i04_photo.assert_empty_disabled('delete-first','deleted');
 select i04_photo.expect('delete-first','reserve','22024','Terminal user cannot mutate or regain eligibility');
 select i04_photo.assert_empty_disabled('delete-first','deleted');
}
session "terminal"
step "t_busy" { select i04_photo.expect_terminal('reserve-first','55P03'); }
step "t_pending" {
 select i04_photo.expect_terminal('reserve-first','55001','Reconcile indeterminate operations before deletion');
 select i04_photo.assert_context('reserve-first',null,'processing',1);
}
step "t_begin" { begin isolation level read committed; }
step "t_delete" { select i04_photo.terminal('delete-first');select i04_photo.assert_empty_disabled('delete-first','deleted'); }
step "t_commit" { commit; }
permutation "p_begin" "p_reserve" "t_busy" "p_commit" "t_pending" "t_begin" "t_delete" "p_busy" "t_commit" "p_terminal"
