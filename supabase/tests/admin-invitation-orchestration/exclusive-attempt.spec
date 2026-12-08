# PREPARED / NOT_EXECUTED; fresh disposable DB for each spec.
setup
{
 insert into auth.users(id,email) values ('11111111-1111-4111-8111-111111111111','admin-a@example.invalid'),('44444444-4444-4444-8444-444444444444','admin-b@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values ('11111111-1111-4111-8111-111111111111','administrator','active','A'),('44444444-4444-4444-8444-444444444444','administrator','active','B');
 insert into public.cms_admins(user_id) values ('11111111-1111-4111-8111-111111111111'),('44444444-4444-4444-8444-444444444444');
 select cms_private.reserve_user_registration('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','new@example.invalid','Name','administrator',false);
}

session "a"
step "a_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "a_reserve" { select cms_private.coordinate_admin_invitation('{"action":"reserve","actorUserId":"11111111-1111-4111-8111-111111111111","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","previousAttemptId":null}'::jsonb); }
step "a_commit" { COMMIT; }
step "verify" { DO $$ BEGIN IF (SELECT count(*) FROM cms_private.admin_invitation_attempts)<>1
 OR (SELECT state FROM cms_private.admin_invitation_attempts)<>'processing'
 OR (SELECT count(*) FROM public.cms_admins)<>2 THEN RAISE EXCEPTION 'Dispatch ownership/eligibility changed';END IF;END $$; }

session "b"
step "b_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_busy" { select cms_private.coordinate_admin_invitation('{"action":"reserve","actorUserId":"44444444-4444-4444-8444-444444444444","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","previousAttemptId":null}'::jsonb); }
step "b_rollback" { ROLLBACK; }
step "b_explicit" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_denied" { select cms_private.coordinate_admin_invitation('{"action":"reserve","actorUserId":"44444444-4444-4444-8444-444444444444","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","previousAttemptId":null}'::jsonb); }
step "b_end" { ROLLBACK; }
permutation "a_begin" "a_reserve" "b_begin" "b_busy" "b_rollback" "a_commit" "b_explicit" "b_denied" "b_end" "verify"
