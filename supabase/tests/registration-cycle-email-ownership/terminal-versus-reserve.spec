# PREPARED / NOT_EXECUTED. Exclusive disposable DB through Increment 01.
# Run independently; discard entire DB after spec. No retries or external Auth.
setup
{
 insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','spec-admin@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Spec Admin');
 insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
 insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state) values('11111111-1111-4111-8111-111111111111','Spec Admin',false,'none');
 SELECT cms_private.reserve_user_registration('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','race@example.invalid','Race User','student',false,'Race','User');
 SET CONSTRAINTS ALL IMMEDIATE;
}

session "terminal"
step "t_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "t_cancel" { DO $$ DECLARE pid uuid;BEGIN SELECT profile_id INTO STRICT pid FROM cms_private.user_profiles WHERE registration_id='22222222-2222-4222-8222-222222222222';PERFORM cms_private.coordinate_user_lifecycle(jsonb_build_object('action','cancel','actorUserId','11111111-1111-4111-8111-111111111111','targetId','intent:22222222-2222-4222-8222-222222222222','profileId',pid,'expectedVersion',1,'confirmed',true,'operationId','44444444-4444-4444-8444-444444444444'));END $$; }
step "t_commit" { COMMIT; }
session "reserve"
step "r_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "r_conflict" { DO $$ BEGIN PERFORM cms_private.reserve_user_registration('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','race@example.invalid','Race User','student',false,'Race','User');RAISE EXCEPTION 'uncommitted terminal ignored';EXCEPTION WHEN lock_not_available THEN NULL;END $$; }
step "r_blocked" { DO $$ DECLARE r jsonb;BEGIN r:=cms_private.reserve_user_registration('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','race@example.invalid','Race User','student',false,'Race','User');IF r->>'decision' IS DISTINCT FROM 'duplicate-email' OR cms_private.classify_registration_cycle_email('race@example.invalid') IS DISTINCT FROM 'terminal' OR (SELECT count(*) FROM cms_private.registration_email_ownership WHERE email_key='race@example.invalid' AND NOT released) IS DISTINCT FROM 0::bigint THEN RAISE EXCEPTION 'RN13 gate or atomic release lost';END IF;END $$; }
step "r_commit" { COMMIT; }
permutation "t_begin" "t_cancel" "r_begin" "r_conflict" "t_commit" "r_blocked" "r_commit"
