# PREPARED / NOT_EXECUTED. Linked pending resend, old proof denied, new proof allowed.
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

session "resend"
step "r_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "r_expire" { select cms_private.coordinate_admin_invitation('{"action":"expire","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":"11111111-1111-4111-8111-111111111111","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"observation":{"kind":"expired","authUserId":"33333333-3333-4333-8333-333333333333"}}'::jsonb); }
step "r_reserve" { select cms_private.coordinate_admin_invitation('{"action":"reserve","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":"11111111-1111-4111-8111-111111111111","attemptId":"77777777-7777-4777-8777-777777777777","previousAttemptId":"44444444-4444-4444-8444-444444444444"}'::jsonb); }
step "r_record" { select cms_private.coordinate_admin_invitation('{"action":"record","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":"11111111-1111-4111-8111-111111111111","attemptId":"77777777-7777-4777-8777-777777777777","version":2,"observation":{"kind":"confirmed","authUserId":"33333333-3333-4333-8333-333333333333"}}'::jsonb); }
step "r_commit" { COMMIT; }
step "verify" { DO $$ BEGIN IF (SELECT count(*) FROM cms_private.account_activation_receipts)<>1
 OR (SELECT version FROM cms_private.account_activation_receipts)<>2
 OR (SELECT origin_version FROM cms_private.account_registration_links)<>1 THEN RAISE EXCEPTION 'Lost origin or stale completion';END IF;END $$; }
session "completion"
step "c_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "c_busy" { select cms_private.coordinate_account_activation('{"action":"activate","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":null,"evidence":{"kind":"initial-invitation-completed","evidenceId":"66666666-6666-4666-8666-666666666666","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"completed"}}'::jsonb); }
step "c_rollback" { ROLLBACK; }
step "c_explicit" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "c_old" { select cms_private.coordinate_account_activation('{"action":"activate","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":null,"evidence":{"kind":"initial-invitation-completed","evidenceId":"66666666-6666-4666-8666-666666666666","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"44444444-4444-4444-8444-444444444444","version":1,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"completed"}}'::jsonb); }
step "c_reset" { ROLLBACK; BEGIN ISOLATION LEVEL READ COMMITTED; }
step "c_new" { select cms_private.coordinate_account_activation('{"action":"activate","registrationId":"22222222-2222-4222-8222-222222222222","actorUserId":null,"evidence":{"kind":"initial-invitation-completed","evidenceId":"88888888-8888-4888-8888-888888888888","registrationId":"22222222-2222-4222-8222-222222222222","attemptId":"77777777-7777-4777-8777-777777777777","version":2,"authUserId":"33333333-3333-4333-8333-333333333333","email":"new@example.invalid","intendedRole":"administrator","passwordStep":"completed"}}'::jsonb); }
step "c_commit" { COMMIT; }
permutation "r_begin" "r_expire" "r_reserve" "r_record" "c_begin" "c_busy" "c_rollback" "r_commit" "c_explicit" "c_old" "c_reset" "c_new" "c_commit" "verify"
