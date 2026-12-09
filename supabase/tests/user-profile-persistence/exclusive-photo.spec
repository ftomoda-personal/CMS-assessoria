# PREPARED / NOT_EXECUTED; one initial photo dispatch per canonical profile.
setup
{
 insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','admin@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin');
 insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
 select cms_private.reserve_user_registration('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','new@example.invalid','Ana Maria de Souza','student',true,'Ana Maria','de Souza');
}
session "a"
step "a_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "a_reserve" { select cms_private.coordinate_user_profile(jsonb_build_object('action','reserve','profileId',profile_id,'actorUserId','11111111-1111-4111-8111-111111111111','binding',jsonb_build_object('operationId','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','profileId',profile_id,'expectedVersion',1,'objectKey','profiles/'||profile_id::text||'/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png','mediaType','image/png','size',58,'sha256',repeat('a',64)))) from cms_private.user_profiles where registration_id='33333333-3333-4333-8333-333333333333'; }
step "a_commit" { COMMIT; }
step "verify" { DO $$ BEGIN IF (SELECT count(*) FROM cms_private.profile_photo_attempts)<>1
 OR (SELECT state FROM cms_private.profile_photo_attempts)<>'processing'
 OR (SELECT photo_operation_id FROM cms_private.user_profiles WHERE registration_id='33333333-3333-4333-8333-333333333333') IS NOT NULL THEN RAISE EXCEPTION 'Duplicate or falsely confirmed upload';END IF;END $$; }
session "b"
step "b_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_busy" { select cms_private.coordinate_user_profile(jsonb_build_object('action','reserve','profileId',profile_id,'actorUserId','11111111-1111-4111-8111-111111111111','binding',jsonb_build_object('operationId','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','profileId',profile_id,'expectedVersion',1,'objectKey','profiles/'||profile_id::text||'/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.png','mediaType','image/png','size',58,'sha256',repeat('a',64)))) from cms_private.user_profiles where registration_id='33333333-3333-4333-8333-333333333333'; }
step "b_rollback" { ROLLBACK; }
step "b_explicit" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_denied" { select cms_private.coordinate_user_profile(jsonb_build_object('action','reserve','profileId',profile_id,'actorUserId','11111111-1111-4111-8111-111111111111','binding',jsonb_build_object('operationId','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','profileId',profile_id,'expectedVersion',2,'objectKey','profiles/'||profile_id::text||'/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.png','mediaType','image/png','size',58,'sha256',repeat('a',64)))) from cms_private.user_profiles where registration_id='33333333-3333-4333-8333-333333333333'; }
step "b_end" { ROLLBACK; }
permutation "a_begin" "a_reserve" "b_begin" "b_busy" "b_rollback" "a_commit" "b_explicit" "b_denied" "b_end" "verify"
