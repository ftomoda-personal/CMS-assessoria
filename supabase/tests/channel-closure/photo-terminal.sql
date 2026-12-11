-- L03 PREPARED / NOT_EXECUTED. Run independently on fresh DB through lifecycle, BEFORE I01.
\set ON_ERROR_STOP on
\ir photo-fixtures.sql
\ir ../../migrations/20261210000000_registration_cycle_email_ownership.sql
begin;
-- Positive reservation/finalization, then editing with an existing pointer.
select i04_photo.target('positive',true);
select i04_photo.command('positive','reserve');
select i04_photo.command('positive','finish');
select i04_photo.command('positive','reserve-edit');
do $$declare old uuid;pid uuid;begin
 select f.old_pointer,f.pid into strict old,pid from i04_photo.state f where name='positive';
 if old is null or (select photo_operation_id from cms_private.user_profiles where profile_id=pid) is distinct from old then raise exception 'Reserve destroyed previous pointer';end if;
end;$$;
select i04_photo.expect_terminal('positive','55001','Reconcile indeterminate operations before deletion');
select i04_photo.command('positive','finish-edit');
select i04_photo.terminal('positive');
select i04_photo.assert_context('positive','deleted','confirmed',3);
select i04_photo.expect('positive','finish-edit','23514','Inconsistent projection');
-- Existing attempt after cancellation: exact earlier CAS/prior-attempt refusal,
-- NOT evidence that the terminal trigger was reached. Profile/history remain.
select i04_photo.target('cancel');
select i04_photo.command('cancel','reserve');
select i04_photo.terminal('cancel');
select i04_photo.assert_context('cancel','cancelled','processing',2);
select i04_photo.expect('cancel','finish','23514','Stale or incompatible photo result');
select i04_photo.expect('cancel','reserve','23514','Photo requires reconciliation/explicit replacement');
select i04_photo.target('delete',true);
select i04_photo.command('delete','reserve');
select i04_photo.expect_terminal('delete','55001','Reconcile indeterminate operations before deletion');
select i04_photo.command('delete','finish');
select i04_photo.terminal('delete');
select i04_photo.assert_context('delete','deleted','confirmed',3);
select i04_photo.expect('delete','finish','23514','Stale or incompatible photo result');
-- An unrelated edit invalidates CAS without turning stored object into association.
select i04_photo.target('stale');
select i04_photo.command('stale','reserve');
update cms_private.user_profiles set version=version+1 where profile_id=(select pid from i04_photo.state where name='stale');
select i04_photo.assert_context('stale',null,'processing',2);
select i04_photo.expect('stale','finish','23514','Stale or incompatible photo result');
-- Executor revocation is not proof that the already stored object disappeared.
select i04_photo.target('revoked');
select i04_photo.command('revoked','reserve');
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select public.update_account('11111111-1111-4111-8111-111111111111','administrator','disabled','Admin A');
select i04_photo.assert_context('revoked',null,'processing',1,false);
select i04_photo.expect('revoked','finish','42501','Current administrator required');
do $$begin
 if (select count(*) from cms_private.profile_photo_attempts a join i04_photo.state f on f.pid=a.profile_id where f.name='revoked' and a.state='processing') is distinct from 1
  or not exists(select 1 from cms_private.user_profiles p join i04_photo.state f on f.pid=p.profile_id where f.name='revoked' and p.photo_operation_id is null and p.photo_state='reconciliation-required') then raise exception 'Stored-but-unassociated effect knowledge lost';end if;
end;$$;
rollback;
