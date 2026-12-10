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

session "reserve"
step "o_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "o_reserve" { SELECT cms_private.reserve_user_registration('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','race@example.invalid','Race User','student',false,'Race','User'); }
step "o_commit" { COMMIT; }
session "historical_writer"
step "h_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "h_guard" { DO $$ BEGIN LOCK TABLE public.cms_admins,public.accounts IN SHARE ROW EXCLUSIVE MODE NOWAIT;RAISE EXCEPTION 'leading locks not held';EXCEPTION WHEN lock_not_available THEN NULL;END $$; }
step "h_insert" { DO $$ BEGIN BEGIN
 INSERT INTO auth.users(id,email) VALUES('66666666-6666-4666-8666-666666666666','race@example.invalid');
 INSERT INTO public.accounts(user_id,role,status,display_name) VALUES('66666666-6666-4666-8666-666666666666','student','pending_invitation','Legacy');
 INSERT INTO cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state) VALUES('66666666-6666-4666-8666-666666666666','Legacy',false,'none');
 RAISE EXCEPTION 'historical account stole reserved email';EXCEPTION WHEN unique_violation THEN NULL;END;
 IF EXISTS(SELECT 1 FROM public.accounts WHERE user_id='66666666-6666-4666-8666-666666666666') OR (SELECT count(*) FROM cms_private.registration_email_ownership WHERE email_key='race@example.invalid' AND NOT released) IS DISTINCT FROM 1::bigint THEN RAISE EXCEPTION 'partial account/history survived';END IF;END $$; }
step "h_commit" { COMMIT; }
permutation "o_begin" "o_reserve" "h_begin" "h_guard" "o_commit" "h_insert" "h_commit"
