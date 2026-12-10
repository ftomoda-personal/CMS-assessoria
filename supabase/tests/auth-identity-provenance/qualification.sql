-- PREPARED / NOT_EXECUTED. Exclusive synthetic DB, full chain through I-02.
-- Owner only. SQL fixtures are not real Auth qualification or an operational gateway.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email) values
 ('11111111-1111-4111-8111-111111111111','i02-admin@example.invalid'),
 ('22222222-2222-4222-8222-222222222222','i02-reused@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values
 ('11111111-1111-4111-8111-111111111111','administrator','active','Admin'),
 ('22222222-2222-4222-8222-222222222222','student','disabled','Historical Name');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state)
 select user_id,display_name,false,'none' from public.accounts where user_id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222');
create function pg_temp.observation(kind text,who uuid) returns jsonb language sql volatile as $$
 select jsonb_build_object('case',kind,'subjectId',who,'reference',gen_random_uuid(),'effect',case when kind in ('absent','no-effect') then 'none' when kind='indeterminate' then 'indeterminate' else 'confirmed' end,
 'observedAtMs',floor(extract(epoch from clock_timestamp())*1000)::bigint,'validUntilMs',floor(extract(epoch from clock_timestamp())*1000)::bigint+600000);
$$;
create function pg_temp.command(action text,pid uuid,aid uuid,v integer,kind text,who uuid,digest text default null,prior uuid default null) returns jsonb language plpgsql as $$
declare w jsonb;now_ms bigint;
begin
 now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 w:=jsonb_build_object('action',action,'actorUserId','11111111-1111-4111-8111-111111111111','cycleId',pid,'operationId',gen_random_uuid(),'mode','synthetic-only');
 if action<>'inspect' then w:=w||jsonb_build_object('expectedVersion',(select version from cms_private.user_profiles where profile_id=pid),'attemptId',aid,'version',v);end if;
 if action in ('reserve','record','resolve','bind','verify') then w:=w||jsonb_build_object('observation',pg_temp.observation(kind,who));end if;
 if action='reserve' then w:=w||jsonb_build_object('previousAttemptId',prior,'digest',digest,'issuedAtMs',now_ms,'expiresAtMs',now_ms+600000);
 elsif action='verify' then w:=w||jsonb_build_object('digest',digest);end if;
 return cms_private.coordinate_cycle_identity_invitation(w);
end;$$;
do $cases$
declare actor uuid:='11111111-1111-4111-8111-111111111111';who uuid:='22222222-2222-4222-8222-222222222222';
 old_pid uuid;pid uuid;rid uuid:=gen_random_uuid();aid uuid:=gen_random_uuid();aid2 uuid:=gen_random_uuid();v integer;before_account jsonb;before_profile jsonb;e jsonb;r jsonb;verification uuid;now_ms bigint;
