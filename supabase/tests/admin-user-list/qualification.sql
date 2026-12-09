-- PREPARED / NOT_EXECUTED. Qualified owner, UTF8 + pt-BR ICU, all selected
-- migrations through profiles and reader; official disposable Auth schema.
\set ON_ERROR_STOP on
begin isolation level read committed;
insert into auth.users(id,email) values('11111111-1111-4111-8111-111111111111','admin@example.invalid');
insert into public.accounts(user_id,role,status,display_name) values('11111111-1111-4111-8111-111111111111','administrator','active','Admin');
insert into public.cms_admins(user_id) values('11111111-1111-4111-8111-111111111111');
-- Fixture created after profile migration: explicitly supply its historical profile.
insert into cms_private.user_profiles(account_user_id,first_name,last_name,legacy_display_name,names_complete,photo_state)
 values('11111111-1111-4111-8111-111111111111',null,null,'Admin',false,'none');
do $cases$
declare actor uuid:='11111111-1111-4111-8111-111111111111';
 rid uuid;linked uuid:='aaaaaaaa-aaaa-4aaa-8aaa-000000000001';who uuid:='44444444-4444-4444-8444-444444444444';aid uuid:='55555555-5555-4555-8555-555555555555';r jsonb;e jsonb;b jsonb;pid uuid;op uuid;n integer;principal record;
