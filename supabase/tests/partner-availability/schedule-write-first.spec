# NOT_EXECUTED — ENVIRONMENT_UNAVAILABLE. Run in a fresh qualified local DB.
setup
{
 DO $$ BEGIN
  IF left(current_database(),30) <> 'cms_partner_availability_test_'
   OR EXISTS(SELECT 1 FROM public.partners) OR EXISTS(SELECT 1 FROM public.accounts) THEN
   RAISE EXCEPTION 'Fresh disposable LOCAL database required'; END IF;
 END $$;
 INSERT INTO auth.users(id) VALUES ('11111111-1111-4111-8111-111111111111');
 INSERT INTO public.cms_admins VALUES ('11111111-1111-4111-8111-111111111111');
 INSERT INTO public.accounts(user_id,role,status,display_name)
 VALUES('11111111-1111-4111-8111-111111111111','administrator','active','Synthetic');
 INSERT INTO public.partners(id,name,website) VALUES
 ('22222222-2222-4222-8222-222222222222','Race','race.example.invalid'),
 ('33333333-3333-4333-8333-333333333333','Deletion race','delete.example.invalid');
 INSERT INTO public.offers(id,partner_id,title,description,publication_mode,starts_on,published_at)
 VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-000000000001','22222222-2222-4222-8222-222222222222','Draft','Draft','now',NULL,NULL),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000002','22222222-2222-4222-8222-222222222222','Schedule','Schedule','scheduled',cms_private.business_date()+10,transaction_timestamp()),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000003','22222222-2222-4222-8222-222222222222','Inactive','Inactive','now',cms_private.business_date(),transaction_timestamp());
 UPDATE public.offers SET enabled=false WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-000000000003';
}
teardown { SELECT 'Preserve this evidence; discard disposable DB before next spec'; }
session "disable"
step "d_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
 SELECT set_config('request.jwt.claims',chr(123) || '"sub":"11111111-1111-4111-8111-111111111111"' || chr(125),true); }
step "d_change" { SELECT public.set_partner_availability('22222222-2222-4222-8222-222222222222',false); }
step "d_commit" { COMMIT; }
session "writer"
step "w_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
 SELECT set_config('request.jwt.claims',chr(123) || '"sub":"11111111-1111-4111-8111-111111111111"' || chr(125),true); }
step "w_change" { SELECT public.save_offer(p_id=>'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',p_partner_id=>'22222222-2222-4222-8222-222222222222',p_title=>'Schedule',p_description=>'Schedule',p_publication_mode=>'scheduled',p_starts_on=>cms_private.business_date()+20,p_publish=>true); }
step "w_commit" { COMMIT; }
step "verify" { DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.offers o JOIN public.partners p ON p.id=o.partner_id
   WHERE NOT p.available AND public.offer_effective_status(o) IN ('active','scheduled'))
   OR EXISTS(SELECT 1 FROM public.partners p WHERE NOT p.ever_associated
     AND EXISTS(SELECT 1 FROM public.offers o WHERE o.partner_id=p.id)) THEN
  RAISE EXCEPTION 'Committed availability/history invariant violated'; END IF;
 END $$; }
permutation "w_begin" "w_change" "d_begin" "d_change" "w_commit" "d_commit" "verify"
