setup
{
 insert into auth.users(id,email) values ('11111111-1111-4111-8111-111111111111','admin-a@example.invalid'),('22222222-2222-4222-8222-222222222222','admin-b@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values ('11111111-1111-4111-8111-111111111111','administrator','active','A'),('22222222-2222-4222-8222-222222222222','administrator','active','B');
 insert into public.cms_admins(user_id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
}

session "revoker"
step "r_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true); }
step "r_disable" { SELECT public.update_account('11111111-1111-4111-8111-111111111111','administrator','disabled','A'); }
step "r_commit" { COMMIT; }
step "verify" { DO $$ BEGIN IF EXISTS(SELECT 1 FROM cms_private.user_registration_intents) THEN RAISE EXCEPTION 'Revoked actor reserved';END IF;END $$; }

session "registrar"
step "n_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "n_busy" { SELECT cms_private.reserve_user_registration('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','new@example.invalid','Name','student',false); }
step "n_rollback" { ROLLBACK; }
step "n_new" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "n_denied" { SELECT cms_private.reserve_user_registration('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','new@example.invalid','Name','student',false); }
step "n_end" { ROLLBACK; }
permutation "r_begin" "r_disable" "n_begin" "n_busy" "n_rollback" "r_commit" "n_new" "n_denied" "n_end" "verify"