begin
 if cms_private.normalize_user_list_text('JOÃO CONCEIÇÃO')<>'joao conceicao' then raise exception 'Search normalization mismatch';end if;
 for n in 1..12 loop
  rid:=('aaaaaaaa-aaaa-4aaa-8aaa-'||lpad(n::text,12,'0'))::uuid;
  perform cms_private.reserve_user_registration(rid,actor,'person'||n||'@example.invalid','João Pedro da Conceição','student',false,'João Pedro','da Conceição');
 end loop;
 r:=cms_private.read_admin_user_list(actor,'','all',1);
 if r->>'kind'<>'page' or (r#>>'{page,counts,all}')::integer<>13 or jsonb_array_length(r#>'{page,items}')<>10 then raise exception 'Unpaged or inconsistent total';end if;
 if (cms_private.read_admin_user_list(actor,'','all',999)#>>'{page,currentPage}')::integer<>2 then raise exception 'Page clamp failed';end if;
 r:=cms_private.read_admin_user_list(actor,'joao','disabled',1);
 if (r#>>'{page,counts,all}')::integer<>12 or (r#>>'{page,counts,active}')::integer<>0 then raise exception 'Search-dependent counters changed';end if;
 if (cms_private.read_admin_user_list(actor,'not-found','all',1)#>>'{page,total}')::integer<>0 then raise exception 'Empty search invalid';end if;
 if (cms_private.read_admin_user_list(actor,$q$%' OR 1=1 --_$q$,'all',1)#>>'{page,total}')::integer<>0 then raise exception 'Literal term became SQL/wildcard';end if;
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','reserve','registrationId',linked,'actorUserId',actor,'attemptId',aid,'previousAttemptId',null));
 insert into auth.users(id,email) values(who,'person1@example.invalid');
 perform cms_private.coordinate_admin_invitation(jsonb_build_object('action','record','registrationId',linked,'actorUserId',actor,'attemptId',aid,'version',1,'observation',jsonb_build_object('kind','confirmed','authUserId',who)));
 e:=jsonb_build_object('kind','identity-provenance','evidenceId','66666666-6666-4666-8666-666666666666','registrationId',linked,'attemptId',aid,'version',1,'authUserId',who,'email','person1@example.invalid','intendedRole','student','passwordStep','not-applicable');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','link','registrationId',linked,'actorUserId',actor,'evidence',e));
 r:=cms_private.read_admin_user_list(actor,'person1@','all',1);
 if (r#>>'{page,total}')::integer<>1 or r#>>'{page,items,0,entity,kind}'<>'account' or r#>>'{page,items,0,roleNature}'<>'intended' then raise exception 'Linked intention duplicated or privilege inferred';end if;
 if (cms_private.read_admin_user_list(actor,'','all',1)#>>'{page,counts,all}')::integer<>13 then raise exception 'Suppression after count';end if;
 e:=e||jsonb_build_object('kind','initial-invitation-completed','evidenceId','77777777-7777-4777-8777-777777777777','passwordStep','completed');
 perform cms_private.coordinate_account_activation(jsonb_build_object('action','activate','registrationId',linked,'actorUserId',null,'evidence',e));
 r:=cms_private.read_admin_user_list(actor,'person1@','active',1);
 if (r#>>'{page,total}')::integer<>1 or r#>>'{page,items,0,roleNature}'<>'effective' then raise exception 'Active role projection invalid';end if;
 if cms_private.read_admin_user_list(who,'','all',1)->>'kind'<>'denied' then raise exception 'Student read permitted';end if;
 if r::text ~ 'objectKey|sha256|attemptId|evidenceId|provenance_reference' then raise exception 'Private operational data leaked';end if;
 -- Qualified Storage ACKs here are synthetic observations only, no file/storage.
 for n in 2..4 loop
  rid:=('aaaaaaaa-aaaa-4aaa-8aaa-'||lpad(n::text,12,'0'))::uuid;op:=('bbbbbbbb-bbbb-4bbb-8bbb-'||lpad(n::text,12,'0'))::uuid;
  select profile_id into pid from cms_private.user_profiles where registration_id=rid;
  b:=jsonb_build_object('operationId',op,'profileId',pid,'expectedVersion',1,'objectKey','profiles/'||pid::text||'/'||op::text||'.png','mediaType','image/png','size',58,'sha256',repeat('a',64));
  perform cms_private.coordinate_user_profile(jsonb_build_object('action','reserve','profileId',pid,'actorUserId',actor,'binding',b));
  perform cms_private.coordinate_user_profile(jsonb_build_object('action','finish','profileId',pid,'actorUserId',actor,'binding',b,'outcome',case n when 2 then 'failed' when 3 then 'uncertain' else 'stored' end));
  r:=cms_private.read_admin_user_list(actor,'person'||n||'@','all',1);
  if r#>>'{page,items,0,photo,state}'<>case n when 2 then 'failed' when 3 then 'indeterminate' else 'associated' end then raise exception 'Photo state lost';end if;
  if n=3 and r#>>'{page,items,0,photo,storedUnassociated}'<>'possible' then raise exception 'Unassociated possibility hidden';end if;
  if n=4 and r#>>'{page,items,0,photo,availability}'<>'not-checked' then raise exception 'Reference became live availability proof';end if;
 end loop;
 -- Incoherent membership must fail globally even if search would hide that row.
 insert into public.cms_admins(user_id) values(who);
 if cms_private.read_admin_user_list(actor,'admin','all',1)->>'kind'<>'inconsistent' then raise exception 'Integrity hidden behind search';end if;
 delete from public.cms_admins where user_id=who;
 -- Auth email is by ID; missing mandatory email is explicit inconsistency.
 update auth.users set email=null where id=who;
 if cms_private.read_admin_user_list(actor,'admin','all',1)->>'kind'<>'inconsistent' then raise exception 'Missing email hidden';end if;
 update auth.users set email='person1@example.invalid' where id=who;
 for principal in select oid from pg_roles where rolname in ('anon','authenticated','service_role') or rolname like 'cms\_%' escape '\' loop
  if has_function_privilege(principal.oid,'cms_private.read_admin_user_list(uuid,text,text,integer)','EXECUTE')
   or has_function_privilege(principal.oid,'cms_private.normalize_user_list_text(text)','EXECUTE') then raise exception 'Operational privilege introduced';end if;
 end loop;
end;
$cases$;
rollback;
