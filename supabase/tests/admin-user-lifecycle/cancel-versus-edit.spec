# PREPARED / NOT_EXECUTED. Exclusive disposable DB; two RC owned transactions.
# Terminal winner holds the existing coarse locks; loser must conflict, then
# terminal triggers must reject a stale ordinary profile writer after COMMIT.
setup
{
 insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','admin@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin');
 insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
 insert into cms_private.user_profiles(account_user_id,first_name,last_name,legacy_display_name,names_complete,photo_state) values('11111111-1111-4111-8111-111111111111',null,null,'Admin',false,'none');
 select cms_private.reserve_user_registration('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','pending@example.invalid','Pending','student',false,'Pending','');
}
session "terminal"
step "t_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "t_cancel" { DO $$ DECLARE pid uuid;BEGIN SELECT profile_id INTO STRICT pid FROM cms_private.user_profiles WHERE registration_id='22222222-2222-4222-8222-222222222222';PERFORM cms_private.coordinate_user_lifecycle(jsonb_build_object('action','cancel','actorUserId','11111111-1111-4111-8111-111111111111','targetId','intent:22222222-2222-4222-8222-222222222222','profileId',pid,'expectedVersion',1,'confirmed',true,'operationId','33333333-3333-4333-8333-333333333333'));END $$; }
step "t_commit" { COMMIT; }
session "writer"
step "w_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "w_locked" { DO $$ BEGIN PERFORM cms_private.coordinate_admin_user_edit('{"action":"save","actorUserId":"11111111-1111-4111-8111-111111111111","targetId":"intent:22222222-2222-4222-8222-222222222222","operationId":"44444444-4444-4444-8444-444444444444","expectedVersion":1,"patch":{"firstName":"Late"}}');RAISE EXCEPTION 'Coarse coordination ignored';EXCEPTION WHEN lock_not_available THEN NULL;END $$; }
step "w_terminal" { DO $$ BEGIN BEGIN UPDATE cms_private.user_profiles SET first_name='Late',version=version+1 WHERE registration_id='22222222-2222-4222-8222-222222222222';RAISE EXCEPTION 'Terminal profile changed';EXCEPTION WHEN sqlstate '22024' THEN NULL;END;IF NOT EXISTS(SELECT 1 FROM cms_private.user_profiles p JOIN cms_private.user_lifecycle_terminals t USING(profile_id) WHERE p.registration_id='22222222-2222-4222-8222-222222222222' AND t.state='cancelled' AND p.first_name='Pending') THEN RAISE EXCEPTION 'Terminal/profile history missing';END IF;END $$; }
step "w_commit" { COMMIT; }
permutation "t_begin" "t_cancel" "w_begin" "w_locked" "t_commit" "w_terminal" "w_commit"
