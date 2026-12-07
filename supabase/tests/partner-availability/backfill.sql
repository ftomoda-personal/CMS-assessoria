-- NOT_EXECUTED — ENVIRONMENT_UNAVAILABLE.
-- Fresh disposable LOCAL DB, foundation + I-01 installed, BEFORE availability.
-- One psql session; this explicitly includes ONLY the new migration.
\set ON_ERROR_STOP on
do $$ begin
 if left(current_database(),30) <> 'cms_partner_availability_test_'
   or exists(select 1 from public.partners) or exists(select 1 from public.offers) then
   raise exception 'Fresh disposable LOCAL baseline required'; end if;
end $$;
insert into public.partners(id,name,website) values
 ('22222222-2222-4222-8222-222222222222','Associated legacy','legacy.example.invalid'),
 ('33333333-3333-4333-8333-333333333333','Never associated legacy','empty.example.invalid');
insert into public.offers(id,partner_id,title,description,publication_mode,starts_on,published_at)
 values ('aaaaaaaa-aaaa-4aaa-8aaa-000000000001','22222222-2222-4222-8222-222222222222','Draft','Draft','now',null,null),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000002','22222222-2222-4222-8222-222222222222','Active','Active','now',cms_private.business_date(),transaction_timestamp()),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000003','22222222-2222-4222-8222-222222222222','Schedule','Schedule','scheduled',cms_private.business_date()+10,transaction_timestamp()),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000004','22222222-2222-4222-8222-222222222222','Inactive','Inactive','now',cms_private.business_date(),transaction_timestamp());
update public.offers set enabled=false where id='aaaaaaaa-aaaa-4aaa-8aaa-000000000004';
create temporary table backfill_offers as select id,to_jsonb(o) snapshot from public.offers o;
create temporary table backfill_partners as select id,to_jsonb(p) snapshot from public.partners p;
\ir ../../migrations/20261207000000_partner_availability.sql

do $$ begin
 if (select count(*) from public.partners) <> (select count(*) from backfill_partners)
  or exists(select 1 from public.partners p join backfill_partners b using(id)
    where not p.available or (to_jsonb(p)-'available') is distinct from b.snapshot)
  or (select count(*) from public.offers) <> (select count(*) from backfill_offers)
  or exists(select 1 from public.offers o join backfill_offers b using(id) where to_jsonb(o) is distinct from b.snapshot)
  or exists(select 1 from cms_private.partner_availability_events)
  or exists(select 1 from cms_private.partner_offer_effects) then
  raise exception 'Backfill altered existing domain/history or failed explicit availability';
 end if;
end $$;
select 'Backfill: explicit owner decision; associated and unassociated legacy rows stay operationally available; no Offer/event changes';
