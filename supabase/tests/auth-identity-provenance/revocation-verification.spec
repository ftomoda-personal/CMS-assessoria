# PREPARED / NOT_EXECUTED. Independent exclusive disposable DB through I-02.
# All fixtures/observations synthetic. Discard whole DB; no external calls.
setup
{

 insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','spec-admin@example.invalid'),('22222222-2222-4222-8222-222222222222','spec-who@example.invalid'),('99999999-9999-4999-8999-999999999999','spec-second@example.invalid');
 insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin'),('22222222-2222-4222-8222-222222222222','student','disabled','Historical'),('99999999-9999-4999-8999-999999999999','administrator','active','Second');
 insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111'),('99999999-9999-4999-8999-999999999999');
 insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state) select user_id,display_name,false,'none' from public.accounts where user_id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','99999999-9999-4999-8999-999999999999');
 create schema i02_test;
 revoke all on schema i02_test from public,anon,authenticated,service_role;
 create table i02_test.state(old_pid uuid,pid uuid);
 do $$ declare pid uuid;v integer;begin
 select profile_id,version into strict pid,v from cms_private.user_profiles where account_user_id='22222222-2222-4222-8222-222222222222';
 perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action','delete','actorUserId','11111111-1111-4111-8111-111111111111','targetId','account:22222222-2222-4222-8222-222222222222','profileId',pid,'expectedVersion',v,'confirmed',true,'operationId',gen_random_uuid()));
 insert into i02_test.state(old_pid) values(pid);
 end;$$;
 create function i02_test.register(rid uuid) returns uuid language plpgsql as $$
 declare n bigint;begin n:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 return cms_private.reserve_reconciled_cycle_registration('11111111-1111-4111-8111-111111111111',rid,'spec-who@example.invalid','New','Cycle','student',jsonb_build_object('mode','synthetic-only','case','terminal-owned','subjectId','22222222-2222-4222-8222-222222222222','originCycleId',(select old_pid from i02_test.state),'reference',gen_random_uuid(),'observedAtMs',n,'validUntilMs',n+3600000));
 end;$$;
 create function i02_test.command(action text,aid uuid,v integer,kind text,hash text default null,prior uuid default null) returns jsonb language plpgsql as $$
 declare n bigint;w jsonb;pid uuid;begin
 n:=floor(extract(epoch from clock_timestamp())*1000)::bigint;select s.pid into strict pid from i02_test.state s;
 w:=jsonb_build_object('action',action,'actorUserId','11111111-1111-4111-8111-111111111111','cycleId',pid,'operationId',gen_random_uuid(),'mode','synthetic-only','expectedVersion',1,'attemptId',aid,'version',v);
 if action<>'revoke' then w:=w||jsonb_build_object('observation',jsonb_build_object('case',kind,'subjectId','22222222-2222-4222-8222-222222222222','reference',gen_random_uuid(),'observedAtMs',n,'validUntilMs',n+3600000,'effect',case when kind='indeterminate' then 'indeterminate' else 'confirmed' end));end if;
 if action='reserve' then w:=w||jsonb_build_object('previousAttemptId',prior,'digest',hash,'issuedAtMs',n,'expiresAtMs',n+3600000);elsif action='verify' then w:=w||jsonb_build_object('digest',hash);end if;
 return cms_private.coordinate_cycle_identity_invitation(w);end;$$;
update i02_test.state set pid=i02_test.register('55555555-5555-4555-8555-555555555555');
select i02_test.command('reserve','33333333-3333-4333-8333-333333333333',1,'terminal-owned',repeat('a',64));
select i02_test.command('record','33333333-3333-4333-8333-333333333333',1,'terminal-owned');
select i02_test.command('bind','33333333-3333-4333-8333-333333333333',1,'terminal-owned');

 SET CONSTRAINTS ALL IMMEDIATE;
}
session "revoke"
step "r_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "r_revoke" { SELECT i02_test.command('revoke','33333333-3333-4333-8333-333333333333',1,'terminal-owned'); }
step "r_commit" { COMMIT; }
step "r_begin2" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "r_revoke2" { SELECT i02_test.command('revoke','44444444-4444-4444-8444-444444444444',2,'owned-current'); }
step "r_commit2" { COMMIT; }
session "verify"
step "v_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "v_locked" { DO $$ BEGIN PERFORM i02_test.command('verify','33333333-3333-4333-8333-333333333333',1,'verification',repeat('a',64));RAISE EXCEPTION 'Expected refusal missing';EXCEPTION WHEN lock_not_available THEN NULL;END $$; }
step "v_revoked" { DO $$ BEGIN PERFORM i02_test.command('verify','33333333-3333-4333-8333-333333333333',1,'verification',repeat('a',64));RAISE EXCEPTION 'Expected refusal missing';EXCEPTION WHEN sqlstate '22024' THEN NULL;END $$; }
step "v_commit" { COMMIT; }
step "v_prepare_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "v_reserve2" { SELECT i02_test.command('reserve','44444444-4444-4444-8444-444444444444',2,'owned-current',repeat('b',64),'33333333-3333-4333-8333-333333333333'); }
step "v_uncertain2" { SELECT i02_test.command('record','44444444-4444-4444-8444-444444444444',2,'indeterminate'); }
step "v_prepare_commit" { COMMIT; }
step "v_audit_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "v_audit_locked" { DO $$ BEGIN PERFORM i02_test.command('resolve','44444444-4444-4444-8444-444444444444',2,'owned-current');RAISE EXCEPTION 'Expected refusal missing';EXCEPTION WHEN lock_not_available THEN NULL;END $$; }
step "v_audit" { DO $$ DECLARE r jsonb;BEGIN r:=i02_test.command('resolve','44444444-4444-4444-8444-444444444444',2,'owned-current');IF r#>>'{snapshot,currentAttempt,state}' IS DISTINCT FROM 'confirmed' OR r#>>'{snapshot,currentAttempt,challengeState}' IS DISTINCT FROM 'revoked' THEN RAISE EXCEPTION 'Reconciliation missing/restored challenge';END IF;END $$; }
step "v_audit_check" { DO $$ BEGIN IF (SELECT state FROM cms_private.admin_invitation_attempts WHERE attempt_id='33333333-3333-4333-8333-333333333333') IS DISTINCT FROM 'confirmed' OR EXISTS(SELECT 1 FROM cms_private.cycle_invitation_verifications WHERE attempt_id='44444444-4444-4444-8444-444444444444') OR EXISTS(SELECT 1 FROM cms_private.cycle_memberships WHERE cycle_id=(SELECT pid FROM i02_test.state)) THEN RAISE EXCEPTION 'History/progression changed';END IF;END $$; }
step "v_audit_commit" { COMMIT; }
permutation "r_begin" "r_revoke" "v_begin" "v_locked" "r_commit" "v_revoked" "v_commit" "v_prepare_begin" "v_reserve2" "v_uncertain2" "v_prepare_commit" "r_begin2" "r_revoke2" "v_audit_begin" "v_audit_locked" "r_commit2" "v_audit" "v_audit_check" "v_audit_commit"
