# PREPARED / NOT_EXECUTED; no PostgreSQL transaction spans a Storage call.
setup
{
 insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','admin@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin');
 insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
 select cms_private.reserve_user_registration('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','new@example.invalid','Ana Maria de Souza','student',true,'Ana Maria','de Souza');

 select cms_private.coordinate_admin_invitation('{"action":"reserve","registrationId":"33333333-3333-4333-8333-333333333333","actorUserId":"11111111-1111-4111-8111-111111111111","attemptId":"55555555-5555-4555-8555-555555555555","previousAttemptId":null}'::jsonb);
 insert into auth.users(id,email) values('44444444-4444-4444-8444-444444444444','new@example.invalid');
 select cms_private.coordinate_admin_invitation('{"action":"record","registrationId":"33333333-3333-4333-8333-333333333333","actorUserId":"11111111-1111-4111-8111-111111111111","attemptId":"55555555-5555-4555-8555-555555555555","version":1,"observation":{"kind":"confirmed","authUserId":"44444444-4444-4444-8444-444444444444"}}'::jsonb);
}

session "upload"
step "u_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "u_reserve" { select cms_private.coordinate_user_profile(jsonb_build_object('action','reserve','profileId',profile_id,'actorUserId','11111111-1111-4111-8111-111111111111','binding',jsonb_build_object('operationId','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','profileId',profile_id,'expectedVersion',1,'objectKey','profiles/'||profile_id::text||'/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png','mediaType','image/png','size',58,'sha256',repeat('a',64)))) from cms_private.user_profiles where registration_id='33333333-3333-4333-8333-333333333333'; }
step "u_commit" { COMMIT; }
step "u_finish_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "u_stale_finish" { select cms_private.coordinate_user_profile(jsonb_build_object('action','finish','profileId',profile_id,'actorUserId','11111111-1111-4111-8111-111111111111','binding',jsonb_build_object('operationId','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','profileId',profile_id,'expectedVersion',1,'objectKey','profiles/'||profile_id::text||'/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png','mediaType','image/png','size',58,'sha256',repeat('a',64)),'outcome','stored')) from cms_private.user_profiles where registration_id='33333333-3333-4333-8333-333333333333'; }
step "u_rollback" { ROLLBACK; }
step "verify" { DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM cms_private.user_profiles WHERE registration_id='33333333-3333-4333-8333-333333333333' AND account_user_id='44444444-4444-4444-8444-444444444444' AND first_name='Ana Maria' AND last_name='de Souza' AND photo_operation_id IS NULL AND photo_state='reconciliation-required')
 OR (SELECT count(*) FROM cms_private.user_profiles WHERE registration_id='33333333-3333-4333-8333-333333333333')<>1 THEN RAISE EXCEPTION 'Link lost profile or stale photo became confirmed';END IF;END $$; }
session "linker"
step "l_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "l_link" { select cms_private.coordinate_account_activation('{"action":"link","registrationId":"33333333-3333-4333-8333-333333333333","actorUserId":"11111111-1111-4111-8111-111111111111","evidence":{"kind":"identity-provenance","evidenceId":"66666666-6666-4666-8666-666666666666","registrationId":"33333333-3333-4333-8333-333333333333","attemptId":"55555555-5555-4555-8555-555555555555","version":1,"authUserId":"44444444-4444-4444-8444-444444444444","email":"new@example.invalid","intendedRole":"student","passwordStep":"not-applicable"}}'::jsonb); }
step "l_commit" { COMMIT; }
permutation "u_begin" "u_reserve" "u_commit" "l_begin" "l_link" "l_commit" "u_finish_begin" "u_stale_finish" "u_rollback" "verify"
