# PREPARED / NOT_EXECUTED. Same evidence must be consumed once.
setup
{
 insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','admin@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin');
 insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
 select cms_private.reserve_user_registration('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','new@example.invalid','Name','administrator',false);
 select cms_private.coordinate_admin_invitation('{"action":"reserve","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":"11111111-1111-4111-8111-111111111111","attemptId":"44444444-4444-4444-8444-444444444444","previousAttemptId":null}'::jsonb);
 insert into auth.users(id,email) values('33333333-3333-4333-8333-333333333333','new@example.invalid');
 select cms_private.coordinate_admin_invitation('{"action":"record","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":"11111111-1111-4111-8111-111111111111","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"observation":{"kind":"confirmed","authUserId":"33333333-3333-4333-8333-333333333333"}}'::jsonb);
 select cms_private.coordinate_account_activation('{"action":"link","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":"11111111-1111-4111-8111-111111111111","evidence":{"kind":"identity-provenance","evidenceId":"55555555-5555-4555-8555-555555555555","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"not-applicable"}}'::jsonb);
}

session "a"
step "a_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "a_activate" { select cms_private.coordinate_account_activation('{"action":"activate","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":null,"evidence":{"kind":"initial-invitation-completed","evidenceId":"66666666-6666-4666-8666-666666666666","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"completed"}}'::jsonb); }
step "a_commit" { COMMIT; }
step "verify" { DO $$ BEGIN IF (SELECT count(*) FROM cms_private.account_activation_receipts)<>1
 OR (SELECT count(*) FROM public.cms_admins WHERE user_id='33333333-3333-4333-8333-333333333333')<>1 THEN RAISE EXCEPTION 'Completion granted twice';END IF;END $$; }
session "b"
step "b_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_busy" { select cms_private.coordinate_account_activation('{"action":"activate","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":null,"evidence":{"kind":"initial-invitation-completed","evidenceId":"66666666-6666-4666-8666-666666666666","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"completed"}}'::jsonb); }
step "b_rollback" { ROLLBACK; }
step "b_explicit" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_replay" { select cms_private.coordinate_account_activation('{"action":"activate","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":null,"evidence":{"kind":"initial-invitation-completed","evidenceId":"66666666-6666-4666-8666-666666666666","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"completed"}}'::jsonb); }
step "b_commit" { COMMIT; }
permutation "a_begin" "a_activate" "b_begin" "b_busy" "b_rollback" "a_commit" "b_explicit" "b_replay" "b_commit" "verify"
