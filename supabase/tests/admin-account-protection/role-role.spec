setup
{
 insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222'),('33333333-3333-4333-8333-333333333333');
 insert into public.accounts(user_id,role,status,display_name) values
 ('11111111-1111-4111-8111-111111111111','administrator','active','A'),('22222222-2222-4222-8222-222222222222','administrator','active','B'),('33333333-3333-4333-8333-333333333333','student','active','S');
 insert into public.cms_admins(user_id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
}

session "a"
step "a_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "a_change" { SELECT cms_private.manage_account_contained('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','change-role','student')->>'changed'; }
step "a_commit" { COMMIT; }
step "verify" { DO $$ BEGIN
 IF (SELECT count(*) FROM public.accounts x JOIN public.cms_admins m USING(user_id) WHERE x.role='administrator' AND x.status='active')<>1
 OR (SELECT count(*) FROM cms_private.account_management_receipts)<>1 THEN RAISE EXCEPTION 'Invariant violation'; END IF;
 END $$; }

session "b"
step "b_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_busy" { SELECT cms_private.manage_account_contained('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','change-role','student'); }
step "b_rollback" { ROLLBACK; }
step "b_again_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_revoked" { SELECT cms_private.manage_account_contained('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','change-role','student'); }
step "b_again_rollback" { ROLLBACK; }

permutation "a_begin" "a_change" "b_begin" "b_busy" "b_rollback" "a_commit" "b_again_begin" "b_revoked" "b_again_rollback" "verify"
