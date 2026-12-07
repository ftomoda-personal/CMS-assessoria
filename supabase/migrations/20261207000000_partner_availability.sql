-- LOCAL SOURCE ONLY. Not in a release allowlist. No API capability is granted.
-- Requires the reviewed foundation + I-01 and common trusted ownership.
-- Backfill is the owner's explicit migration decision, NOT an Offer-derived state.
begin;

lock table public.partners in access exclusive mode;

do $preflight$
begin
  if exists (select 1 from pg_catalog.pg_attribute
      where attrelid = 'public.partners'::regclass and attnum > 0 and not attisdropped
        and attname not in ('id','name','website','logo_path','logo_name','ever_associated')) then
    raise exception 'Unexpected Partner schema: review existing availability before migration';
  end if;
  if exists (select 1 from pg_catalog.pg_class
      where oid in ('public.partners'::regclass, 'public.offers'::regclass,
        'public.accounts'::regclass, 'public.cms_admins'::regclass)
        and (relowner <> current_user::regrole or not relrowsecurity or relforcerowsecurity)) then
    raise exception 'Qualified common table ownership and RLS required';
  end if;
  if not exists (select 1 from pg_catalog.pg_namespace
      where oid = 'cms_private'::regnamespace and nspowner = current_user::regrole) then
    raise exception 'Qualified private schema owner required';
  end if;
  if exists (select 1 from pg_catalog.pg_proc
      where oid in ('cms_private.guard_offer()'::regprocedure,
        'cms_private.remember_association()'::regprocedure,
        'public.save_offer(uuid,uuid,text,text,text,text,boolean,text,boolean,date,date,boolean)'::regprocedure,
        'public.set_offer_enabled(uuid,boolean)'::regprocedure,
        'public.activate_scheduled_offer(uuid)'::regprocedure,
        'public.soft_delete_offer(uuid)'::regprocedure)
      and proowner <> current_user::regrole) then
    raise exception 'Qualified common function owner required';
  end if;
end;
$preflight$;

-- No offers, associations or history are touched. There is no activation event.
-- Fail on unexpected columns above rather than overwriting an explicit old state.
alter table public.partners add column available boolean not null default true;
revoke insert (available), update (available) on public.partners
  from public, anon, authenticated, service_role;

create table cms_private.partner_availability_events (
  id bigint generated always as identity primary key,
  partner_id uuid not null,
  was_available boolean not null,
  available boolean not null,
  actor_user_id uuid not null,
  recorded_at timestamptz not null default transaction_timestamp(),
  transaction_id bigint not null default txid_current(),
  check (was_available <> available)
);
create index partner_availability_event_lookup on cms_private.partner_availability_events(partner_id, transaction_id, id desc);
create table cms_private.partner_offer_effects (
  event_id bigint not null references cms_private.partner_availability_events(id),
  offer_id uuid not null,
  effect text not null check (effect in ('deactivated','schedule_cancelled')),
  before_row jsonb not null,
  primary key (event_id, offer_id)
);
-- Audit UUIDs deliberately have no live-row FK: deleting an eligible Partner
-- must not erase its availability events. Offer deletion remains soft-only.
alter table cms_private.partner_availability_events enable row level security;
alter table cms_private.partner_offer_effects enable row level security;
revoke all on cms_private.partner_availability_events, cms_private.partner_offer_effects
  from public, anon, authenticated, service_role;
revoke all on sequence cms_private.partner_availability_events_id_seq
  from public, anon, authenticated, service_role;
create function cms_private.reject_availability_history_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Availability history is append only' using errcode = '23514';
end;
$$;
create trigger availability_events_immutable before update or delete or truncate
on cms_private.partner_availability_events for each statement
execute function cms_private.reject_availability_history_mutation();
create trigger availability_effects_immutable before update or delete or truncate
on cms_private.partner_offer_effects for each statement
execute function cms_private.reject_availability_history_mutation();

