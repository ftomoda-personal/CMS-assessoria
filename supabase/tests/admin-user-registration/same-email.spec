setup
{
 insert into auth.users(id,email) values ('11111111-1111-4111-8111-111111111111','admin-a@example.invalid'),('22222222-2222-4222-8222-222222222222','admin-b@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values ('11111111-1111-4111-8111-111111111111','administrator','active','A'),('22222222-2222-4222-8222-222222222222','administrator','active','B');
 insert into public.cms_admins(user_id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
}

session "a"
step "a_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "a_reserve" { SELECT cms_private.reserve_user_registration('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','Name+tag@Example.invalid','Name','student',false)->>'decision'; }
step "a_commit" { COMMIT; }
step "verify" { DO $$ BEGIN IF (SELECT count(*) FROM cms_private.user_registration_intents)<>1
 OR (SELECT count(*) FROM public.cms_admins)<>2 THEN RAISE EXCEPTION 'Registration duplicate/eligibility failure';END IF;END $$; }

session "b"
step "b_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_busy" { SELECT cms_private.reserve_user_registration('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','name+tag@example.invalid','Other','administrator',false); }
step "b_rollback" { ROLLBACK; }
step "b_new" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_duplicate" { DO $$ BEGIN IF cms_private.reserve_user_registration('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','name+tag@example.invalid','Other','administrator',false)->>'decision'<>'duplicate-email' THEN RAISE EXCEPTION 'Duplicate accepted';END IF;END $$; }
step "b_commit" { COMMIT; }
permutation "a_begin" "a_reserve" "b_begin" "b_busy" "b_rollback" "a_commit" "b_new" "b_duplicate" "b_commit" "verify"
