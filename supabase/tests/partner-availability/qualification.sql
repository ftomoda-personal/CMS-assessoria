-- NOT_EXECUTED — ENVIRONMENT_UNAVAILABLE at preparation.
-- psql, ON_ERROR_STOP, disposable LOCAL DB cms_partner_availability_test_* ONLY.
-- Requires foundation, I-01 and 20261207000000_partner_availability.sql installed
-- by the qualified common owner. Never run against a hosted/real-data project.
\set ON_ERROR_STOP on
begin;
do $$ begin
  if left(current_database(),30) <> 'cms_partner_availability_test_' then
    raise exception 'Disposable local database required';
  end if;
  if exists(select 1 from public.partners) or exists(select 1 from public.offers)
    or exists(select 1 from public.accounts) or exists(select 1 from public.cms_admins) then
    raise exception 'Empty fixture database required';
  end if;
end $$;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111');
insert into public.cms_admins(user_id) values ('11111111-1111-4111-8111-111111111111');
insert into public.accounts(user_id,role,status,display_name)
  values ('11111111-1111-4111-8111-111111111111','administrator','active','Synthetic administrator');
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111"}',true);

create function pg_temp.check_it(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Assertion failed: %', label; end if; end $$;
create function pg_temp.must_reject(statement text, expected text default null) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if expected is null or SQLSTATE = expected then return; end if;
    raise exception 'Unexpected rejection %: %', SQLSTATE, SQLERRM;
  end;
  raise exception 'Unexpected successful operation: %', statement;
end $$;

insert into public.partners(id,name,website) values
 ('22222222-2222-4222-8222-222222222222','Mixed','mixed.example.invalid'),
 ('33333333-3333-4333-8333-333333333333','Unrelated','other.example.invalid'),
 ('44444444-4444-4444-8444-444444444444','Never associated','free.example.invalid');
select pg_temp.check_it((select bool_and(available) from public.partners),'new Partners default available');
select pg_temp.check_it(not exists(select 1 from cms_private.partner_availability_events),'default creates no fictitious event');

-- Draft, active, scheduled, inactive, expired and soft-deleted, plus unrelated.
insert into public.offers(id,partner_id,title,description) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000001','22222222-2222-4222-8222-222222222222','Draft','Draft'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000002','22222222-2222-4222-8222-222222222222','Active','Active'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000003','22222222-2222-4222-8222-222222222222','Schedule','Schedule'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000004','22222222-2222-4222-8222-222222222222','Inactive','Inactive'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000005','22222222-2222-4222-8222-222222222222','Expired','Expired'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000006','22222222-2222-4222-8222-222222222222','Deleted','Deleted'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000007','33333333-3333-4333-8333-333333333333','Other','Other');
update public.offers set published_at = transaction_timestamp(), starts_on = cms_private.business_date()
 where id in ('aaaaaaaa-aaaa-4aaa-8aaa-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-000000000004','aaaaaaaa-aaaa-4aaa-8aaa-000000000005');
update public.offers set publication_mode='scheduled', starts_on=cms_private.business_date()+10, published_at=transaction_timestamp()
 where id='aaaaaaaa-aaaa-4aaa-8aaa-000000000003';
update public.offers set enabled=false where id='aaaaaaaa-aaaa-4aaa-8aaa-000000000004';
-- Prepare an expired row without violating insert/publication normalization.
update public.offers set starts_on=cms_private.business_date()-10, has_expiration=true, expires_on=cms_private.business_date()-1
 where id='aaaaaaaa-aaaa-4aaa-8aaa-000000000005';
select public.soft_delete_offer('aaaaaaaa-aaaa-4aaa-8aaa-000000000006');
create temporary table before_offers on commit drop as select id,to_jsonb(o) snapshot from public.offers o;

create temporary table result on commit drop as
 select public.set_partner_availability('22222222-2222-4222-8222-222222222222',false) receipt;
select pg_temp.check_it((select receipt @> '{"changed":true,"available":false,"deactivated":1,"schedules_cancelled":1,"unaffected":3}' from result),'actual counts');
select pg_temp.check_it((select not available from public.partners where id='22222222-2222-4222-8222-222222222222'),'Partner disabled');
select pg_temp.check_it((select public.offer_effective_status(o)='inactive' from public.offers o where id='aaaaaaaa-aaaa-4aaa-8aaa-000000000002'),'active inactivated');
select pg_temp.check_it((select public.offer_effective_status(o)='draft' and starts_on is null and published_at is null from public.offers o where id='aaaaaaaa-aaaa-4aaa-8aaa-000000000003'),'schedule becomes unscheduled draft');
select pg_temp.check_it((select bool_and(to_jsonb(o)=b.snapshot) from public.offers o join before_offers b using(id)
 where o.id not in ('aaaaaaaa-aaaa-4aaa-8aaa-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-000000000003')),'other states/Partner unchanged');
select pg_temp.check_it((select bool_and(fx.before_row=b.snapshot) from cms_private.partner_offer_effects fx join before_offers b on b.id=fx.offer_id),'full original audit snapshot');
select pg_temp.check_it((select ever_associated from public.partners where id='22222222-2222-4222-8222-222222222222'),'association marker preserved');
select pg_temp.must_reject($q$delete from public.partners where id='22222222-2222-4222-8222-222222222222'$q$);
select pg_temp.must_reject($q$insert into public.offers(partner_id) values('22222222-2222-4222-8222-222222222222')$q$,'23514');
select pg_temp.must_reject($q$select public.save_offer(p_partner_id=>'22222222-2222-4222-8222-222222222222',p_title=>'New',p_description=>'New',p_publish=>true)$q$,'23514');
select pg_temp.must_reject($q$select public.save_offer(p_id=>'aaaaaaaa-aaaa-4aaa-8aaa-000000000003',p_partner_id=>'22222222-2222-4222-8222-222222222222',p_title=>'Again',p_description=>'Again',p_publish=>true)$q$,'23514');
select pg_temp.must_reject($q$select public.set_offer_enabled('aaaaaaaa-aaaa-4aaa-8aaa-000000000002',true)$q$,'23514');
select pg_temp.must_reject($q$select public.activate_scheduled_offer('aaaaaaaa-aaaa-4aaa-8aaa-000000000003')$q$);
select pg_temp.must_reject($q$update public.offers set partner_id='22222222-2222-4222-8222-222222222222' where id='aaaaaaaa-aaaa-4aaa-8aaa-000000000007'$q$,'23514');
-- Historical draft/inactive descriptions are legitimate; no new association.
update public.offers set title=title||' revised' where id in ('aaaaaaaa-aaaa-4aaa-8aaa-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-000000000004');
select pg_temp.must_reject($q$delete from cms_private.partner_offer_effects$q$,'23514');
select pg_temp.must_reject($q$truncate cms_private.partner_availability_events cascade$q$,'23514');
create temporary table disabled_offers on commit drop as select id,to_jsonb(o) snapshot from public.offers o;
select public.set_partner_availability('22222222-2222-4222-8222-222222222222',true);
select pg_temp.check_it((select bool_and(to_jsonb(o)=b.snapshot) from public.offers o join disabled_offers b using(id)),'reactivation never changes Offers');
select pg_temp.check_it(public.set_partner_availability('22222222-2222-4222-8222-222222222222',true)
 @> '{"changed":false,"event_id":null,"deactivated":0,"schedules_cancelled":0}', 'repeated desired state is no-op');
select pg_temp.must_reject($q$select public.activate_scheduled_offer('aaaaaaaa-aaaa-4aaa-8aaa-000000000003')$q$);
select pg_temp.must_reject($q$select public.set_offer_enabled('aaaaaaaa-aaaa-4aaa-8aaa-000000000003',true)$q$);

-- Empty Partner lifecycle / eligible deletion; history survives eligible delete.
select pg_temp.check_it(public.set_partner_availability('44444444-4444-4444-8444-444444444444',false)
 @> '{"deactivated":0,"schedules_cancelled":0,"unaffected":0}', 'empty Partner');
delete from public.partners where id='44444444-4444-4444-8444-444444444444';
select pg_temp.check_it(exists(select 1 from cms_private.partner_availability_events where partner_id='44444444-4444-4444-8444-444444444444'),'availability history survives eligible deletion');

-- Inject a failure AFTER earlier effects; exception subtransaction must roll back
-- availability, all Offer writes and the journal together.
create function pg_temp.inject_failure() returns trigger language plpgsql as $$
begin if NEW.id='aaaaaaaa-aaaa-4aaa-8aaa-000000000005' then raise exception 'Injected failure'; end if; return NEW; end $$;
-- Force a failure after the earlier active row was updated: enable it explicitly.
select public.set_offer_enabled('aaaaaaaa-aaaa-4aaa-8aaa-000000000002',true);
-- Make another later row active, then inject failure on its update.
update public.offers set has_expiration=false, expires_on=null where id='aaaaaaaa-aaaa-4aaa-8aaa-000000000005';
create trigger zz_availability_failure before update on public.offers for each row execute function pg_temp.inject_failure();
create temporary table rollback_before on commit drop as select id,to_jsonb(o) snapshot from public.offers o;
create temporary table audit_before on commit drop as select count(*) n, (select count(*) from cms_private.partner_offer_effects) effects from cms_private.partner_availability_events;
select pg_temp.must_reject($q$select public.set_partner_availability('22222222-2222-4222-8222-222222222222',false)$q$);
select pg_temp.check_it((select available from public.partners where id='22222222-2222-4222-8222-222222222222'),'failed cascade rolls back Partner');
select pg_temp.check_it((select bool_and(to_jsonb(o)=b.snapshot) from public.offers o join rollback_before b using(id)),'failed cascade rolls back all Offers');
select pg_temp.check_it((select count(*)=(select n from audit_before) from cms_private.partner_availability_events),'failed cascade rolls back journal');
select pg_temp.check_it((select count(*)=(select effects from audit_before) from cms_private.partner_offer_effects),'failed cascade rolls back effects journal');
drop trigger zz_availability_failure on public.offers;
-- A BEFORE trigger suppressing a write must not create a phantom effect receipt.
create function pg_temp.suppress_effect() returns trigger language plpgsql as $$
begin if NEW.id='aaaaaaaa-aaaa-4aaa-8aaa-000000000002' then return null; end if; return NEW; end $$;
create trigger zz_availability_suppression before update on public.offers for each row execute function pg_temp.suppress_effect();
select pg_temp.must_reject($q$select public.set_partner_availability('22222222-2222-4222-8222-222222222222',false)$q$,'23514');
select pg_temp.check_it((select available from public.partners where id='22222222-2222-4222-8222-222222222222'),'suppressed effect rolls back Partner');
select pg_temp.check_it((select count(*)=(select n from audit_before) from cms_private.partner_availability_events),'suppressed effect rolls back journal');
drop trigger zz_availability_suppression on public.offers;

-- Ever-associated survives removal of the last current association.
insert into public.partners(id,name,website) values ('55555555-5555-4555-8555-555555555555','Historical only','history.example.invalid');
insert into public.offers(id,partner_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-000000000008','55555555-5555-4555-8555-555555555555');
update public.offers set partner_id=null where id='aaaaaaaa-aaaa-4aaa-8aaa-000000000008';
select pg_temp.must_reject($q$delete from public.partners where id='55555555-5555-4555-8555-555555555555'$q$);
select pg_temp.must_reject($q$update public.partners set ever_associated=false where id='55555555-5555-4555-8555-555555555555'$q$);


-- Effective grants, no API execution or journal capability even for an admin.
select pg_temp.check_it(not has_function_privilege('authenticated','public.set_partner_availability(uuid,boolean)','EXECUTE'),'new operation remains contained');
select pg_temp.check_it(not has_function_privilege('service_role','public.set_partner_availability(uuid,boolean)','EXECUTE'),'no service role capability');
select pg_temp.check_it(not has_table_privilege('authenticated','cms_private.partner_offer_effects','SELECT,INSERT,UPDATE,DELETE'),'journal private');
set local role authenticated;
select pg_temp.must_reject($q$select public.set_partner_availability('22222222-2222-4222-8222-222222222222',false)$q$,'42501');
reset role;
select set_config('request.jwt.claim.sub','99999999-9999-4999-8999-999999999999',true);
select set_config('request.jwt.claims','{"sub":"99999999-9999-4999-8999-999999999999"}',true);
select pg_temp.must_reject($q$select public.set_partner_availability('22222222-2222-4222-8222-222222222222',false)$q$,'42501');
rollback;
