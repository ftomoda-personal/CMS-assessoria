import type { HeaderFields } from '../als/bearer.ts';
import type { createCurrentAccountService } from './currentAccount.ts';
import { parseCurrentAccount } from '../../src/features/accounts/currentAccount.ts';
import { adaptUserRegistration } from '../../src/features/student-registration/form.ts';
import { invitationUuid } from './adminInvitationOrchestration.ts';
import { adminUserListStatement, parseAdminUserListSnapshot } from './adminUserListReader.ts';
import type { AdminUserListRow } from './adminUserListReader.ts';
import { validatePersistentPhoto, photoObjectKey } from './userProfilePersistence.ts';
import type { PhotoBinding, PrivateProfileStorage } from './userProfilePersistence.ts';
export const ADMIN_USER_EDIT_SQL='SELECT cms_private.coordinate_admin_user_edit($1::jsonb) AS result';
export type EditFailure='invalid-data'|'unauthorized'|'not-found'|'not-eligible'|'conflict'|'inconsistent'|'failed'|'unavailable';
export type EditPatch=Readonly<{firstName?:string;lastName?:string;role?:'student'|'administrator';roleConfirmed?:true}>;
export type RequestedEditPhoto=Readonly<{kind:'remove'}>|Readonly<{kind:'replace';mediaType:'image/png'|'image/jpeg';size:number;sha256:string}>;
export interface EditContinuation {readonly saveOperationId:string;readonly profileId:string;readonly version:number}
export interface EditWrite {readonly action:'read'|'save'|'remove-photo'|'photo-reserve'|'photo-finish';readonly targetId:string;readonly actorUserId:string;readonly operationId?:string;readonly expectedVersion?:number;readonly patch?:Readonly<{firstName?:string;lastName?:string;role?:'student'|'administrator';roleConfirmed?:true}>;readonly binding?:PhotoBinding;readonly outcome?:'stored'|'failed'|'uncertain';readonly expectedProfileId?:string;readonly requestedPhoto?:RequestedEditPhoto;readonly continuation?:EditContinuation}
export interface EditDetail {readonly item:AdminUserListRow;readonly version:number;readonly pendingPhoto:boolean}
export type EditProof={readonly kind:'detail';readonly detail:EditDetail}|{readonly kind:'confirmed'|'no-change';readonly version:number;readonly changed:boolean;readonly profileId:string};
export type EditPersistence={readonly kind:'committed';readonly value:unknown}|{readonly kind:'rejected';readonly reason:EditFailure;readonly rollback:'confirmed'}|{readonly kind:'indeterminate'|'unavailable'};
/** Result-only evidence, safe after a negative authorization observation: no
 * profile, identity, bytes, private reference or receipt is included. */
export interface EditPhotoEvidence {
 readonly reservation:'not-started'|'indeterminate'|'confirmed'|'rejected';
 readonly storage:'not-started'|'indeterminate'|'stored'|'failed-no-effect';
 readonly finalization:'not-started'|'indeterminate'|'confirmed'|'rejected';
 readonly refusal?:EditFailure;readonly reservationPending:'none'|'possible'|'confirmed';
}
export interface EditSaveStages {readonly registration:Readonly<{kind:'skipped'|'confirmed'|'no-change'|'indeterminate'|EditFailure;version?:number}>;readonly photo:Readonly<{kind:'not-started'|'confirmed'|'no-change'|'stored-unassociated'|'photo-failed'|'photo-uncertain'|'indeterminate'|EditFailure;version?:number;evidence?:EditPhotoEvidence}>}
export type EditCombinedResult={readonly kind:'confirmed'|'no-change'|'partial'|'partial-indeterminate'|'indeterminate'|'stored-unassociated'|'photo-failed'|'photo-uncertain'|EditFailure;readonly operationId:string;readonly stages:EditSaveStages;readonly reconciliationRequired:boolean;readonly previousReference:'preserved'|'not-asserted'};
export type AdminUserEditResult=EditCombinedResult|EditProof|{readonly kind:EditFailure}|{readonly kind:'indeterminate'|'stored-unassociated'|'photo-failed'|'photo-uncertain';readonly operationId:string;readonly previousReference:'preserved'|'not-asserted';readonly reconciliationRequired:true;readonly evidence?:EditPhotoEvidence};
export interface AdminUserEditDependencies {readonly currentAccount:Pick<ReturnType<typeof createCurrentAccountService>,'query'>;readonly persist:(w:EditWrite,s:AbortSignal)=>Promise<EditPersistence>;readonly storage:PrivateProfileStorage;readonly newOperationId:()=>string;readonly deadlineMs:number}
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const exact=(v:Record<string,unknown>,keys:string)=>Object.keys(v).sort().join()===keys;
const version=(v:unknown):v is number=>Number.isSafeInteger(v)&&(v as number)>0&&(v as number)<2147483647;
export const editTarget=(v:unknown):v is string=>typeof v==='string'&&/^(intent|account):/.test(v)&&invitationUuid(v.slice(v.indexOf(':')+1));
/** Adapter-side continuation guard. Persistent receipt/authority/CAS checks
 * remain mandatory in SQL; this only rejects malformed private composition. */
