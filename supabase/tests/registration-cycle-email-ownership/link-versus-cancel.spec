# PREPARED / NOT_EXECUTED. Exclusive disposable DB through Increment 01.
# Run independently; discard entire DB after spec. No retries or external Auth.
setup
{
 insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','spec-admin@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Spec Admin');
 insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
 insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state) values('11111111-1111-4111-8111-111111111111','Spec Admin',false,'none');
 SELECT cms_private.reserve_user_registration('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','race@example.invalid','Race User','student',false,'Race','User');

 SELECT cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','registrationId','22222222-2222-4222-8222-222222222222','actorUserId','11111111-1111-4111-8111-111111111111','attemptId','55555555-5555-4555-8555-555555555555','previousAttemptId',null));
 INSERT INTO auth.users(id,email) VALUES('66666666-6666-4666-8666-666666666666','race@example.invalid');
 SELECT cms_private.coordinate_admin_invitation(jsonb_build_object('action','record','registrationId','22222222-2222-4222-8222-222222222222','actorUserId','11111111-1111-4111-8111-111111111111','attemptId','55555555-5555-4555-8555-555555555555','version',1,'observation',jsonb_build_object('kind','confirmed','authUserId','66666666-6666-4666-8666-666666666666')));
 SET CONSTRAINTS ALL IMMEDIATE;
}

session "cancel"
step "c_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "c_cancel" { DO $$ DECLARE pid uuid;BEGIN SELECT profile_id INTO STRICT pid FROM cms_private.user_profiles WHERE registration_id='22222222-2222-4222-8222-222222222222';PERFORM cms_private.coordinate_user_lifecycle(jsonb_build_object('action','cancel','actorUserId','11111111-1111-4111-8111-111111111111','targetId','intent:22222222-2222-4222-8222-222222222222','profileId',pid,'expectedVersion',1,'confirmed',true,'operationId','44444444-4444-4444-8444-444444444444'));END $$; }
step "c_commit" { COMMIT; }
session "link"
step "l_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "l_conflict" { DO $$ BEGIN PERFORM cms_private.coordinate_account_activation(jsonb_build_object('action','link','registrationId','22222222-2222-4222-8222-222222222222','actorUserId','11111111-1111-4111-8111-111111111111','evidence',jsonb_build_object('kind','identity-provenance','evidenceId','77777777-7777-4777-8777-777777777777','registrationId','22222222-2222-4222-8222-222222222222','attemptId','55555555-5555-4555-8555-555555555555','version',1,'authUserId','66666666-6666-4666-8666-666666666666','email','race@example.invalid','intendedRole','student','passwordStep','not-applicable')));RAISE EXCEPTION 'link ignored locks';EXCEPTION WHEN lock_not_available THEN NULL;END $$; }
step "l_terminal" { DO $$ BEGIN BEGIN PERFORM cms_private.coordinate_account_activation(jsonb_build_object('action','link','registrationId','22222222-2222-4222-8222-222222222222','actorUserId','11111111-1111-4111-8111-111111111111','evidence',jsonb_build_object('kind','identity-provenance','evidenceId','77777777-7777-4777-8777-777777777777','registrationId','22222222-2222-4222-8222-222222222222','attemptId','55555555-5555-4555-8555-555555555555','version',1,'authUserId','66666666-6666-4666-8666-666666666666','email','race@example.invalid','intendedRole','student','passwordStep','not-applicable')));RAISE EXCEPTION 'old proof linked terminal';EXCEPTION WHEN sqlstate '22024' THEN NULL;END;IF EXISTS(SELECT 1 FROM public.accounts WHERE user_id='66666666-6666-4666-8666-666666666666') OR EXISTS(SELECT 1 FROM cms_private.account_registration_links WHERE registration_id='22222222-2222-4222-8222-222222222222') THEN RAISE EXCEPTION 'partial link persisted';END IF;END $$; }
step "l_commit" { COMMIT; }
permutation "c_begin" "c_cancel" "l_begin" "l_conflict" "c_commit" "l_terminal" "l_commit"
