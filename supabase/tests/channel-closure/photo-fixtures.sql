-- PREPARED / NOT_EXECUTED. Fresh synthetic DB through lifecycle, BEFORE I01.
-- Historical owner-only contracts: does NOT qualify an operational Storage seam.
\set ON_ERROR_STOP on
begin;
create schema i04_photo;
revoke all on schema i04_photo from public,anon,authenticated,service_role;
create table i04_photo.state(name text primary key,pid uuid not null,binding jsonb,old_pointer uuid);
insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','i04-a@example.invalid'),('22222222-2222-4222-8222-222222222222','i04-b@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin A'),('22222222-2222-4222-8222-222222222222','administrator','active','Admin B');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state) select user_id,display_name,false,'none' from public.accounts;
create function i04_photo.target(p_name text,p_native boolean default false) returns uuid language plpgsql as $$
declare rid uuid:=gen_random_uuid();who uuid:=gen_random_uuid();pid uuid;
begin
 if p_native then
  insert into auth.users(id,email) values(who,who::text||'@example.invalid');
  insert into public.accounts(user_id,role,status,display_name) values(who,'student','disabled','Synthetic target');
  insert into cms_private.user_profiles(account_user_id,legacy_display_name,names_complete,photo_state) values(who,'Synthetic target',false,'none') returning profile_id into pid;
 else
  perform cms_private.reserve_user_registration(rid,'11111111-1111-4111-8111-111111111111',rid::text||'@example.invalid','Synthetic Target','student',true,'Synthetic','Target');
  select profile_id into strict pid from cms_private.user_profiles where registration_id=rid;
 end if;
 insert into i04_photo.state(name,pid) values(p_name,pid);return pid;
end;$$;
create function i04_photo.command(p_name text,p_action text) returns void language plpgsql as $$
declare f i04_photo.state;p cms_private.user_profiles;b jsonb;op uuid;r jsonb;
begin
 select * into strict f from i04_photo.state where name=p_name;
 select * into strict p from cms_private.user_profiles where profile_id=f.pid;
 b:=f.binding;
 if p_action in ('reserve','reserve-edit') then
  op:=gen_random_uuid();b:=jsonb_build_object('operationId',op,'profileId',p.profile_id,'expectedVersion',p.version,'objectKey','profiles/'||p.profile_id::text||'/'||op::text||'.png','mediaType','image/png','size',58,'sha256',repeat('a',64));
  update i04_photo.state set binding=b,old_pointer=p.photo_operation_id where name=p_name;
 end if;
 if p_action in ('reserve-edit','finish-edit') then
  r:=cms_private.coordinate_admin_user_edit(jsonb_build_object('action',case p_action when 'reserve-edit' then 'photo-reserve' else 'photo-finish' end,'actorUserId','11111111-1111-4111-8111-111111111111','targetId','account:'||p.account_user_id::text,'operationId',b->>'operationId','expectedVersion',p.version,'binding',b)||case when p_action='finish-edit' then jsonb_build_object('outcome','stored') else '{}'::jsonb end);
 else
  r:=cms_private.coordinate_user_profile(jsonb_build_object('action',p_action,'actorUserId','11111111-1111-4111-8111-111111111111','profileId',p.profile_id,'binding',b)||case when p_action='finish' then jsonb_build_object('outcome','stored') else '{}'::jsonb end);
 end if;
 if r is null then raise exception 'Missing photo result';end if;
end;$$;
create function i04_photo.terminal(p_name text) returns void language plpgsql as $$
declare p cms_private.user_profiles;
begin
 select p0.* into strict p from cms_private.user_profiles p0 join i04_photo.state f on f.pid=p0.profile_id where f.name=p_name;
 perform cms_private.coordinate_user_lifecycle(jsonb_build_object('action',case when p.account_user_id is null then 'cancel' else 'delete' end,'actorUserId','11111111-1111-4111-8111-111111111111','targetId',case when p.account_user_id is null then 'intent:'||p.registration_id::text else 'account:'||p.account_user_id::text end,'profileId',p.profile_id,'expectedVersion',p.version,'confirmed',true,'operationId',gen_random_uuid()));
end;$$;
create function i04_photo.snapshot(p_name text) returns jsonb language sql as $$
 select jsonb_build_object('profile',to_jsonb(p),'account',(select to_jsonb(ac) from public.accounts ac where ac.user_id=p.account_user_id),'membership',(select coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) from public.cms_admins m where m.user_id=p.account_user_id),'lifecycleReceipts',(select coalesce(jsonb_agg(to_jsonb(lr) order by operation_id),'[]'::jsonb) from cms_private.user_lifecycle_receipts lr where lr.profile_id=p.profile_id),'attempts',(select coalesce(jsonb_agg(to_jsonb(a) order by operation_id),'[]'::jsonb) from cms_private.profile_photo_attempts a where a.profile_id=p.profile_id),'edits',(select coalesce(jsonb_agg(to_jsonb(e) order by operation_id),'[]'::jsonb) from cms_private.user_edit_photo_attempts e where e.profile_id=p.profile_id),'terminal',(select to_jsonb(t) from cms_private.user_lifecycle_terminals t where t.profile_id=p.profile_id))
 from cms_private.user_profiles p join i04_photo.state f on f.pid=p.profile_id where f.name=p_name;
