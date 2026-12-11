-- I04 PREPARED / NOT_EXECUTED. Fresh DB through I03, THEN I04 migration.
-- Owner-only catalog inspection. No new role, grant, endpoint or Auth operation.
\set ON_ERROR_STOP on
begin;
do $$declare r record;f record;t record;owner_id oid;begin
 select nspowner into strict owner_id from pg_namespace where nspname='cms_private';
 for r in with recursive reachable(oid) as (
  select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\'
  union select m.roleid from pg_auth_members m join reachable x on x.oid=m.member
 ) select p.oid,p.rolname from pg_roles p join reachable x on x.oid=p.oid loop
  if has_table_privilege(r.oid,'storage.objects','TRUNCATE') or has_table_privilege(r.oid,'storage.buckets','TRUNCATE') then
   raise exception 'Storage TRUNCATE incompatible with containment' using errcode='42501';end if;
  if has_schema_privilege(r.oid,'cms_private','USAGE,CREATE') then raise exception 'Private schema exposed to %',r.rolname;end if;
  for t in select c.oid from pg_class c join pg_namespace n on n.oid=c.relnamespace where (n.nspname='cms_private' and c.relkind in ('r','p','v','m')) or (n.nspname='public' and c.relname in ('accounts','cms_admins','partners','offers')) loop
   if has_table_privilege(r.oid,t.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege(r.oid,t.oid,'SELECT,INSERT,UPDATE,REFERENCES') then raise exception 'Direct table/column bypass for %',r.rolname;end if;
  end loop;
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='cms_private' or (n.nspname='public' and p.proname in ('create_account','update_account','save_offer','set_offer_enabled','activate_scheduled_offer','soft_delete_offer','set_partner_availability','offer_effective_status','admit_partner_logo_verification','release_partner_logo_verification')) loop
   if has_function_privilege(r.oid,f.oid,'EXECUTE') then raise exception 'Direct routine bypass for %',r.rolname;end if;
  end loop;
 end loop;
 if (select count(*) from pg_policy where polname='cms_channel_closed' and polrelid in ('public.accounts'::regclass,'public.cms_admins'::regclass,'public.partners'::regclass,'public.offers'::regclass) and not polpermissive and pg_get_expr(polqual,polrelid)='false' and pg_get_expr(polwithcheck,polrelid)='false') is distinct from 4 then raise exception 'Restrictive containment missing';end if;
 if (select count(*) from pg_trigger where tgrelid='storage.objects'::regclass and tgname='cms_channel_storage_closed' and tgenabled='O' and not tgisinternal) is distinct from 1 then raise exception 'Storage bypass trigger missing';end if;
 if (select count(*) from pg_trigger where tgrelid='storage.buckets'::regclass and tgname='cms_channel_bucket_closed' and tgenabled='O' and not tgisinternal) is distinct from 1 then raise exception 'Storage bucket containment missing';end if;
 -- Exact denial source, including old->new bucket moves. No privileged fake Auth.
 if pg_get_functiondef('cms_private.deny_unqualified_cms_storage_write()'::regprocedure) not like '%old.bucket_id=%'
  or pg_get_functiondef('cms_private.deny_unqualified_cms_storage_write()'::regprocedure) not like '%new.bucket_id=%' then raise exception 'Storage transition scope missing';end if;
end;$$;
rollback;
-- Positive session/cycle/epoch transitions and negative historical sessions are
-- retained in I03 qualification and six specs; run them on THEIR pre-I04 scope.
-- Before ANY future principal is enabled, qualify its concrete statements/ACLs,
-- all role paths, functions added outside this source catalog, JWT and Storage.