begin
 select profile_id,version into strict old_pid,v from cms_private.user_profiles where account_user_id=who;
 perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action','delete','actorUserId',actor,'targetId','account:'||who::text,'profileId',old_pid,'expectedVersion',v,'confirmed',true,'operationId',gen_random_uuid()));
 select to_jsonb(a) into strict before_account from public.accounts a where user_id=who;
 select to_jsonb(p) into strict before_profile from cms_private.user_profiles p where profile_id=old_pid;
 if exists(select 1 from cms_private.cycle_auth_links where cycle_id=old_pid and is_current) then raise exception 'Terminal binding stayed current';end if;
 now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 e:=pg_temp.observation('terminal-owned',who)||jsonb_build_object('originCycleId',old_pid,'mode','synthetic-only');e:=e-'effect';
 pid:=cms_private.reserve_reconciled_cycle_registration(actor,rid,'i02-reused@example.invalid','New','Independent','student',e);
 if pid is null or pid=old_pid or pid=who then raise exception 'Cycle identity conflated';end if;
 if (select first_name from cms_private.user_profiles where profile_id=pid) is distinct from 'New'
  or (select last_name from cms_private.user_profiles where profile_id=pid) is distinct from 'Independent'
  or (select photo_state from cms_private.user_profiles where profile_id=pid) is distinct from 'none'
  or exists(select 1 from cms_private.cycle_memberships where cycle_id=pid) then raise exception 'Profile/privileges inherited';end if;
 r:=pg_temp.command('reserve',pid,aid,1,'terminal-owned',who,repeat('a',64));
 if r#>>'{snapshot,currentAttempt,challengeState}' is distinct from 'reserved' then raise exception 'Reservation missing';end if;
 r:=pg_temp.command('record',pid,aid,1,'terminal-owned',who);
 if r#>>'{snapshot,currentAttempt,state}' is distinct from 'confirmed' or r#>>'{snapshot,linked}' is distinct from 'false' then raise exception 'Provider acceptance implied binding';end if;
 r:=pg_temp.command('bind',pid,aid,1,'terminal-owned',who);
 if r#>>'{snapshot,linked}' is distinct from 'true' then raise exception 'Pending binding missing';end if;
 if (select count(*) from cms_private.cycle_auth_links where subject_id=who) is distinct from 2::bigint
  or (select count(*) from cms_private.cycle_auth_links where subject_id=who and is_current) is distinct from 1::bigint
  or cms_private.read_cycle_account_authority(who)#>>'{account,status}' is distinct from 'pending_invitation'
  or cms_private.read_cycle_account_authority(who)->'membership' is distinct from 'null'::jsonb then raise exception 'History/current mapping/admission incoherent';end if;
 if (select to_jsonb(a) from public.accounts a where user_id=who) is distinct from before_account
  or (select to_jsonb(p) from cms_private.user_profiles p where profile_id=old_pid) is distinct from before_profile then raise exception 'Historical cycle mutated';end if;
 begin perform cms_private.account_cycle_is_consistent(who);raise exception 'Legacy Auth-only channel selected historical account';exception when sqlstate '55000' then null;end;
 begin perform cms_private.coordinate_account_activation(jsonb_build_object('action','activate'));raise exception 'Legacy activation bypass';exception when sqlstate '0A000' then null;end;
 -- Verification is bound to the live attempt and does NOT consume or activate.
 r:=pg_temp.command('verify',pid,aid,1,'verification',who,repeat('a',64));
 select evidence_id into strict verification from cms_private.cycle_invitation_verifications where attempt_id=aid;
 if r#>>'{snapshot,currentAttempt,challengeState}' is distinct from 'verified' or exists(select 1 from cms_private.cycle_invitation_consumptions where cycle_id=pid) then raise exception 'Verified prematurely consumed';end if;
 begin perform cms_private.consume_verified_cycle_invitation(verification,gen_random_uuid());raise exception 'I03 gate bypassed';exception when sqlstate '55000' then null;end;
 -- Explicit resend preserves subject/cycle, supersedes only the CMS attempt;
 -- no statement about validity of any external provider link is made.
 r:=pg_temp.command('reserve',pid,aid2,2,'owned-current',who,repeat('b',64),aid);
 if not exists(select 1 from cms_private.admin_invitation_attempts where attempt_id=aid and cms_superseded and state='confirmed')
  or (select state from cms_private.cycle_invitation_challenges where attempt_id=aid) is distinct from 'superseded' then raise exception 'Old provider state overwritten';end if;
 begin perform pg_temp.command('verify',pid,aid,1,'verification',who,repeat('a',64));raise exception 'Old attempt accepted';exception when serialization_failure then null;end;
 perform pg_temp.command('record',pid,aid2,2,'owned-current',who);
 -- Same evidence cannot cross to another attempt, despite same Auth subject.
 e:=pg_temp.observation('verification',who)||jsonb_build_object('reference',verification);
 begin perform cms_private.coordinate_cycle_identity_invitation(jsonb_build_object('action','verify','actorUserId',actor,'cycleId',pid,'operationId',gen_random_uuid(),'mode','synthetic-only','expectedVersion',1,'attemptId',aid2,'version',2,'digest',repeat('b',64),'observation',e));raise exception 'Cross-attempt evidence reused';exception when unique_violation then null;end;
 perform pg_temp.command('verify',pid,aid2,2,'verification',who,repeat('b',64));
 perform pg_temp.command('revoke',pid,aid2,2,null,null);
 begin perform pg_temp.command('verify',pid,aid2,2,'verification',who,repeat('b',64));raise exception 'Revoked challenge verified';exception when sqlstate '22024' then null;end;
 perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action','cancel','actorUserId',actor,'targetId','account:'||who::text,'profileId',pid,'expectedVersion',1,'confirmed',true,'operationId',gen_random_uuid()));
 if (select count(*) from cms_private.cycle_auth_links where subject_id=who and is_current) is distinct from 0::bigint
  or cms_private.read_cycle_account_authority(who)->'account' is distinct from 'null'::jsonb then raise exception 'Cancellation restored old session';end if;
 begin perform pg_temp.command('record',pid,aid2,2,'owned-current',who);raise exception 'Late effect reopened cycle';exception when sqlstate '22024' then null;end;
 if has_function_privilege('authenticated','cms_private.coordinate_cycle_identity_invitation(jsonb)','EXECUTE')
  or has_table_privilege('anon','cms_private.cycle_auth_links','SELECT') then raise exception 'Operational privileges expanded';end if;