export function validEditWriteContext(w:EditWrite):boolean {
 if(w.action==='read')return true;
 if(!invitationUuid(w.operationId)||!version(w.expectedVersion)||!invitationUuid(w.expectedProfileId))return false;
 if(w.continuation){const c=w.continuation;
  if(!['remove-photo','photo-reserve','photo-finish'].includes(w.action)||c.saveOperationId!==w.operationId||c.profileId!==w.expectedProfileId||!version(c.version))return false;
  if(w.action==='photo-finish'?(w.binding?.expectedVersion!==c.version||w.expectedVersion!<=c.version):w.expectedVersion!==c.version)return false;
 }
 if(w.binding&&(w.binding.profileId!==w.expectedProfileId||w.binding.operationId!==w.operationId))return false;
 return true;
}
/** Reuses the reader's strict row allowlist, without reading/listing other users. */
export function parseAdminUserEditProof(value:unknown,w:EditWrite):EditProof|null {
 const r=obj(value);if(!r||r.actorUserId!==w.actorUserId||r.targetId!==w.targetId||!version(r.version))return null;
 if(w.action==='read'){
  if(r.kind!=='detail'||!exact(r,'actorUserId,item,kind,pendingPhoto,targetId,version')||typeof r.pendingPhoto!=='boolean')return null;
  const s=adminUserListStatement(w.actorUserId,{query:'',filter:'all',page:1});const item=obj(r.item),p=obj(item?.presentation);if(p?.id!==w.targetId)return null;
  const active=p.status==='active'?1:0;
  const parsed=parseAdminUserListSnapshot({kind:'page',actor:{userId:w.actorUserId,role:'administrator',status:'active',membership:true},request:{normalizedQuery:'',filter:'all',requestedPage:1},page:{items:[r.item],counts:{all:1,active,disabled:1-active},total:1,totalPages:1,currentPage:1,pageSize:10,start:1,end:1}},s);
  return parsed?.kind==='page'?{kind:'detail',detail:Object.freeze({item:parsed.page.items[0],version:r.version,pendingPhoto:r.pendingPhoto})}:null;
 }
 if(!exact(r,'actorUserId,changed,kind,operationId,profileId,targetId,version')||r.operationId!==w.operationId||!invitationUuid(r.profileId)||typeof r.changed!=='boolean'
  ||!['confirmed','no-change'].includes(r.kind as string)||(r.kind==='confirmed')!==r.changed||r.version<w.expectedVersion!||r.changed&&r.version<=w.expectedVersion!||!r.changed&&r.version!==w.expectedVersion!||w.expectedProfileId!==undefined&&r.profileId!==w.expectedProfileId)return null;
 if(w.action==='photo-reserve'&&r.kind!=='confirmed')return null;
 return {kind:r.kind as 'confirmed'|'no-change',version:r.version,changed:r.changed,profileId:r.profileId};
}
interface EditInput {readonly action:'read'|'save'|'remove-photo'|'replace-photo';readonly targetId:string;readonly expectedVersion?:number;readonly patch?:EditPatch;readonly photo?:File|null}
function input(raw:unknown):EditInput|null {
 const r=obj(raw);if(!r||!editTarget(r.targetId))return null;
 if(r.action==='read'&&exact(r,'action,targetId'))return Object.freeze({...r}) as unknown as EditInput;
 if(!version(r.expectedVersion))return null;
 if(r.action==='remove-photo'&&exact(r,'action,expectedVersion,targetId'))return Object.freeze({...r}) as unknown as EditInput;
 if(r.action==='replace-photo'&&exact(r,'action,expectedVersion,photo,targetId')&&r.photo instanceof File)return Object.freeze({...r}) as unknown as EditInput;
 if(r.action!=='save'||Object.keys(r).some(k=>!['action','targetId','expectedVersion','patch','photo'].includes(k))||!('patch'in r||'photo'in r))return null;
 if('photo'in r&&r.photo!==null&&!(r.photo instanceof File))return null;
 const p='patch'in r?obj(r.patch):{};if(!p||Object.keys(p).some(k=>!['firstName','lastName','role','roleConfirmed'].includes(k)))return null;
 if(('firstName'in p&&typeof p.firstName!=='string')||('lastName'in p&&typeof p.lastName!=='string')||('role'in p&&!['student','administrator'].includes(p.role as string))||('role'in p?p.roleConfirmed!==true:'roleConfirmed'in p))return null;
 if('firstName'in p||'lastName'in p){const f=adaptUserRegistration({firstName:typeof p.firstName==='string'?p.firstName:'X',lastName:typeof p.lastName==='string'?p.lastName:'',email:'validation@example.invalid',role:'student'});if(Object.keys(f.errors).length)return null;}
 return Object.freeze({...r,patch:Object.freeze({...p,...('firstName'in p?{firstName:(p.firstName as string).trim()}:{}),...('lastName'in p?{lastName:(p.lastName as string).trim()}: {})})}) as unknown as EditInput;
}
/** RN-10/RN-11: one save action; PostgreSQL stage precedes photo, never a
 * distributed transaction. No binding, email/lifecycle mutation or retry. */
