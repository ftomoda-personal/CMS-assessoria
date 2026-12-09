import type { HeaderFields } from '../als/bearer.ts';
import type { createCurrentAccountService } from './currentAccount.ts';
import { parseCurrentAccount } from '../../src/features/accounts/currentAccount.ts';
import { adaptUserRegistration } from '../../src/features/student-registration/form.ts';
import { validatePreviewPhoto } from '../../src/features/student-registration/photo.ts';
import type { AccountRole } from '../../src/features/accounts/domain.ts';
export interface RegistrationWrite {
 readonly registrationId:string;readonly actorUserId:string;readonly email:string;
 readonly displayName:string;readonly firstName:string;readonly lastName:string;readonly role:AccountRole;readonly photoRequested:boolean;
}
export type RegistrationIdentityObservation = Readonly<{emailKey:string;kind:'absent'|'cms-existing'|'auth-existing'|'inconclusive'|'unavailable'}>;
export type RegistrationDecision='accepted'|'duplicate-email'|'auth-reconciliation-required';
export type RegistrationResult=
 | {readonly kind:'accepted';readonly registrationId:string;readonly profileId:string;readonly status:'pending_invitation';readonly role:AccountRole;readonly photoPersisted:false}
 | {readonly kind:'invalid-data'|'unauthorized'|'duplicate-email'|'auth-reconciliation-required'|'conflict'|'unavailable'}
 | {readonly kind:'uncertain';readonly registrationId:string};
export interface RegistrationDependencies {
 readonly currentAccount:Pick<ReturnType<typeof createCurrentAccountService>,'query'>;
 /** Qualified complete Auth/CMS observation; never browser input or a paginated
  * user list treated as proof of absence. Echo the conservative conflict key.
  * The DB write independently rechecks the official local Auth/CMS catalog.
  */
 readonly inspectIdentity:(emailKey:string,signal:AbortSignal)=>Promise<unknown>;
 readonly newRegistrationId:()=>string;
 readonly persist:(write:Readonly<RegistrationWrite>,signal:AbortSignal)=>Promise<
  | {readonly kind:'committed';readonly receipt:unknown}
  | {readonly kind:'rejected';readonly rollback:'confirmed';readonly reason:'unauthorized'|'conflict'|'unavailable'|'invalid-data'}
  | {readonly kind:'uncertain'}>;
 readonly deadlineMs:number;
}
/** Conflict blocking only, NOT proof that two Auth addresses are the same user.
 * ASCII fold matches the existing private provisioning conflict convention;
 * Unicode codepoints/aliases/dots are unchanged. Delivery retains original case.
 */
export const registrationEmailKey=(email:string)=>email.trim().replace(/[A-Z]/g,c=>c.toLowerCase());
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const record=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
export function parseRegistrationReceipt(value:unknown,w:RegistrationWrite) {
 const r=record(value);if(!r||Object.keys(r).sort().join()!=='actor_user_id,decision,display_name,email,email_key,first_name,last_name,photo_requested,profile_id,registration_id,role,status,version'
 ||r.registration_id!==w.registrationId||r.actor_user_id!==w.actorUserId||r.email!==w.email
 ||r.email_key!==registrationEmailKey(w.email)||r.display_name!==w.displayName||r.role!==w.role
 ||r.first_name!==w.firstName||r.last_name!==w.lastName
 ||(r.decision==='accepted'?!uuid(r.profile_id):r.profile_id!==null)
 ||r.photo_requested!==w.photoRequested||r.status!=='pending_invitation'||r.version!==1
 ||!['accepted','duplicate-email','auth-reconciliation-required'].includes(r.decision as string))return null;
 return r.decision as RegistrationDecision;
}
/** No default binding, Auth creation, invitation, activation or account UUID.
 * A registration UUID identifies an intent ONLY, never an auth.users identity.
 */