end;$cases$;
-- I02-M1 remediation: future execution ONLY; controlled waits expire the real
-- PostgreSQL clock without rewriting immutable challenge timestamps.
do $audit$
declare actor uuid:='11111111-1111-4111-8111-111111111111';rid uuid;pid uuid;aid uuid;next_aid uuid;who uuid;n bigint;
 challenge text;outcome text;mail text;w jsonb;e jsonb;r jsonb;before_challenge jsonb;after_challenge jsonb;before_ref uuid;
begin
 foreach challenge in array array['expired','revoked'] loop
  foreach outcome in array array['no-effect','created-by-attempt','identity-only'] loop
   rid:=gen_random_uuid();aid:=gen_random_uuid();who:=gen_random_uuid();mail:='audit-'||rid::text||'@example.invalid';
   perform cms_private.reserve_user_registration(rid,actor,mail,'Audit Cycle','student',false,'Audit','Cycle');
   select profile_id into strict pid from cms_private.user_profiles where registration_id=rid;
   n:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
   w:=jsonb_build_object('action','reserve','actorUserId',actor,'cycleId',pid,'operationId',gen_random_uuid(),'mode','synthetic-only','expectedVersion',1,'attemptId',aid,'version',1,'previousAttemptId',null,'digest',replace(aid::text,'-','')||replace(rid::text,'-',''),'issuedAtMs',n,'expiresAtMs',n+case when challenge='expired' then 1000 else 600000 end,'observation',pg_temp.observation('absent',null));
   perform cms_private.coordinate_cycle_identity_invitation(w);
   perform pg_temp.command('record',pid,aid,1,'indeterminate',null);
   if challenge='expired' then perform pg_sleep(1.05);perform cms_private.expire_cycle_invitation(aid);
   else perform pg_temp.command('revoke',pid,aid,1,null,null);end if;
   select to_jsonb(c) into strict before_challenge from cms_private.cycle_invitation_challenges c where attempt_id=aid;
   -- Unresolved uncertainty cannot authorize a replacement, even after timeout.
   begin perform pg_temp.command('reserve',pid,gen_random_uuid(),2,'absent',null,repeat('b',64),aid);raise exception 'Unresolved effect released dispatch';exception when sqlstate '55000' then null;end;
   e:=pg_temp.observation('no-effect',null)||jsonb_build_object('validUntilMs',0);
   w:=jsonb_build_object('action','resolve','actorUserId',actor,'cycleId',pid,'operationId',gen_random_uuid(),'mode','synthetic-only','expectedVersion',1,'attemptId',aid,'version',1,'observation',e);
   begin perform cms_private.coordinate_cycle_identity_invitation(w);raise exception 'Stale evidence accepted';exception when check_violation then null;end;
   w:=w||jsonb_build_object('observation',pg_temp.observation('no-effect',null),'expectedVersion',2);
   begin perform cms_private.coordinate_cycle_identity_invitation(w);raise exception 'Stale profile version accepted';exception when serialization_failure then null;end;
   w:=w||jsonb_build_object('expectedVersion',1,'attemptId',gen_random_uuid());
   begin perform cms_private.coordinate_cycle_identity_invitation(w);raise exception 'Different attempt accepted';exception when serialization_failure then null;end;
   w:=w||jsonb_build_object('attemptId',aid,'actorUserId',who);
   begin perform cms_private.coordinate_cycle_identity_invitation(w);raise exception 'Unauthorized actor accepted';exception when insufficient_privilege then null;end;
   if outcome<>'no-effect' then insert into auth.users(id,email) values(who,mail);end if;
   r:=pg_temp.command('resolve',pid,aid,1,outcome,case when outcome='no-effect' then null else who end);
   if r#>>'{snapshot,currentAttempt,state}' is distinct from case outcome when 'no-effect' then 'failed' when 'identity-only' then 'partial' else 'confirmed' end then raise exception 'External result not recorded';end if;
   select to_jsonb(c) into strict after_challenge from cms_private.cycle_invitation_challenges c where attempt_id=aid;
   if after_challenge is distinct from before_challenge or exists(select 1 from cms_private.cycle_auth_links where cycle_id=pid)
    or exists(select 1 from cms_private.cycle_memberships where cycle_id=pid) or exists(select 1 from cms_private.cycle_invitation_verifications where cycle_id=pid)
    or exists(select 1 from cms_private.cycle_invitation_consumptions where cycle_id=pid) then raise exception 'Audit restored eligibility or inherited privileges';end if;
   if outcome='created-by-attempt' then
    begin
     insert into cms_private.cycle_auth_links(cycle_id,subject_id,is_current,provenance_reference,evidence_mode)
      select pid,who,true,provider_reference,'synthetic-only' from cms_private.cycle_invitation_provenance where attempt_id=aid;
     raise exception 'Direct binding bypassed challenge eligibility';
    exception when check_violation then null;end;
   end if;
   begin perform pg_temp.command('bind',pid,aid,1,'created-by-attempt',who);raise exception 'Ineligible challenge bound';exception when sqlstate '22024' then null;end;
   begin perform pg_temp.command('verify',pid,aid,1,'verification',who,after_challenge->>'digest');raise exception 'Ineligible challenge verified';exception when sqlstate '22024' then null;end;
   if outcome='identity-only' then
    select provider_reference into strict before_ref from cms_private.cycle_invitation_provenance where attempt_id=aid;
    begin perform pg_temp.command('resolve',pid,aid,1,'no-effect',null);raise exception 'Partial effect erased';exception when check_violation then null;end;
    perform pg_temp.command('resolve',pid,aid,1,'created-by-attempt',who);
    if (select provider_reference from cms_private.cycle_invitation_provenance where attempt_id=aid) is distinct from before_ref
     or (select state from cms_private.cycle_invitation_challenges where attempt_id=aid) is distinct from challenge then raise exception 'Refinement rewrote provenance/challenge';end if;
   elsif outcome='no-effect' then
    -- Resolution alone sent nothing. This is a NEW explicit administrative CAS.
    next_aid:=gen_random_uuid();perform pg_temp.command('reserve',pid,next_aid,2,'absent',null,replace(next_aid::text,'-','')||replace(rid::text,'-',''),aid);
    begin perform pg_temp.command('resolve',pid,aid,1,'no-effect',null);raise exception 'Late result changed current attempt';exception when serialization_failure then null;end;
    if (select state from cms_private.admin_invitation_attempts where attempt_id=next_aid) is distinct from 'processing'
     or (select state from cms_private.admin_invitation_attempts where attempt_id=aid) is distinct from 'failed' then raise exception 'Current/historical attempt overwritten';end if;
   end if;
  end loop;
 end loop;
end;$audit$;
set constraints all immediate;
rollback;
