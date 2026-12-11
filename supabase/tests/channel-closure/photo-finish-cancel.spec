# L03 PREPARED / NOT_EXECUTED. Base lifecycle -> photo-fixtures.sql -> I01 migration; fresh DB per spec.
# Storage results are synthetic; no transaction spans an external call.
setup
{ select i04_photo.target('race',false);select i04_photo.command('race','reserve'); }
session "terminal"
step "t_begin" { begin isolation level read committed; }
step "t_terminal" { select i04_photo.terminal('race'); }
step "t_commit" { commit; }
session "photo"
step "p_busy" { select i04_photo.expect('race','finish','55P03'); }
step "p_terminal" { select i04_photo.assert_context('race','cancelled','processing',2);select i04_photo.expect('race','finish','23514','Stale or incompatible photo result'); }
step "verify" { do $$begin if (select count(*) from cms_private.user_profiles p join i04_photo.state f on f.pid=p.profile_id where f.name='race') is distinct from 1 or not exists(select 1 from cms_private.user_lifecycle_terminals t join i04_photo.state f on f.pid=t.profile_id where f.name='race') then raise exception 'Terminal/profile identity lost';end if;end;$$; }
permutation "t_begin" "t_terminal" "p_busy" "t_commit" "p_terminal" "verify"
