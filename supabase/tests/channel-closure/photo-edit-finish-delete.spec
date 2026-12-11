# L03 PREPARED / NOT_EXECUTED. Base lifecycle -> photo-fixtures.sql -> I01 migration; fresh DB per spec.
# Deletion cannot overtake an unresolved photo: 55001 is the approved contract.
setup { select i04_photo.target('race',true);select i04_photo.command('race','reserve');select i04_photo.command('race','finish');select i04_photo.command('race','reserve-edit'); }
session "terminal"
step "t_begin" { begin isolation level read committed;lock table public.cms_admins,public.accounts in share row exclusive mode nowait; }
step "t_refused" { select i04_photo.expect_terminal('race','55001','Reconcile indeterminate operations before deletion'); }
step "t_commit" { commit; }
step "t_begin2" { begin isolation level read committed; }
step "t_delete" { select i04_photo.terminal('race'); }
step "t_commit2" { commit; }
session "photo"
step "p_busy" { select i04_photo.expect('race','finish-edit','55P03'); }
step "p_finish" { select i04_photo.command('race','finish-edit'); }
step "p_late" { select i04_photo.assert_context('race','deleted','confirmed',3);select i04_photo.expect('race','finish-edit','23514','Inconsistent projection'); }
step "verify" { do $$begin if not exists(select 1 from cms_private.user_profiles p join i04_photo.state f on f.pid=p.profile_id join cms_private.user_lifecycle_terminals t on t.profile_id=p.profile_id where f.name='race' and t.state='deleted' and p.photo_operation_id is not null) then raise exception 'Deleted profile/photo history lost';end if;end;$$; }
permutation "t_begin" "t_refused" "p_busy" "t_commit" "p_finish" "t_begin2" "t_delete" "t_commit2" "p_late" "verify"
