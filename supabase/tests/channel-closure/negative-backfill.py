"""PREPARED / NOT_EXECUTED. I01-Q01 exact historical migration, local disposable DB.
Each case needs its OWN fresh database with the lifecycle chain and synthetic
admin 1111 already seeded (e.g. photo-fixtures.sql). Legacy case also requires
existing qualified legacy reservation schema, not a lookalike table. No service,
DB, role or grant is created by this harness. Do not import as a diagnostic tool.
"""
import hashlib
import os
from pathlib import Path
import subprocess
import sys


def main():
    case = sys.argv[1] if len(sys.argv) == 2 else ''
    host = os.environ.get('PGHOST', '')
    database = os.environ.get('PGDATABASE', '')
    if (case not in ('orphan', 'duplicate', 'legacy')
            or not (host in ('localhost', '127.0.0.1', '::1') or host.startswith('/'))
            or not database.startswith('cms_i04_') or '/' in database
            or any(os.environ.get(k) for k in ('PGSERVICE', 'PGSERVICEFILE', 'PGHOSTADDR'))
            or os.environ.get('CMS_I04_DISPOSABLE_ACK') != 'synthetic-exclusive-discard-afterward'):
        raise SystemExit('Exclusive local synthetic DB acknowledgement required')
    command = ['psql', '-X', '--host', host, '--dbname', database,
               '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-At']

    def sql(statement):
        r = subprocess.run(command + ['-c', statement], capture_output=True, text=True)
        if r.returncode:
            raise RuntimeError('Fixture/precondition/verification SQL failed; NOT expected migration failure')
        return r.stdout.strip()

    sql("DO $$BEGIN IF to_regclass('cms_private.registration_email_ownership') IS NOT NULL "
        "OR NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='cms_private.user_registration_intents'::regclass "
        "AND conname='user_registration_intents_email_key_key') THEN RAISE EXCEPTION 'Fresh pre-I01 database required';END IF;END;$$;")
    if case == 'orphan':
        sql("INSERT INTO auth.users(id,email) VALUES('99999999-9999-4999-8999-999999999999','orphan@example.invalid');"
            "INSERT INTO public.accounts(user_id,role,status,display_name) VALUES('99999999-9999-4999-8999-999999999999','student','active','Orphan');")
        expected = ('23514', 'Ambiguous/orphan cycle; no guessed backfill')
    elif case == 'duplicate':
        sql("INSERT INTO cms_private.user_registration_intents(registration_id,actor_user_id,email,display_name,intended_role) "
            "SELECT '99999999-9999-4999-8999-999999999999','11111111-1111-4111-8111-111111111111',email,'Duplicate','student' "
            "FROM auth.users WHERE id='11111111-1111-4111-8111-111111111111';"
            "DO $$BEGIN IF NOT EXISTS(SELECT 1 FROM cms_private.user_registration_intents WHERE registration_id='99999999-9999-4999-8999-999999999999') THEN RAISE EXCEPTION 'Fixture missing';END IF;END;$$;")
        expected = ('23505', 'registration_email_one_live_owner')
    else:
        sql("DO $$BEGIN IF to_regprocedure('cms_private.reserve_student_provisioning(jsonb)') IS NULL "
            "THEN RAISE EXCEPTION 'Real legacy contract missing';END IF;END;$$;"
            "SELECT cms_private.reserve_student_provisioning(jsonb_build_object('operationId','99999999-9999-4999-8999-999999999999',"
            "'idempotencyKey','i04_legacy_00000001','actorUserId','11111111-1111-4111-8111-111111111111',"
            "'email','legacy@example.invalid','displayName','Legacy','targetRole','student'));"
            "DO $$BEGIN IF NOT EXISTS(SELECT 1 FROM cms_private.student_provisioning_operations) THEN RAISE EXCEPTION 'Legacy history missing';END IF;END;$$;")
        expected = ('P0001', 'Legacy history requires explicit reconciliation before cycle backfill')

    # Metadata plus complete synthetic historical rows; do not print payloads.
    snapshot_sql = """DO $$BEGIN IF to_regclass('cms_private.registration_cycles') IS NOT NULL THEN RAISE EXCEPTION 'Not pre-I01';END IF;END;$$;
    SELECT jsonb_build_object('relations',(SELECT jsonb_agg(row(oid::regclass::text,relkind,relrowsecurity,relforcerowsecurity)::text ORDER BY oid) FROM pg_class WHERE relnamespace IN ('cms_private'::regnamespace,'public'::regnamespace)),
    'routines',(SELECT jsonb_agg(row(oid::regprocedure::text,md5(pg_get_functiondef(oid)))::text ORDER BY oid) FROM pg_proc WHERE pronamespace='cms_private'::regnamespace AND prokind='f'),
    'constraints',(SELECT jsonb_agg(row(conname,pg_get_constraintdef(oid))::text ORDER BY oid) FROM pg_constraint WHERE connamespace='cms_private'::regnamespace),
    'profiles',(SELECT jsonb_agg(to_jsonb(t) ORDER BY profile_id) FROM cms_private.user_profiles t),
    'accounts',(SELECT jsonb_agg(to_jsonb(t) ORDER BY user_id) FROM public.accounts t),
    'photo',(SELECT jsonb_agg(to_jsonb(t) ORDER BY operation_id) FROM cms_private.profile_photo_attempts t),
    'receipts',(SELECT jsonb_agg(to_jsonb(t) ORDER BY evidence_id) FROM cms_private.account_activation_receipts t),
    'links',(SELECT jsonb_agg(to_jsonb(t) ORDER BY registration_id) FROM cms_private.account_registration_links t),
    'memberships',(SELECT jsonb_agg(to_jsonb(t) ORDER BY user_id) FROM public.cms_admins t),
    'intents',(SELECT jsonb_agg(to_jsonb(t) ORDER BY registration_id) FROM cms_private.user_registration_intents t));"""
    if case == 'legacy':
        snapshot_sql += 'SELECT jsonb_agg(to_jsonb(t) ORDER BY operation_id) FROM cms_private.student_provisioning_operations t;'
    before = hashlib.sha256(sql(snapshot_sql).encode()).hexdigest()
    migration = Path(__file__).resolve().parents[2] / 'migrations/20261210000000_registration_cycle_email_ownership.sql'
    result = subprocess.run(command + ['--file', str(migration)], capture_output=True, text=True)
    if result.returncode == 0 or not all(x in result.stderr for x in expected):
        raise SystemExit('Wrong failure origin/SQLSTATE, or migration unexpectedly succeeded')
    after = hashlib.sha256(sql(snapshot_sql).encode()).hexdigest()
    if before != after:
        raise SystemExit('Migration did not roll back catalog/history completely')
    print('PASS prepared case:', case, 'expected refusal and full snapshot preserved')


if __name__ == '__main__':
    main()