-- Partner-first ordering for all four existing write RPCs. Lock any old/new
-- Partner in UUID order, then the Offer, and reject a changed association.
-- An old unlocked observation never authorizes a write after a concurrent edit.
create function cms_private.lock_offer_partners(p_id uuid, p_new_partner uuid default null) returns void
language plpgsql set search_path = '' as $$
declare old_partner uuid; old_published timestamptz; observed public.offers;
begin
  if p_id is not null then
    select partner_id, published_at into old_partner, old_published from public.offers where id = p_id;
    if not found then raise exception 'Unknown Offer' using errcode = 'P0002'; end if;
  end if;
  perform id from public.partners
    where id = old_partner or (old_published is null and id = p_new_partner)
    order by id for update;
  if p_id is not null then
    select * into observed from public.offers where id = p_id for update;
    if not found then raise exception 'Unknown Offer' using errcode = 'P0002'; end if;
    if observed.partner_id is distinct from old_partner
      or observed.published_at is distinct from old_published then
      raise exception 'Offer changed while acquiring Partner locks' using errcode = '40001';
    end if;
  end if;
end;
$$;

-- Source-prepared operation authority, independent of browser/metadata claims.
-- Does NOT replace/qualify the pending current-account / per-operation rollout.
create function cms_private.require_availability_administrator() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not cms_private.is_cms_admin() or not exists (
    select 1 from public.accounts a join public.cms_admins m using (user_id)
      where a.user_id = auth.uid() and a.role = 'administrator' and a.status = 'active'
  ) then
    raise exception 'Active CMS administrator required' using errcode = '42501';
  end if;
end;
$$;

-- The cascade is a database trigger, covering authorized SQL/definer paths too.
-- The Partner row is already locked. Offer locks use a deterministic ID order.
create function cms_private.apply_partner_availability() returns trigger
language plpgsql security definer set search_path = '' as $$
declare event bigint; item public.offers; actual public.offers; expected jsonb; state text; changed_rows integer;
begin
  if NEW.available is not distinct from OLD.available then return NEW; end if;
  perform cms_private.require_availability_administrator();
  insert into cms_private.partner_availability_events(partner_id, was_available, available, actor_user_id)
    values (NEW.id, OLD.available, NEW.available, auth.uid()) returning id into event;
  if not NEW.available then
    for item in select * from public.offers where partner_id = NEW.id and deleted_at is null order by id for update loop
      state := public.offer_effective_status(item);
      if state in ('active','scheduled') then
        insert into cms_private.partner_offer_effects(event_id, offer_id, effect, before_row)
          values (event, item.id, case state when 'active' then 'deactivated' else 'schedule_cancelled' end, to_jsonb(item));
        if state = 'active' then
          expected := to_jsonb(item) || '{"enabled":false}'::jsonb;
          update public.offers set enabled = false where id = item.id;
        else
          -- Old publication/date/content survives verbatim in the private journal.
          -- Current row is a draft, so crossing the old date cannot publish it.
          expected := to_jsonb(item) || '{"published_at":null,"starts_on":null,"publication_mode":"now","enabled":true}'::jsonb;
          update public.offers set published_at = null, starts_on = null,
            publication_mode = 'now', enabled = true where id = item.id;
        end if;
        get diagnostics changed_rows = row_count;
        select * into actual from public.offers where id = item.id;
        if changed_rows <> 1 or not found or to_jsonb(actual) is distinct from expected then
          raise exception 'Availability effect was not persisted exactly' using errcode = '23514';
        end if;
      end if;
    end loop;
  end if;
  return NEW;
end;
$$;
create trigger partners_apply_availability after update of available on public.partners
for each row execute function cms_private.apply_partner_availability();