export function createAdminUserEdit(deps?:AdminUserEditDependencies){return Object.freeze({async execute(headers:HeaderFields,raw:unknown,signal?:AbortSignal):Promise<AdminUserEditResult>{
 const i=input(raw);if(!i)return {kind:'invalid-data'};if(!deps||signal?.aborted||!version(deps.deadlineMs))return {kind:'unavailable'};
 const combined=i.action==='save'&&'photo'in i;
 const c=new AbortController(),started=performance.now();let timer:ReturnType<typeof setTimeout>|undefined,sent=false,stored=false,operationId='',photoSent=false;
 let reservation:EditPhotoEvidence['reservation']='not-started',storage:EditPhotoEvidence['storage']='not-started',finalization:EditPhotoEvidence['finalization']='not-started',refusal:EditFailure|undefined;
 const evidence=():EditPhotoEvidence=>Object.freeze({reservation,storage,finalization,...(refusal?{refusal}:{}),reservationPending:reservation==='indeterminate'?'possible':reservation!=='confirmed'?'none':finalization==='indeterminate'?'possible':finalization==='confirmed'&&storage!=='indeterminate'?'none':'confirmed'});
 let registration:EditSaveStages['registration']={kind:'skipped'},photo:EditSaveStages['photo']={kind:'not-started'};
 const consolidated=(kind:EditCombinedResult['kind'],reconciliationRequired=false,previousReference:EditCombinedResult['previousReference']='not-asserted'):EditCombinedResult=>Object.freeze({kind,operationId,stages:Object.freeze({registration:Object.freeze({...registration}),photo:Object.freeze({...photo,evidence:evidence()})}),reconciliationRequired,previousReference});
 const stop=():AdminUserEditResult=>{
  if(combined){
   // F02: a recognized no-op and no photo write prove no requested data effect.
   if(registration.kind==='no-change'&&!photoSent)return consolidated('unavailable',false);
   if(photoSent)photo={kind:stored?'stored-unassociated':'indeterminate'};
   else if(sent&&registration.kind==='skipped')registration={kind:'indeterminate'};
   const changed=registration.kind==='confirmed';
   return consolidated(changed?(photoSent?'partial-indeterminate':'partial'):sent?(stored?'stored-unassociated':'indeterminate'):'unavailable',sent);
  }
  return sent?{kind:stored?'stored-unassociated':'indeterminate',operationId,previousReference:'not-asserted',reconciliationRequired:true,evidence:evidence()}:{kind:'unavailable'};
 };
 const cancel=()=>c.abort();signal?.addEventListener('abort',cancel,{once:true});
 try{
  const fields=Object.freeze([...headers].map(([k,v])=>Object.freeze([k,v] as const)));
  const guard=()=>{if(c.signal.aborted||performance.now()-started>=deps.deadlineMs)throw Error('Stopped');};
  const call=async(w:EditWrite):Promise<EditProof|{kind:EditFailure}|{kind:'indeterminate'}>=>{guard();if(w.action!=='read'){sent=true;if(w.action!=='save')photoSent=true;}const r=await deps.persist(Object.freeze(w),c.signal);guard();if(r.kind==='rejected')return {kind:r.reason};if(r.kind!=='committed')return {kind:r.kind};const proof=parseAdminUserEditProof(r.value,w);return proof??{kind:w.action==='read'?'unavailable':'indeterminate'};};
  const authorize=async(expectedActor?:string)=>{const auth=await deps.currentAccount.query(fields,c.signal);guard();if(auth.kind!=='current')return {kind:auth.kind==='unavailable'?'unavailable':'unauthorized'} as const;
   const actor=parseCurrentAccount({account:auth.account},expectedActor??auth.account?.userId);return actor?.role==='administrator'?{kind:'actor',userId:actor.userId} as const:{kind:'unauthorized'} as const;};
  const work=async():Promise<AdminUserEditResult>=>{
   const actor=await authorize();if(actor.kind!=='actor')return actor;
   const base={targetId:i.targetId,actorUserId:actor.userId};
   if(i.action==='read'){
    const r=await call({...base,action:'read'});if(r.kind!=='detail')return r.kind==='indeterminate'?{kind:'unavailable'}:r;
    const final=await authorize(actor.userId);return final.kind==='actor'?r:final;
   }
   // Validate ALL requested fields/bytes and compose names against the authorized
   // current profile before the first write. No silent fallback for invalid photo.
   const file=i.action==='replace-photo'?i.photo:i.action==='save'?i.photo:undefined;
   const validated=file instanceof File?await validatePersistentPhoto(file):null;guard();if(file instanceof File&&!validated)return {kind:'invalid-data'};
   const inspected=await call({...base,action:'read'});if(inspected.kind!=='detail')return inspected.kind==='indeterminate'?{kind:'unavailable'}:inspected;
   const before=inspected.detail,item=before.item,p=item.presentation;
   if(before.version!==i.expectedVersion)return {kind:'conflict'};
   if(before.pendingPhoto)return {kind:'conflict'};
   if(!['active','disabled','pending_invitation'].includes(p.status))return {kind:'not-eligible'};
   const patch=i.patch??{};
   if(patch.role!==undefined&&patch.role!==p.role){if(p.status!=='active')return {kind:'not-eligible'};if(base.targetId==='account:'+actor.userId)return {kind:'unauthorized'};}
   if(patch.firstName!==undefined||patch.lastName!==undefined){
    if(!item.namesComplete&&(patch.firstName===undefined||patch.lastName===undefined))return {kind:'not-eligible'};
    const names=adaptUserRegistration({firstName:patch.firstName??p.firstName!,lastName:patch.lastName??p.lastName!,email:p.email,role:p.role});if(Object.keys(names.errors).length)return {kind:'invalid-data'};
   }
   operationId=deps.newOperationId();if(!invitationUuid(operationId))return {kind:'unavailable'};
   const context={...base,operationId,expectedProfileId:item.profileId};
   let expectedVersion=before.version;
   const wantsPhoto=i.action!=='save'||combined;
   const hasPatch=Object.keys(patch).length>0;
   const requestedPhoto:RequestedEditPhoto|undefined=wantsPhoto?(validated?{kind:'replace',mediaType:validated.mediaType,size:validated.size,sha256:validated.sha256}:{kind:'remove'}):undefined;
   let continuation:EditContinuation|undefined;
   if(i.action==='save'&&(hasPatch||!wantsPhoto)){
    const result=await call({...context,action:'save',expectedVersion,patch,...(combined?{requestedPhoto}: {})});
    if(result.kind!=='confirmed'&&result.kind!=='no-change'){
     if(combined){registration={kind:result.kind==='detail'?'unavailable':result.kind};return consolidated(result.kind==='detail'?'unavailable':result.kind,result.kind==='indeterminate');}
     return result.kind==='indeterminate'?stop():result;
    }
    registration={kind:result.kind,version:result.version};expectedVersion=result.version;
    if(!wantsPhoto)return result;
    continuation=Object.freeze({saveOperationId:operationId,profileId:item.profileId,version:result.version});
   }
   const photoFailure=(kind:EditFailure|'indeterminate'|'stored-unassociated'|'photo-failed'|'photo-uncertain',reconciliation=false,previousReference:'preserved'|'not-asserted'='not-asserted'):AdminUserEditResult=>{
    photo={kind,evidence:evidence()};if(combined)return consolidated(registration.kind==='confirmed'?(kind==='indeterminate'||kind==='stored-unassociated'||kind==='photo-uncertain'?'partial-indeterminate':'partial'):kind,reconciliation,previousReference);
    return ['stored-unassociated','photo-failed','photo-uncertain','indeterminate'].includes(kind)?{kind:kind as 'indeterminate'|'stored-unassociated'|'photo-failed'|'photo-uncertain',operationId,previousReference,reconciliationRequired:true,evidence:evidence()}:{kind:kind as EditFailure};
   };
   // Same subject + current session/DB authority, then exact expected token. A new
   // version/state is conflict, NEVER an opportunity to refresh and overwrite.
   const final=await authorize(actor.userId);if(final.kind!=='actor')return photoFailure(final.kind);
   const fresh=await call({...base,action:'read'});
   if(fresh.kind!=='detail')return photoFailure(fresh.kind==='inconsistent'?'conflict':fresh.kind==='indeterminate'||fresh.kind==='confirmed'||fresh.kind==='no-change'?'unavailable':fresh.kind);
   const expectedRole=registration.kind==='confirmed'&&patch.role!==undefined?patch.role:p.role;
   if(fresh.detail.version!==expectedVersion||fresh.detail.item.profileId!==item.profileId||fresh.detail.item.presentation.status!==p.status||fresh.detail.item.presentation.role!==expectedRole||fresh.detail.item.presentation.email!==p.email)return photoFailure('conflict');
   const phase={...context,expectedVersion,...(continuation?{continuation}: {})};
   if(!validated){
    finalization='indeterminate';const removed=await call({...phase,action:'remove-photo'});
    if(removed.kind!=='confirmed'&&removed.kind!=='no-change'){if(removed.kind==='indeterminate')return stop();finalization='rejected';refusal=removed.kind==='detail'?'unavailable':removed.kind;return photoFailure(refusal);}
    finalization='confirmed';photo={kind:removed.kind,version:removed.version,evidence:evidence()};return combined?consolidated(registration.kind==='confirmed'||removed.kind==='confirmed'?'confirmed':'no-change'):removed;
   }
   const binding:PhotoBinding=Object.freeze({operationId,profileId:item.profileId,expectedVersion,objectKey:photoObjectKey(item.profileId,operationId,validated.mediaType),mediaType:validated.mediaType,size:validated.size,sha256:validated.sha256});
   reservation='indeterminate';const reserved=await call({...phase,action:'photo-reserve',binding});if(reserved.kind!=='confirmed'){
    if(reserved.kind==='indeterminate')return stop();reservation='rejected';return photoFailure(reserved.kind==='detail'||reserved.kind==='no-change'?'unavailable':reserved.kind);
   }
   reservation='confirmed';
   let outcome:'stored'|'failed'|'uncertain'='uncertain';
   storage='indeterminate';try{const ack=obj(await deps.storage.put(binding,validated.bytes,c.signal));guard();const echoed=obj(ack?.binding);if(ack&&exact(ack,'binding,kind')&&echoed&&Object.keys(echoed).length===Object.keys(binding).length&&Object.entries(binding).every(([k,v])=>echoed[k]===v)){
    if(ack.kind==='stored'){stored=true;storage='stored';outcome='stored';}else if(ack.kind==='failed-no-effect'){storage='failed-no-effect';outcome='failed';}
   }}catch{guard();}
   finalization='indeterminate';const finished=await call({...phase,action:'photo-finish',expectedVersion:reserved.version,binding,outcome});
   if(finished.kind!=='confirmed'){
    // F01: a refusal here is evidence only about finalization. It cannot erase
    // a previously uncertain put, a known stored object or the pending reserve.
    if(finished.kind!=='indeterminate'){finalization='rejected';refusal=finished.kind==='detail'||finished.kind==='no-change'?'unavailable':finished.kind;}
    return photoFailure(storage==='stored'?'stored-unassociated':finalization==='indeterminate'?'indeterminate':storage==='indeterminate'?'photo-uncertain':'photo-failed',true);
   }
   finalization='confirmed';
   if(outcome==='stored'){photo={kind:'confirmed',version:finished.version,evidence:evidence()};return combined?consolidated('confirmed'):finished;}
   return photoFailure(outcome==='failed'?'photo-failed':'photo-uncertain',true,'preserved');
  };
  const timeout=new Promise<AdminUserEditResult>(resolve=>{c.signal.addEventListener('abort',()=>resolve(stop()),{once:true});timer=setTimeout(cancel,deps.deadlineMs);});
  return await Promise.race([work(),timeout]);
 }catch{return stop();}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);c.abort();}
}});}
