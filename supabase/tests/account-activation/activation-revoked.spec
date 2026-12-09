# PREPARED / NOT_EXECUTED. Uses contained I-01 compatibility, not global privileged safety.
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

session "revoker"
step "r_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true); }
step "r_disable" { SELECT public.update_account('33333333-3333-4333-8333-333333333333','administrator','disabled','Name'); }
step "r_commit" { COMMIT; }
step "verify" { DO $$ BEGIN IF (SELECT status FROM public.accounts WHERE user_id='33333333-3333-4333-8333-333333333333')<>'disabled'
 OR (SELECT count(*) FROM cms_private.account_activation_receipts)>1
 OR EXISTS(SELECT 1 FROM public.cms_admins WHERE user_id='33333333-3333-4333-8333-333333333333') THEN RAISE EXCEPTION 'Revocation overwritten';END IF;END $$; }
session "completion"
step "c_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "c_busy" { select cms_private.coordinate_account_activation('{"action":"activate","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":null,"evidence":{"kind":"initial-invitation-completed","evidenceId":"66666666-6666-4666-8666-666666666666","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"completed"}}'::jsonb); }
step "c_rollback" { ROLLBACK; }
step "c_activate" { select cms_private.coordinate_account_activation('{"action":"activate","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":null,"evidence":{"kind":"initial-invitation-completed","evidenceId":"66666666-6666-4666-8666-666666666666","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"completed"}}'::jsonb); }
step "c_commit" { COMMIT; }
step "c_explicit" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "c_denied" { select cms_private.coordinate_account_activation('{"action":"activate","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":null,"evidence":{"kind":"initial-invitation-completed","evidenceId":"66666666-6666-4666-8666-666666666666","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"completed"}}'::jsonb); }
step "c_end" { ROLLBACK; }
permutation "r_begin" "r_disable" "c_begin" "c_busy" "c_rollback" "r_commit" "c_explicit" "c_denied" "c_end" "verify"
permutation "c_begin" "c_activate" "c_commit" "r_begin" "r_disable" "r_commit" "c_explicit" "c_denied" "c_end" "verify"
