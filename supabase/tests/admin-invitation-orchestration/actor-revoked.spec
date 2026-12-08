# PREPARED / NOT_EXECUTED; exercises I-01 compatibility, not global Auth cascade safety.
setup
{
 insert into auth.users(id,email) values ('11111111-1111-4111-8111-111111111111','admin-a@example.invalid'),('44444444-4444-4444-8444-444444444444','admin-b@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values ('11111111-1111-4111-8111-111111111111','administrator','active','A'),('44444444-4444-4444-8444-444444444444','administrator','active','B');
 insert into public.cms_admins(user_id) values ('11111111-1111-4111-8111-111111111111'),('44444444-4444-4444-8444-444444444444');
 select cms_private.reserve_user_registration('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','new@example.invalid','Name','administrator',false);
}

session "revoker"
step "r_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; SELECT set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true); }
step "r_disable" { SELECT public.update_account('11111111-1111-4111-8111-111111111111','administrator','disabled','A'); }
step "r_commit" { COMMIT; }
step "verify" { DO $$ BEGIN IF EXISTS(SELECT 1 FROM cms_private.admin_invitation_attempts) THEN RAISE EXCEPTION 'Revoked actor reserved dispatch';END IF;END $$; }

session "registrar"
step "n_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "n_busy" { select cms_private.coordinate_admin_invitation('{"action":"reserve","actorUserId":"11111111-1111-4111-8111-111111111111","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","previousAttemptId":null}'::jsonb); }
step "n_rollback" { ROLLBACK; }
step "n_explicit" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "n_denied" { select cms_private.coordinate_admin_invitation('{"action":"reserve","actorUserId":"11111111-1111-4111-8111-111111111111","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","previousAttemptId":null}'::jsonb); }
step "n_end" { ROLLBACK; }
permutation "r_begin" "r_disable" "n_begin" "n_busy" "n_rollback" "r_commit" "n_explicit" "n_denied" "n_end" "verify"
