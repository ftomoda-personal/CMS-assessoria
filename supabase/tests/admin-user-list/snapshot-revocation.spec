# PREPARED / NOT_EXECUTED. REPEATABLE READ here is a test-only way to hold a
# stable snapshot across statements. Production uses one STABLE statement at RC
# plus final currentAccount recheck; it does NOT promise cross-request stability.
setup
{
 insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','admin-a@example.invalid'),('22222222-2222-4222-8222-222222222222','admin-b@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','A'),('22222222-2222-4222-8222-222222222222','administrator','active','B');
 insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
 insert into cms_private.user_profiles(account_user_id,first_name,last_name,legacy_display_name,names_complete,photo_state)
 values('11111111-1111-4111-8111-111111111111',null,null,'A',false,'none'),('22222222-2222-4222-8222-222222222222',null,null,'B',false,'none');
}
session "reader"
step "q_begin" { BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; }
step "q_page" { DO $$ DECLARE r jsonb;BEGIN r:=cms_private.read_admin_user_list('11111111-1111-4111-8111-111111111111','','all',1);IF r->>'kind'<>'page' OR (r#>>'{page,counts,active}')::integer<>2 THEN RAISE EXCEPTION 'Snapshot not coherent';END IF;END $$; }
step "q_old" { DO $$ BEGIN IF cms_private.read_admin_user_list('11111111-1111-4111-8111-111111111111','','all',1)->>'kind'<>'page' THEN RAISE EXCEPTION 'Old snapshot mutated';END IF;END $$; }
step "q_commit" { COMMIT; }
step "q_new" { DO $$ BEGIN IF cms_private.read_admin_user_list('11111111-1111-4111-8111-111111111111','','all',1)->>'kind'<>'denied' THEN RAISE EXCEPTION 'Fresh read ignored revocation';END IF;END $$; }
session "revoker"
step "r_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true); }
step "r_disable" { SELECT public.update_account('11111111-1111-4111-8111-111111111111','administrator','disabled','A'); }
step "r_commit" { COMMIT; }
permutation "q_begin" "q_page" "r_begin" "r_disable" "r_commit" "q_old" "q_commit" "q_new"
