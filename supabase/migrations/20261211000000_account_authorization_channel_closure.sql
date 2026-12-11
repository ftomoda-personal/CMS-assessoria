-- I-04 CONTAINED / NOT_APPLIED. No runtime grants, Auth calls or bindings.
-- Deliberately contains legacy channels until session-aware integration qualifies.
begin;
lock table public.cms_admins,public.accounts in share row exclusive mode nowait;
do $gate$
declare owner_id oid;r record;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 if owner_id<>current_user::regrole then raise exception 'Qualified CMS owner required' using errcode='42501';end if;
 perform cms_private.assert_cycle_subject_mapping();
 if to_regprocedure('cms_private.coordinate_cycle_access(jsonb)') is null or to_regclass('storage.objects') is null
  or not has_table_privilege(current_user,'storage.objects','TRIGGER') or not has_table_privilege(current_user,'storage.buckets','TRIGGER') then raise exception 'Qualified I03/Storage catalog required' using errcode='55000';end if;
 for r in with recursive reachable(oid) as (
  select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\'
  union select m.roleid from pg_auth_members m join reachable x on x.oid=m.member
 ) select p.* from pg_roles p join reachable x on x.oid=p.oid loop
  if r.oid=owner_id or r.oid in (select relowner from pg_class where oid in ('storage.objects'::regclass,'storage.buckets'::regclass))
   or r.rolsuper or r.rolcreaterole or has_schema_privilege(r.oid,'cms_private','CREATE') then raise exception 'Untrusted owner reachability' using errcode='42501';end if;
  -- Effective privileges include PUBLIC and inherited grants; reachable also
  -- covers SET ROLE paths. Row triggers/RLS cannot contain TRUNCATE. Refuse
  -- incompatible catalogs instead of revoking unrelated Storage privileges.
  if has_table_privilege(r.oid,'storage.objects','TRUNCATE') or has_table_privilege(r.oid,'storage.buckets','TRUNCATE') then
   raise exception 'Storage TRUNCATE incompatible with containment' using errcode='42501';end if;
 end loop;
end;$gate$;

-- RLS cannot contain Storage BYPASSRLS. A bucket-scoped trigger prevents writes
-- even through such a backend. No object/bucket/reference is deleted or changed.
create function cms_private.deny_unqualified_cms_storage_write() returns trigger
language plpgsql set search_path='' as $$
begin
 if TG_OP='INSERT' then
  if new.bucket_id='partner-logos' then raise exception 'CMS Storage mutation awaits qualified channel' using errcode='42501';end if;
 elsif TG_OP='DELETE' then
  if old.bucket_id='partner-logos' then raise exception 'CMS Storage mutation awaits qualified channel' using errcode='42501';end if;
 else
  if old.bucket_id='partner-logos' or new.bucket_id='partner-logos' then raise exception 'CMS Storage mutation awaits qualified channel' using errcode='42501';end if;
 end if;
 if TG_OP='DELETE' then return old;end if;return new;
end;$$;
create trigger cms_channel_storage_closed before insert or update or delete on storage.objects
 for each row execute function cms_private.deny_unqualified_cms_storage_write();

-- Preserve the bucket's delivery/configuration too; service-role bucket APIs
-- must not remove/recreate/retarget the protected resource as a bypass.
create function cms_private.deny_unqualified_cms_bucket_write() returns trigger
language plpgsql set search_path='' as $$
begin
 if TG_OP='INSERT' then
  if new.id='partner-logos' then raise exception 'CMS bucket mutation awaits qualified channel' using errcode='42501';end if;
 elsif TG_OP='DELETE' then
  if old.id='partner-logos' then raise exception 'CMS bucket mutation awaits qualified channel' using errcode='42501';end if;
 else
  if old.id='partner-logos' or new.id='partner-logos' then raise exception 'CMS bucket mutation awaits qualified channel' using errcode='42501';end if;
 end if;
 if TG_OP='DELETE' then return old;end if;return new;
end;$$;
create trigger cms_channel_bucket_closed before insert or update or delete on storage.buckets
 for each row execute function cms_private.deny_unqualified_cms_bucket_write();

-- All private functions remain callable by their trusted owner for synthetic
-- qualification/internal composition only. No runtime role gets direct table,
-- sequence, schema or routine access. Do not change owners/RLS/FORCE RLS.
do $containment$
declare owner_id oid;obj record;grantee record;col record;kind text;
begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 for obj in select c.oid,c.relowner,c.relkind,n.nspname,c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where (n.nspname='cms_private' and c.relkind in ('r','p','v','m','S'))
   or (n.nspname='public' and c.relname in ('accounts','cms_admins','partners','offers')) loop
  if obj.relowner<>owner_id then raise exception 'Unexpected CMS relation owner' using errcode='55000';end if;
  kind:=case when obj.relkind='S' then 'sequence' else 'table' end;
  execute format('revoke all on %s %I.%I from public',kind,obj.nspname,obj.relname);
  for grantee in select oid,rolname from pg_roles where oid<>owner_id loop
   execute format('revoke all on %s %I.%I from %I',kind,obj.nspname,obj.relname,grantee.rolname);
   if obj.relkind<>'S' then
    for col in select attname from pg_attribute where attrelid=obj.oid and attnum>0 and not attisdropped loop
     execute format('revoke all (%I) on table %I.%I from %I',col.attname,obj.nspname,obj.relname,grantee.rolname);
    end loop;
   end if;
  end loop;
  if obj.relkind<>'S' then
   for col in select attname from pg_attribute where attrelid=obj.oid and attnum>0 and not attisdropped loop
    execute format('revoke all (%I) on table %I.%I from public',col.attname,obj.nspname,obj.relname);
   end loop;
  end if;
 end loop;
 for obj in select p.oid,p.proowner,p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='cms_private' or (n.nspname='public' and p.proname in
   ('create_account','update_account','save_offer','set_offer_enabled','activate_scheduled_offer','soft_delete_offer','set_partner_availability','offer_effective_status','admit_partner_logo_verification','release_partner_logo_verification')) loop
  if obj.proowner<>owner_id then raise exception 'Unexpected CMS routine owner' using errcode='55000';end if;
  execute format('revoke all on function %s from public',obj.signature);
  for grantee in select rolname from pg_roles where oid<>owner_id loop execute format('revoke all on function %s from %I',obj.signature,grantee.rolname);end loop;
 end loop;
 execute 'revoke all on schema cms_private from public';
 for grantee in select rolname from pg_roles where oid<>owner_id loop execute format('revoke all on schema cms_private from %I',grantee.rolname);end loop;
end;$containment$;

-- Defense against inherited/permissive policies or a later accidental table
-- grant. Owner-only internal finalizers preserve their original triggers/CAS.
do $policies$
declare n text;
begin
 foreach n in array array['accounts','cms_admins','partners','offers'] loop
  if not exists(select 1 from pg_class where oid=('public.'||n)::regclass and relrowsecurity)
   or row_security_active(('public.'||n)::regclass) then raise exception 'Qualified complete owner/RLS visibility required' using errcode='55000';end if;
  execute format('create policy cms_channel_closed on public.%I as restrictive for all to public using (false) with check (false)',n);
 end loop;
end;$policies$;
-- Dynamic catalog qualification must inspect all effective ACLs, role paths,
-- default privileges, schema exposure and new routines before ANY later binding.
-- No admission backfill, existing data DML or product-rule change occurs here.
commit;