-- Replace only the existing guard, preserving its OID/ACL and original rules.
-- Narrow journal-backed exception permits cancellation from the cascade trigger;
-- no caller-set GUC or arbitrary publication-timestamp reset is accepted.
create or replace function cms_private.guard_offer() returns trigger
language plpgsql set search_path = '' as $$
declare cancellation boolean := false; partner_available boolean; eligibility_required boolean;
begin
  if TG_OP = 'DELETE' then raise exception 'Offers cannot be hard deleted'; end if;
  if TG_OP = 'UPDATE' then
    if pg_trigger_depth() = 2
      and current_user = pg_get_userbyid((select proowner from pg_catalog.pg_proc
        where oid = 'cms_private.apply_partner_availability()'::regprocedure)) then
      cancellation := exists (select 1 from cms_private.partner_offer_effects fx
        join cms_private.partner_availability_events ev on ev.id = fx.event_id
        where fx.offer_id = OLD.id and fx.effect = 'schedule_cancelled'
          and fx.before_row = to_jsonb(OLD) and ev.partner_id = OLD.partner_id
          and not ev.available and ev.transaction_id = txid_current());
    end if;
    if cancellation then
      if (to_jsonb(NEW) - array['published_at','starts_on','publication_mode','enabled'])
        is distinct from (to_jsonb(OLD) - array['published_at','starts_on','publication_mode','enabled'])
        or NEW.published_at is not null or NEW.starts_on is not null
        or NEW.publication_mode <> 'now' or not NEW.enabled
        or public.offer_effective_status(OLD) is distinct from 'scheduled' then
        raise exception 'Invalid schedule cancellation' using errcode = '23514';
      end if;
      return NEW;
    end if;
    if OLD.deleted_at is not null then raise exception 'Deleted Offers are immutable'; end if;
    if OLD.published_at is not null then
      if NEW.published_at is distinct from OLD.published_at then raise exception 'Publication timestamp is immutable'; end if;
      if NEW.partner_id is distinct from OLD.partner_id then raise exception 'Published Partner is immutable'; end if;
    end if;
    if NEW.deleted_at is not null then
      if public.offer_effective_status(OLD) = 'active' then raise exception 'Disable Active Offer before deleting'; end if;
      if (to_jsonb(NEW) - 'deleted_at') is distinct from (to_jsonb(OLD) - 'deleted_at') then
        raise exception 'Deletion cannot change other fields';
      end if;
      NEW.deleted_at := transaction_timestamp();
    end if;
  elsif NEW.deleted_at is not null then
    raise exception 'Cannot insert deleted Offer';
  end if;
  eligibility_required := TG_OP = 'INSERT';
  if TG_OP = 'UPDATE' then
    eligibility_required := NEW.partner_id is distinct from OLD.partner_id
      or (OLD.published_at is null and NEW.published_at is not null)
      or (not OLD.enabled and NEW.enabled)
      or (NEW.published_at is not null and (
        NEW.starts_on is distinct from OLD.starts_on
        or NEW.expires_on is distinct from OLD.expires_on
        or NEW.publication_mode is distinct from OLD.publication_mode));
  end if;
  if NEW.partner_id is not null then
    -- Backstop for alternate authorized writes. RPCs already own this lock.
    select available into partner_available from public.partners where id = NEW.partner_id for update;
    if not found then raise exception 'Unknown Partner' using errcode = '23503'; end if;
    if eligibility_required and partner_available is distinct from true then
      raise exception 'Available Partner required' using errcode = '23514';
    end if;
  end if;
  if NEW.published_at is not null and (TG_OP = 'INSERT' or OLD.published_at is null) then
    NEW.published_at := transaction_timestamp();
    if NEW.publication_mode = 'now' then NEW.starts_on := cms_private.business_date();
    elsif NEW.starts_on is null or NEW.starts_on < cms_private.business_date() then
      raise exception 'New Schedule requires today or a future date';
    end if;
  end if;
  return NEW;
end;
$$;