export function createAdminUserRegistration(deps?:RegistrationDependencies) {
 return Object.freeze({async register(headers:HeaderFields,value:unknown,signal?:AbortSignal):Promise<RegistrationResult>{
 const r=record(value);
 if(!r||Object.keys(r).some(k=>!['firstName','lastName','email','role','photo'].includes(k))
  ||typeof r.firstName!=='string'||typeof r.lastName!=='string'||typeof r.email!=='string'
  ||(r.role!=='student'&&r.role!=='administrator'))return {kind:'invalid-data'};
 const form=adaptUserRegistration({firstName:r.firstName,lastName:r.lastName,email:r.email,role:r.role});
 if(Object.keys(form.errors).length)return {kind:'invalid-data'};
 const firstName=r.firstName.trim(),lastName=r.lastName.trim();
 const photo=r.photo;
 if(photo!==undefined&&photo!==null&&!(photo instanceof File))return {kind:'invalid-data'};
 if(!deps||signal?.aborted||!Number.isSafeInteger(deps.deadlineMs)||deps.deadlineMs<1||deps.deadlineMs>2_147_483_647)return {kind:'unavailable'};
 const controller=new AbortController();const start=performance.now();let id='';let dispatched=false;let timer:ReturnType<typeof setTimeout>|undefined;
 const cancel=()=>controller.abort();const stopped=():RegistrationResult=>dispatched?{kind:'uncertain',registrationId:id}:{kind:'unavailable'};
 const current=()=>{if(controller.signal.aborted||performance.now()-start>=deps.deadlineMs)throw Error('Unavailable');};
 signal?.addEventListener('abort',cancel,{once:true});
 try {
  const timeout=new Promise<RegistrationResult>(resolve=>{controller.signal.addEventListener('abort',()=>resolve(stopped()),{once:true});timer=setTimeout(cancel,deps.deadlineMs);});
  const work=async():Promise<RegistrationResult>=>{
   current();if(photo&&await validatePreviewPhoto(photo))return {kind:'invalid-data'};current();
   const auth=await deps.currentAccount.query(headers,controller.signal);current();
   if(auth.kind!=='current')return {kind:auth.kind==='unavailable'?'unavailable':'unauthorized'};
   const actor=parseCurrentAccount({account:auth.account},auth.account?.userId);
   if(!actor)return {kind:'unavailable'};if(actor.role!=='administrator')return {kind:'unauthorized'};
   const email=form.fields.email,key=registrationEmailKey(email);
   const observation=record(await deps.inspectIdentity(key,controller.signal));current();
   if(!observation||Object.keys(observation).sort().join()!=='emailKey,kind'||observation.emailKey!==key)return {kind:'unavailable'};
   if(observation.kind==='cms-existing')return {kind:'duplicate-email'};
   if(observation.kind==='auth-existing')return {kind:'auth-reconciliation-required'};
   if(observation.kind!=='absent')return {kind:'unavailable'};
   id=deps.newRegistrationId();if(!uuid(id))return {kind:'unavailable'};
   const write=Object.freeze({registrationId:id,actorUserId:actor.userId,email,displayName:form.fields.displayName,firstName,lastName,role:form.role,photoRequested:Boolean(photo)});
   current();dispatched=true;const outcome=await deps.persist(write,controller.signal);current();
   if(outcome.kind==='rejected'&&outcome.rollback==='confirmed')return {kind:outcome.reason};
   if(outcome.kind!=='committed')return stopped();
   const decision=parseRegistrationReceipt(outcome.receipt,write);if(!decision)return stopped();
   if(decision!=='accepted')return {kind:decision};
   return Object.freeze({kind:'accepted',registrationId:id,profileId:(outcome.receipt as {profile_id:string}).profile_id,status:'pending_invitation',role:write.role,photoPersisted:false});
  };
  return await Promise.race([work(),timeout]);
 } catch {return stopped();}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);controller.abort();}
 }});
}
/** PREPARATION ONLY. Data tuple is NOT a constructor for trusted completion.
 * Future invitation must bind attempt/version/identity to this persisted intent.
 * Failed stays pending; expired may be resent only by authorized admin; uncertain
 * must reconcile first. Login/email-confirmed/password-reset alone cannot activate.
 */
export interface RegistrationInvitationBinding {
 readonly registrationId:string;readonly version:number;readonly attemptId:string;
 readonly email:string;readonly intendedRole:AccountRole;
}
export type FutureInvitationObservation=
 | {readonly kind:'known-failure'|'uncertain'|'expired';readonly binding:RegistrationInvitationBinding}
 | {readonly kind:'completion-requires-trusted-proof';readonly binding:RegistrationInvitationBinding;readonly authUserId:string};
export const registrationMessages:Record<RegistrationResult['kind'],string>={
 accepted:'Cadastro pendente registrado. Conta inativa; convite ainda não enviado.',
 'invalid-data':'Revise os dados cadastrais.',unauthorized:'Administrador ativo necessário.',
 'duplicate-email':'E-mail já cadastrado ou reservado. Consulte o cadastro existente.',
 'auth-reconciliation-required':'Identidade Auth preexistente. Reconciliação administrativa necessária.',
 conflict:'Conflito concorrente. Nenhum novo cadastro confirmado.',unavailable:'Não foi possível verificar o cadastro.',
 uncertain:'Resultado indeterminado. Não repita o envio antes de reconciliar.',
};
