# PREPARED / NOT_EXECUTED. Exclusive disposable DB through Increment 01.
# Run independently; discard entire DB after spec. No retries or external Auth.
setup
{
 insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','spec-admin@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Spec Admin');
 insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
 insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state) values('11111111-1111-4111-8111-111111111111','Spec Admin',false,'none');
 SET CONSTRAINTS ALL IMMEDIATE;
}

session "first"
step "a_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "a_reserve" { DO $$ DECLARE r jsonb;BEGIN r:=cms_private.reserve_user_registration('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','race@example.invalid','Race User','student',false,'Race','User');IF r->>'decision' IS DISTINCT FROM 'accepted' THEN RAISE EXCEPTION 'first not accepted';END IF;END $$; }
step "a_commit" { COMMIT; }
session "second"
step "b_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_conflict" { DO $$ BEGIN PERFORM cms_private.reserve_user_registration('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','race@example.invalid','Race User','student',false,'Race','User');RAISE EXCEPTION 'simultaneous reserve accepted';EXCEPTION WHEN lock_not_available THEN NULL;END $$; }
step "b_duplicate" { DO $$ DECLARE r jsonb;BEGIN r:=cms_private.reserve_user_registration('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','race@example.invalid','Race User','student',false,'Race','User');IF r->>'decision' IS DISTINCT FROM 'duplicate-email' OR (SELECT count(*) FROM cms_private.registration_email_ownership WHERE email_key='race@example.invalid' AND NOT released) IS DISTINCT FROM 1::bigint OR EXISTS(SELECT 1 FROM cms_private.user_registration_intents WHERE registration_id='33333333-3333-4333-8333-333333333333') THEN RAISE EXCEPTION 'duplicate produced another cycle';END IF;END $$; }
step "b_commit" { COMMIT; }
permutation "a_begin" "a_reserve" "b_begin" "b_conflict" "a_commit" "b_duplicate" "b_commit"
