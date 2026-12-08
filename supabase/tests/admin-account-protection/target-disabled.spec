setup
{
 insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222'),('33333333-3333-4333-8333-333333333333');
 insert into public.accounts(user_id,role,status,display_name) values
 ('11111111-1111-4111-8111-111111111111','administrator','active','A'),('22222222-2222-4222-8222-222222222222','administrator','active','B'),('33333333-3333-4333-8333-333333333333','student','active','S');
 insert into public.cms_admins(user_id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
}

session "legacy"
step "l_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true); }
step "l_change" { SELECT public.update_account('33333333-3333-4333-8333-333333333333','student','disabled','Updated'); }
step "l_commit" { COMMIT; }
step "verify" { DO $$ BEGIN
 IF (SELECT status FROM public.accounts WHERE user_id='33333333-3333-4333-8333-333333333333')<>'disabled'
 OR EXISTS(SELECT 1 FROM cms_private.account_management_receipts) THEN RAISE EXCEPTION 'Revalidation/rollback failure';END IF;
 END $$; }

session "new"
step "n_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "n_busy" { SELECT cms_private.manage_account_contained('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','change-role','administrator'); }
step "n_rollback" { ROLLBACK; }
step "n_again_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "n_revalidated" { SELECT cms_private.manage_account_contained('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','change-role','administrator'); }
step "n_again_rollback" { ROLLBACK; }

permutation "l_begin" "l_change" "n_begin" "n_busy" "n_rollback" "l_commit" "n_again_begin" "n_revalidated" "n_again_rollback" "verify"
