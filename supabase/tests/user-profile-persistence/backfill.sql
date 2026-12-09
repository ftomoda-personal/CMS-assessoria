-- PREPARED / NOT_EXECUTED. Fresh disposable DB: migrations through activation,
-- but NOT the profile migration. This file applies ONLY that new migration.
-- No teardown: discard the entire synthetic DB after inspection.
\set ON_ERROR_STOP on
insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','admin@example.invalid'),('44444444-4444-4444-8444-444444444444','legacy@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin'),('44444444-4444-4444-8444-444444444444','student','active','Nome Composto Sem Partes');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
select cms_private.reserve_user_registration('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','pending@example.invalid','Outro Nome Histórico','student',true);
\ir ../../migrations/20261209010000_user_profile_persistence.sql
do $$begin
 if not exists(select 1 from cms_private.user_profiles where account_user_id='44444444-4444-4444-8444-444444444444' and first_name is null and last_name is null and not names_complete and legacy_display_name='Nome Composto Sem Partes')
  or not exists(select 1 from cms_private.user_profiles where registration_id='33333333-3333-4333-8333-333333333333' and first_name is null and last_name is null and photo_state='reconciliation-required')
  or (select status from public.accounts where user_id='44444444-4444-4444-8444-444444444444')<>'active' then raise exception 'Speculative backfill or eligibility changed';end if;
end;$$;
