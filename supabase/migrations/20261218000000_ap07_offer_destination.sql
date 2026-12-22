-- AP-07 SOURCE PREPARATION ONLY. NOT_EXECUTED; no positive grants.
-- Nullable column leaves historical offers without a specific destination.
begin;
alter table public.offers add column destination_url text null;
-- Preserve the former owner-only routine and its ACL; no overloaded API ambiguity.
alter function public.save_offer(uuid,uuid,text,text,text,text,boolean,text,boolean,date,date,boolean) rename to save_offer_before_ap07;
create or replace function public.save_offer(
  p_id uuid default null, p_partner_id uuid default null,
  p_title text default '', p_subtitle text default null, p_description text default '',
  p_publication_mode text default 'now', p_has_coupon boolean default false,
  p_coupon text default null, p_has_expiration boolean default false,
  p_starts_on date default null, p_expires_on date default null, p_publish boolean default false,
  p_destination_url text default null
) returns public.offers
language plpgsql security definer set search_path = '' as $$
declare v_offer public.offers;
begin
  if p_destination_url is not null and (p_destination_url !~ '^https?://[^/@[:space:]\\]+([/:?#]|$)' or p_destination_url ~ '[[:space:]\\]' or p_destination_url ~ '^https?://[^/]*@') then raise exception 'Invalid offer destination' using errcode='23514'; end if;
  if not cms_private.is_cms_admin() then raise exception 'CMS administrator required' using errcode = '42501'; end if;
  perform cms_private.lock_offer_partners(p_id, p_partner_id);
  if p_publish and not exists (select 1 from public.partners
    where id = coalesce((select partner_id from public.offers where id = p_id and published_at is not null), p_partner_id)
      and available) then
    raise exception 'Available Partner required' using errcode = '23514';
  end if;
  if p_publish is null then raise exception 'Publication command is required'; end if;
  if p_id is null then
    insert into public.offers (partner_id, title, subtitle, description, publication_mode,
      has_coupon, coupon, has_expiration, starts_on, expires_on, published_at, destination_url)
    values (p_partner_id, p_title, p_subtitle, p_description, p_publication_mode,
      p_has_coupon, p_coupon, p_has_expiration, p_starts_on, p_expires_on,
      case when p_publish then transaction_timestamp() end, p_destination_url)
    returning * into v_offer;
  else
    select * into v_offer from public.offers where id = p_id for update;
    if not found then raise exception 'Unknown Offer'; end if;
    update public.offers set partner_id = case when v_offer.published_at is not null
      then v_offer.partner_id else p_partner_id end, title = p_title, subtitle = p_subtitle,
      description = p_description, publication_mode = p_publication_mode, destination_url = p_destination_url,
      has_coupon = p_has_coupon, coupon = p_coupon, has_expiration = p_has_expiration,
      starts_on = p_starts_on, expires_on = p_expires_on,
      published_at = coalesce(v_offer.published_at, case when p_publish then transaction_timestamp() end)
    where id = p_id returning * into v_offer;
  end if;
  return v_offer;
end;
$$;
-- Newly created routines have PUBLIC EXECUTE by default; close all roles atomically.
do $containment$
declare r record; target regprocedure := 'public.save_offer(uuid,uuid,text,text,text,text,boolean,text,boolean,date,date,boolean,text)'::regprocedure;
begin
 execute format('revoke all on function %s from public',target);
 for r in select rolname from pg_roles where oid<>(select proowner from pg_proc where oid=target) loop
  execute format('revoke all on function %s from %I',target,r.rolname);
 end loop;
end;$containment$;
commit;