-- Receipt counts are actual journaled writes in this transaction, not UI counts.
-- Repeating the same target state is a no-op with zero effects and no new event.
create function public.set_partner_availability(p_id uuid, p_available boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare previous boolean; event bigint; changed boolean; deactivated integer := 0;
  cancelled integer := 0; total integer;
begin
  perform cms_private.require_availability_administrator();
  if p_available is null then raise exception 'Availability is required' using errcode = '23514'; end if;
  select available into previous from public.partners where id = p_id for update;
  if not found then raise exception 'Unknown Partner' using errcode = 'P0002'; end if;
  changed := previous is distinct from p_available;
  if changed then
    update public.partners set available = p_available where id = p_id;
    select id into strict event from cms_private.partner_availability_events
      where partner_id = p_id and transaction_id = txid_current() order by id desc limit 1;
    select count(*) filter (where effect = 'deactivated'), count(*) filter (where effect = 'schedule_cancelled')
      into deactivated, cancelled from cms_private.partner_offer_effects where event_id = event;
  end if;
  select count(*) into total from public.offers where partner_id = p_id and deleted_at is null;
  return jsonb_build_object('partner_id', p_id, 'available', p_available, 'changed', changed,
    'event_id', event::text, 'deactivated', deactivated, 'schedules_cancelled', cancelled,
    'unaffected', total - deactivated - cancelled);
end;
$$;

-- New operation remains closed to every API role pending separate qualification.
revoke all on function public.set_partner_availability(uuid, boolean)
  from public, anon, authenticated, service_role;
revoke all on function cms_private.reject_availability_history_mutation(),
  cms_private.lock_offer_partners(uuid, uuid), cms_private.require_availability_administrator(),
  cms_private.apply_partner_availability()
  from public, anon, authenticated, service_role;

-- Preserve the existing signature and EXECUTE ACL, with Partner-first locks.
create or replace function public.save_offer(
  p_id uuid default null, p_partner_id uuid default null,
  p_title text default '', p_subtitle text default null, p_description text default '',
  p_publication_mode text default 'now', p_has_coupon boolean default false,
  p_coupon text default null, p_has_expiration boolean default false,
  p_starts_on date default null, p_expires_on date default null, p_publish boolean default false
) returns public.offers
language plpgsql security definer set search_path = '' as $$
declare v_offer public.offers;
begin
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
      has_coupon, coupon, has_expiration, starts_on, expires_on, published_at)
    values (p_partner_id, p_title, p_subtitle, p_description, p_publication_mode,
      p_has_coupon, p_coupon, p_has_expiration, p_starts_on, p_expires_on,
      case when p_publish then transaction_timestamp() end)
    returning * into v_offer;
  else
    select * into v_offer from public.offers where id = p_id for update;
    if not found then raise exception 'Unknown Offer'; end if;
    update public.offers set partner_id = case when v_offer.published_at is not null
      then v_offer.partner_id else p_partner_id end, title = p_title, subtitle = p_subtitle,
      description = p_description, publication_mode = p_publication_mode,
      has_coupon = p_has_coupon, coupon = p_coupon, has_expiration = p_has_expiration,
      starts_on = p_starts_on, expires_on = p_expires_on,
      published_at = coalesce(v_offer.published_at, case when p_publish then transaction_timestamp() end)
    where id = p_id returning * into v_offer;
  end if;
  return v_offer;
end;
$$;

-- Preserve the existing signature and EXECUTE ACL, with Partner-first locks.
create or replace function public.set_offer_enabled(p_id uuid, p_enabled boolean) returns public.offers
language plpgsql security definer set search_path = '' as $$
declare v_offer public.offers;
begin
  if not cms_private.is_cms_admin() then raise exception 'CMS administrator required' using errcode = '42501'; end if;
  perform cms_private.lock_offer_partners(p_id);
  select * into v_offer from public.offers where id = p_id for update;
  if not found or v_offer.published_at is null then raise exception 'Published Offer required'; end if;
  if p_enabled and not exists (select 1 from public.partners where id = v_offer.partner_id and available) then
    raise exception 'Available Partner required' using errcode = '23514';
  end if;
  update public.offers set enabled = p_enabled where id = p_id returning * into v_offer;
  return v_offer;
end;
$$;

-- Preserve the existing signature and EXECUTE ACL, with Partner-first locks.
create or replace function public.activate_scheduled_offer(p_id uuid) returns public.offers
language plpgsql security definer set search_path = '' as $$
declare v_offer public.offers;
begin
  if not cms_private.is_cms_admin() then raise exception 'CMS administrator required' using errcode = '42501'; end if;
  perform cms_private.lock_offer_partners(p_id);
  select * into v_offer from public.offers where id = p_id for update;
  if not found or public.offer_effective_status(v_offer) is distinct from 'scheduled' then
    raise exception 'Scheduled Offer required';
  end if;
  if v_offer.expires_on is not null and v_offer.expires_on < cms_private.business_date() then
    raise exception 'Scheduled Offer expiration cannot precede activation date';
  end if;
  update public.offers set starts_on = cms_private.business_date() where id = p_id returning * into v_offer;
  return v_offer;
end;
$$;

-- Preserve the existing signature and EXECUTE ACL, with Partner-first locks.
create or replace function public.soft_delete_offer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not cms_private.is_cms_admin() then raise exception 'CMS administrator required' using errcode = '42501'; end if;
  perform cms_private.lock_offer_partners(p_id);
  perform 1 from public.offers where id = p_id for update;
  if not found then raise exception 'Unknown Offer'; end if;
  update public.offers set deleted_at = transaction_timestamp() where id = p_id;
end;
$$;

commit;