$$;
create function i04_photo.expect(p_name text,p_action text,p_sqlstate text,p_message text default null) returns void language plpgsql as $$
declare before_state jsonb;actual_message text;
begin
 if p_sqlstate is null or (p_sqlstate<>'55P03' and p_message is null) then raise exception 'Exact refusal contract required';end if;
 before_state:=i04_photo.snapshot(p_name);if before_state is null then raise exception 'Missing fixture';end if;
 begin perform i04_photo.command(p_name,p_action);
 exception when others then
  GET STACKED DIAGNOSTICS actual_message = MESSAGE_TEXT;
  if sqlstate<>p_sqlstate or (p_message is not null and actual_message is distinct from p_message) then raise;end if;
  if i04_photo.snapshot(p_name) is distinct from before_state then raise exception 'Partial photo mutation';end if;return;
 end;
 raise exception 'Expected refusal % missing',p_sqlstate;
end;$$;
create function i04_photo.expect_terminal(p_name text,p_sqlstate text,p_message text default null) returns void language plpgsql as $$
declare before_state jsonb;actual_message text;
begin
 if p_sqlstate is null or (p_sqlstate<>'55P03' and p_message is null) then raise exception 'Exact refusal contract required';end if;
 before_state:=i04_photo.snapshot(p_name);if before_state is null then raise exception 'Missing fixture';end if;
 begin perform i04_photo.terminal(p_name);
 exception when others then
  GET STACKED DIAGNOSTICS actual_message = MESSAGE_TEXT;
  if sqlstate<>p_sqlstate or (p_message is not null and actual_message is distinct from p_message) then raise;end if;
  if i04_photo.snapshot(p_name) is distinct from before_state then raise exception 'Partial terminal mutation';end if;return;
 end;
 raise exception 'Expected terminal refusal % missing',p_sqlstate;
end;$$;
-- Assertions below qualify fixture reachability; no missing row/NULL counts as PASS.
create function i04_photo.assert_context(p_name text,p_terminal text,p_attempt text,p_delta integer,p_actor_active boolean default true) returns void language plpgsql as $$
declare f i04_photo.state;p cms_private.user_profiles;a cms_private.profile_photo_attempts;t cms_private.user_lifecycle_terminals;actor_ok boolean;
begin
 select * into strict f from i04_photo.state where name=p_name;
 select * into strict p from cms_private.user_profiles where profile_id=f.pid;
 if f.binding is null or (f.binding->>'profileId')::uuid is distinct from p.profile_id
  or p.version-(f.binding->>'expectedVersion')::integer is distinct from p_delta then raise exception 'Unexpected identity/version context';end if;
 select * into strict a from cms_private.profile_photo_attempts where operation_id=(f.binding->>'operationId')::uuid and profile_id=p.profile_id;
 if a.state is distinct from p_attempt or a.expected_version is distinct from (f.binding->>'expectedVersion')::integer
  or a.actor_user_id is distinct from '11111111-1111-4111-8111-111111111111'::uuid
  or (a.object_key,a.media_type,a.byte_size,a.sha256) is distinct from (f.binding->>'objectKey',f.binding->>'mediaType',(f.binding->>'size')::integer,f.binding->>'sha256') then raise exception 'Unexpected attempt/binding context';end if;
 if p_attempt='confirmed' then
  if p.photo_operation_id is distinct from a.operation_id or p.photo_state is distinct from 'confirmed' then raise exception 'Confirmed pointer lost';end if;
 elsif p_attempt='processing' then
  if p.photo_operation_id is not null or p.photo_state is distinct from 'reconciliation-required' then raise exception 'Unassociated effect knowledge lost';end if;
 end if;
 if p_terminal is null then
  if exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=p.profile_id) then raise exception 'Unexpected terminal';end if;
 else
  select * into strict t from cms_private.user_lifecycle_terminals where profile_id=p.profile_id;
  if t.state is distinct from p_terminal or t.version is distinct from p.version then raise exception 'Unexpected terminal state/version';end if;
 end if;
 select exists(select 1 from public.accounts x join public.cms_admins m using(user_id) where x.user_id='11111111-1111-4111-8111-111111111111' and x.status='active' and x.role='administrator') into actor_ok;
 if actor_ok is distinct from p_actor_active then raise exception 'Unexpected current authority';end if;
end;$$;
create function i04_photo.assert_empty_disabled(p_name text,p_terminal text default null) returns void language plpgsql as $$
declare p cms_private.user_profiles;t cms_private.user_lifecycle_terminals;o record;actual_status text;
begin
 select p0.* into strict p from cms_private.user_profiles p0 join i04_photo.state f on f.pid=p0.profile_id where f.name=p_name;
 select status into strict actual_status from public.accounts where user_id=p.account_user_id;
 if actual_status is distinct from 'disabled' or p.registration_id is not null or p.photo_state is distinct from 'none' or p.photo_operation_id is not null
  or exists(select 1 from public.cms_admins where user_id=p.account_user_id)
  or exists(select 1 from cms_private.profile_photo_attempts where profile_id=p.profile_id)
  or exists(select 1 from cms_private.user_edit_photo_attempts where profile_id=p.profile_id)
  or not exists(select 1 from public.accounts x join public.cms_admins m using(user_id) where x.user_id='11111111-1111-4111-8111-111111111111' and x.status='active' and x.role='administrator') then raise exception 'Native disabled/no-photo precondition absent';end if;
 select * into strict o from cms_private.registration_email_ownership where cycle_id=p.profile_id;
 if p_terminal is null then
  if p.version is distinct from 1 or o.released is distinct from false or exists(select 1 from cms_private.user_lifecycle_terminals where profile_id=p.profile_id) then raise exception 'Initial eligible state absent';end if;
 else
  select * into strict t from cms_private.user_lifecycle_terminals where profile_id=p.profile_id;
  if t.state is distinct from p_terminal or t.version is distinct from p.version or p.version is distinct from 2
   or o.released is distinct from true or o.terminal_operation_id is distinct from t.operation_id then raise exception 'Terminal identity/claim/version lost';end if;
 end if;
end;$$;
commit;
