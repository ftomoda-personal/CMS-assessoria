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
 if action<>'revoke' then w:=w||jsonb_build_object('observation',jsonb_build_object('case',kind,'subjectId','22222222-2222-4222-8222-222222222222','reference',gen_random_uuid(),'observedAtMs',n,'validUntilMs',n+3600000,'effect','confirmed'));end if;
 if action='reserve' then w:=w||jsonb_build_object('previousAttemptId',prior,'digest',hash,'issuedAtMs',n,'expiresAtMs',n+3600000);elsif action='verify' then w:=w||jsonb_build_object('digest',hash);end if;
 return cms_private.coordinate_cycle_identity_invitation(w);end;$$;
update i02_test.state set pid=i02_test.register('55555555-5555-4555-8555-555555555555');
select i02_test.command('reserve','33333333-3333-4333-8333-333333333333',1,'terminal-owned',repeat('a',64));
select i02_test.command('record','33333333-3333-4333-8333-333333333333',1,'terminal-owned');
select i02_test.command('bind','33333333-3333-4333-8333-333333333333',1,'terminal-owned');
SELECT i02_test.command('verify','33333333-3333-4333-8333-333333333333',1,'verification',repeat('a',64));

 SET CONSTRAINTS ALL IMMEDIATE;
}
# Negative I-03 gate ONLY. Positive activation/consumption winner is not prepared here.
session "one"
step "a_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "a_gated" { DO $$ BEGIN PERFORM cms_private.consume_verified_cycle_invitation((SELECT evidence_id FROM cms_private.cycle_invitation_verifications WHERE cycle_id=(SELECT pid FROM i02_test.state)),gen_random_uuid());RAISE EXCEPTION 'Expected refusal missing';EXCEPTION WHEN sqlstate '55000' THEN NULL;END $$; }
step "a_commit" { COMMIT; }
session "two"
step "b_begin" { BEGIN ISOLATION LEVEL READ COMMITTED; }
step "b_gated" { DO $$ BEGIN PERFORM cms_private.consume_verified_cycle_invitation((SELECT evidence_id FROM cms_private.cycle_invitation_verifications WHERE cycle_id=(SELECT pid FROM i02_test.state)),gen_random_uuid());RAISE EXCEPTION 'Expected refusal missing';EXCEPTION WHEN sqlstate '55000' THEN NULL;END $$; }
step "b_check" { DO $$ BEGIN IF EXISTS(SELECT 1 FROM cms_private.cycle_invitation_consumptions WHERE cycle_id=(SELECT pid FROM i02_test.state)) OR (SELECT status FROM cms_private.cycle_accounts WHERE cycle_id=(SELECT pid FROM i02_test.state)) IS DISTINCT FROM 'pending_invitation' THEN RAISE EXCEPTION 'Premature consumption/activation';END IF;END $$; }
step "b_commit" { COMMIT; }
permutation "a_begin" "b_begin" "a_gated" "b_gated" "a_commit" "b_check" "b_commit"
