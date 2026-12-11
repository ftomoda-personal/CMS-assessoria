-- PREPARED / NOT_EXECUTED. Independent disposable DB through I-02.
-- No Auth network operation. Migrations/fixtures commit: destroy whole DB afterwards.
\set ON_ERROR_STOP on
\ir fixtures.sql
-- Include NONEMPTY native links/memberships and reconciled pending cycles.
create table i03_test.before_backfill(source text not null,value jsonb not null);
do $$declare n text;begin
 foreach n in array array['public.accounts','public.cms_admins','cms_private.user_profiles','cms_private.cycle_accounts','cms_private.cycle_auth_links','cms_private.cycle_memberships','cms_private.registration_email_ownership','cms_private.user_lifecycle_terminals','cms_private.admin_invitation_attempts','cms_private.cycle_invitation_provenance','cms_private.cycle_invitation_challenges','cms_private.cycle_evidence_bindings','cms_private.cycle_invitation_verifications','cms_private.cycle_invitation_consumptions','cms_private.cycle_activation_receipts'] loop
 execute format('insert into i03_test.before_backfill select %L,to_jsonb(t) from %s t',n,n);
 end loop;
end;$$;
\ir ../../migrations/20261210020000_cycle_activation_admission.sql
create table i03_test.after_backfill(like i03_test.before_backfill);
do $$declare n text;begin
 for n in select distinct source from i03_test.before_backfill union select unnest(array['public.accounts','public.cms_admins','cms_private.user_profiles','cms_private.cycle_accounts','cms_private.cycle_auth_links','cms_private.cycle_memberships','cms_private.registration_email_ownership','cms_private.user_lifecycle_terminals','cms_private.admin_invitation_attempts','cms_private.cycle_invitation_provenance','cms_private.cycle_invitation_challenges','cms_private.cycle_evidence_bindings','cms_private.cycle_invitation_verifications','cms_private.cycle_invitation_consumptions','cms_private.cycle_activation_receipts']) loop
 execute format('insert into i03_test.after_backfill select %L,%s from %s t',n,case when n='cms_private.cycle_memberships' then 'to_jsonb(t)-''is_active''' else 'to_jsonb(t)' end,n);
 end loop;
 if exists((table i03_test.before_backfill except all table i03_test.after_backfill) union all (table i03_test.after_backfill except all table i03_test.before_backfill)) then raise exception 'I03 changed preexisting history';end if;
 if exists(select 1 from cms_private.cycle_memberships where not is_active)
  or exists(select 1 from cms_private.cycle_session_admissions) or exists(select 1 from cms_private.cycle_auth_evidence)
  or exists(select 1 from cms_private.cycle_auth_captures) or exists(select 1 from cms_private.cycle_completion_authorizations)
  or exists(select 1 from cms_private.cycle_access_receipts) then raise exception 'I03 fabricated authentication or changed legacy membership';end if;
 if (select count(*) from cms_private.cycle_access_state)<>(select count(*) from cms_private.cycle_accounts)
  or exists(select 1 from cms_private.cycle_access_state where generation<>1 or epoch<>1)
  or exists(select 1 from cms_private.cycle_access_state s join cms_private.cycle_accounts a using(cycle_id) where s.phase is distinct from case when exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=s.cycle_id) or a.status='disabled' then 'closed' when a.status='active' then 'eligible' else 'initial' end) then raise exception 'Conservative bootstrap mismatch';end if;
 perform cms_private.assert_cycle_subject_mapping();
end;$$;
select 'I03 backfill complete; I01-Q01 remains separate and pending' as sentinel;
