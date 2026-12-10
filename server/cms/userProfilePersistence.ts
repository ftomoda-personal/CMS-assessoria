import { createHash } from 'node:crypto';
import type { HeaderFields } from '../als/bearer.ts';
import type { createCurrentAccountService } from './currentAccount.ts';
import { parseCurrentAccount } from '../../src/features/accounts/currentAccount.ts';
import { validatePreviewPhoto, photoPreviewMaxBytes } from '../../src/features/student-registration/photo.ts';
import { invitationUuid } from './adminInvitationOrchestration.ts';

export type ProfilePhotoState='none'|'requested'|'confirmed'|'reconciliation-required';
export interface PhotoBinding {
 readonly operationId:string;readonly profileId:string;readonly expectedVersion:number;
 readonly objectKey:string;readonly mediaType:'image/png'|'image/jpeg';readonly size:number;readonly sha256:string;
}
export interface PrivatePhotoReference extends PhotoBinding {readonly container:'cms-profile-private'}
export interface CanonicalUserProfile {
 readonly profileId:string;readonly registrationId:string|null;readonly accountUserId:string|null;readonly version:number;
 readonly firstName:string|null;readonly lastName:string|null;readonly legacyDisplayName:string;readonly namesComplete:boolean;
 readonly photoState:ProfilePhotoState;readonly photo:PrivatePhotoReference|null;
}
export interface ProfileWrite {
 readonly action:'inspect'|'reserve'|'finish';readonly profileId:string;readonly actorUserId:string;
 readonly binding?:PhotoBinding;readonly outcome?:'stored'|'failed'|'uncertain';
}
export interface ProfileReceipt {
 readonly action:ProfileWrite['action'];readonly actorUserId:string;readonly profile:CanonicalUserProfile;
 readonly operation:Readonly<{binding:PhotoBinding;state:'processing'|'confirmed'|'failed'|'uncertain'}>|null;
}
export type ProfilePersistenceResult={readonly kind:'committed';readonly receipt:unknown}
 | {readonly kind:'rejected';readonly rollback:'confirmed';readonly reason:'unauthorized'|'conflict'|'not-found'|'unavailable'}
 | {readonly kind:'terminal-refusal';readonly rollback:'confirmed';readonly currentTransactionEffect:'none'}
  | {readonly kind:'uncertain'};
/** Private Storage-compatible boundary. No client, bucket, policies or credentials.
 * put is create-only for this exact server-owned key (no overwrite/upsert/retry).
 * stored must confirm actual ownership AND bytes/metadata at that key. Existence,
 * request acceptance or generated reference is not a stored acknowledgement.
 * failed proves terminal absence of external object/effect and no outstanding write. Anything else must remain uncertain.
 * There is deliberately no delete/compensation method.
 */
export interface PrivateProfileStorage {
 put(binding:Readonly<PhotoBinding>,bytes:Uint8Array,signal:AbortSignal):Promise<unknown>;
}
export interface ProfileDependencies {
 readonly currentAccount:Pick<ReturnType<typeof createCurrentAccountService>,'query'>;
 readonly persist:(write:ProfileWrite,signal:AbortSignal)=>Promise<ProfilePersistenceResult>;
 readonly storage:PrivateProfileStorage;readonly newOperationId:()=>string;readonly deadlineMs:number;
}
export type ProfilePhotoResult={readonly kind:'confirmed';readonly photo:PrivatePhotoReference}
 | {readonly kind:'absent'}
 | {readonly kind:'invalid-data'|'unauthorized'|'conflict'|'not-found'|'unavailable'}
 | {readonly kind:'failed'|'uncertain'|'stored-unassociated'|'reconciliation-required';readonly operationId:string;readonly preserveInput:true};
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const keys=(v:Record<string,unknown>,s:string)=>Object.keys(v).sort().join()===s;
export const photoObjectKey=(profileId:string,operationId:string,mediaType:PhotoBinding['mediaType'])=>`profiles/${profileId}/${operationId}.${mediaType==='image/png'?'png':'jpg'}`;
function binding(raw:unknown):PhotoBinding|null {
 const b=obj(raw);if(!b||!keys(b,'expectedVersion,mediaType,objectKey,operationId,profileId,sha256,size')||!invitationUuid(b.profileId)||!invitationUuid(b.operationId)
  ||!Number.isSafeInteger(b.expectedVersion)||(b.expectedVersion as number)<1||(b.mediaType!=='image/png'&&b.mediaType!=='image/jpeg')
  ||!Number.isSafeInteger(b.size)||(b.size as number)<1||(b.size as number)>photoPreviewMaxBytes||typeof b.sha256!=='string'||!(/^[0-9a-f]{64}$/).test(b.sha256)
  ||b.objectKey!==photoObjectKey(b.profileId,b.operationId,b.mediaType))return null;
 return Object.freeze({...b}) as unknown as PhotoBinding;
}
const sameBinding=(a:PhotoBinding,b:PhotoBinding)=>Object.entries(a).every(([k,v])=>(b as unknown as Record<string,unknown>)[k]===v);
/** Partial format/structure validation, NOT full decode/CRC/malware sanitization.
 * No new dimensions policy: only intrinsically invalid zero dimensions rejected.
 */
export async function validatePersistentPhoto(file:File):Promise<Readonly<{bytes:Uint8Array;mediaType:PhotoBinding['mediaType'];size:number;sha256:string}>|null>{
 if(await validatePreviewPhoto(file))return null;
 const bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length!==file.size)return null;
 if(file.type==='image/png') {
  if(bytes.length<45)return null;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),end=bytes.length-12;
  if(view.getUint32(8)!==13||String.fromCharCode(...bytes.slice(12,16))!=='IHDR'||view.getUint32(16)===0||view.getUint32(20)===0
   ||view.getUint32(end)!==0||String.fromCharCode(...bytes.slice(end+4,end+8))!=='IEND')return null;
  let offset=8,hasData=false;
  while(offset+12<=bytes.length){const length=view.getUint32(offset);if(length>bytes.length-offset-12)return null;
   const type=bytes.slice(offset+4,offset+8);if(!type.every(c=>c>=65&&c<=90||c>=97&&c<=122))return null;
   if(String.fromCharCode(...type)==='IDAT'&&length>0)hasData=true;offset+=length+12;}
  if(offset!==bytes.length||!hasData)return null;
 } else {
  if(bytes.length<8||bytes.at(-2)!==255||bytes.at(-1)!==217)return null;
  let offset=2,frame=false,scan=false;
  while(offset+4<=bytes.length-2){if(bytes[offset++]!==255)return null;while(bytes[offset]===255)offset++;
   const marker=bytes[offset++],length=bytes[offset]*256+bytes[offset+1];
   if(!((marker>=0xc0&&marker<=0xcf&&marker!==0xc8)||(marker>=0xda&&marker<=0xef)||marker===0xfe)||length<2||offset+length>bytes.length-2)return null;
   if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker)){
    if(length<11||bytes[offset+7]===0||length!==8+3*bytes[offset+7]||bytes[offset+3]*256+bytes[offset+4]===0||bytes[offset+5]*256+bytes[offset+6]===0)return null;frame=true;}
   if(marker===0xda){if(!frame||length<8||length!==6+2*bytes[offset+2]||bytes[offset+2]===0||offset+length>=bytes.length-2)return null;scan=true;break;}
   offset+=length;
  }
  if(!frame||!scan)return null;
 }
 return Object.freeze({bytes,mediaType:file.type as PhotoBinding['mediaType'],size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
export function parseProfileReceipt(raw:unknown,w:ProfileWrite):ProfileReceipt|null {
 const r=obj(raw),p=obj(r?.profile),op=obj(r?.operation);
 if(!r||!keys(r,'action,actorUserId,operation,profile')||r.action!==w.action||r.actorUserId!==w.actorUserId||!p
  ||!keys(p,'accountUserId,firstName,lastName,legacyDisplayName,namesComplete,photo,photoState,profileId,registrationId,version')
  ||p.profileId!==w.profileId||!invitationUuid(p.profileId)||(p.registrationId!==null&&!invitationUuid(p.registrationId))
  ||(p.accountUserId!==null&&!invitationUuid(p.accountUserId))||!Number.isSafeInteger(p.version)||(p.version as number)<1||typeof p.legacyDisplayName!=='string'
  ||typeof p.namesComplete!=='boolean'||(p.namesComplete?(typeof p.firstName!=='string'||!p.firstName.trim()||typeof p.lastName!=='string'):(p.firstName!==null||p.lastName!==null))
  ||!['none','requested','confirmed','reconciliation-required'].includes(p.photoState as string))return null;
 let ref:PrivatePhotoReference|null=null;
 if(p.photo!==null){const v=obj(p.photo);if(!v||v.container!=='cms-profile-private')return null;const {container:_,...rest}=v;const b=binding(rest);if(!b||b.profileId!==w.profileId)return null;ref=Object.freeze({...b,container:'cms-profile-private'});}
 if((p.photoState==='confirmed')!==(ref!==null))return null;
 let operation:ProfileReceipt['operation']=null;
 if(r.operation!==null){if(!op||!keys(op,'binding,state')||!['processing','confirmed','failed','uncertain'].includes(op.state as string))return null;
  const b=binding(op.binding);if(!b||b.profileId!==w.profileId)return null;operation=Object.freeze({binding:b,state:op.state as NonNullable<ProfileReceipt['operation']>['state']});}
 if(w.action!=='inspect'&&(!operation||!w.binding||!sameBinding(w.binding,operation.binding)))return null;
 if(w.action==='reserve'&&(operation?.state!=='processing'||p.version!==w.binding!.expectedVersion+1))return null;
 if(w.action==='finish'&&(operation?.state!==(w.outcome==='stored'?'confirmed':w.outcome)||p.photoState!==(w.outcome==='stored'?'confirmed':'reconciliation-required')))return null;
 if(ref&&(!operation||operation.state!=='confirmed'||!sameBinding(ref, {...operation.binding,container:'cms-profile-private'} as PhotoBinding)))return null;
 return Object.freeze({action:w.action,actorUserId:w.actorUserId,profile:Object.freeze({...p,photo:ref}) as unknown as CanonicalUserProfile,operation});
}
export function createUserProfilePersistence(deps?:ProfileDependencies) {
 return Object.freeze({async photo(headers:HeaderFields,input:unknown,signal?:AbortSignal):Promise<ProfilePhotoResult>{
  const i=obj(input);if(!i||!keys(i,'photo,profileId')||!invitationUuid(i.profileId)||(i.photo!==null&&!(i.photo instanceof File)))return {kind:'invalid-data'};
  const profileId=i.profileId,file=i.photo as File|null;
  if(!deps||signal?.aborted||!Number.isSafeInteger(deps.deadlineMs)||deps.deadlineMs<1||deps.deadlineMs>2_147_483_647)return {kind:'unavailable'};
  const c=new AbortController(),start=performance.now();let timer:ReturnType<typeof setTimeout>|undefined;let sent=false,stored=false,operationId='';
  const cancel=()=>c.abort(),stop=():ProfilePhotoResult=>sent?{kind:stored?'stored-unassociated':'uncertain',operationId,preserveInput:true}:{kind:'unavailable'};
  const current=()=>{if(c.signal.aborted||performance.now()-start>=deps.deadlineMs)throw Error('Stopped');};
  signal?.addEventListener('abort',cancel,{once:true});
  try {
   const timeout=new Promise<ProfilePhotoResult>(resolve=>{c.signal.addEventListener('abort',()=>resolve(stop()),{once:true});timer=setTimeout(cancel,deps.deadlineMs);});
   const work=async():Promise<ProfilePhotoResult>=>{
    const validated=file?await validatePersistentPhoto(file):null;current();if(file&&!validated)return {kind:'invalid-data'};
    const auth=await deps.currentAccount.query(headers,c.signal);current();if(auth.kind!=='current')return {kind:auth.kind==='unavailable'?'unavailable':'unauthorized'};
    const actor=parseCurrentAccount({account:auth.account},auth.account?.userId);if(!actor||actor.role!=='administrator')return {kind:'unauthorized'};
    const read:ProfileWrite=Object.freeze({action:'inspect',profileId,actorUserId:actor.userId});const raw=await deps.persist(read,c.signal);current();
    if(raw.kind==='terminal-refusal')return {kind:'conflict'};if(raw.kind==='rejected')return {kind:raw.reason};if(raw.kind!=='committed')return {kind:'unavailable'};
    const snapshot=parseProfileReceipt(raw.receipt,read);if(!snapshot)return {kind:'unavailable'};
    if(!file)return snapshot.profile.photoState==='none'?{kind:'absent'}:{kind:'reconciliation-required',operationId:snapshot.operation?.binding.operationId??'',preserveInput:true};
    if(snapshot.profile.photoState==='confirmed')return {kind:'conflict'};
    operationId=deps.newOperationId();if(!invitationUuid(operationId))return {kind:'unavailable'};
    const b:PhotoBinding=Object.freeze({operationId,profileId,expectedVersion:snapshot.profile.version,objectKey:photoObjectKey(profileId,operationId,validated!.mediaType),mediaType:validated!.mediaType,size:validated!.size,sha256:validated!.sha256});
    const reserve:ProfileWrite=Object.freeze({action:'reserve',profileId,actorUserId:actor.userId,binding:b});sent=true;
    const reserved=await deps.persist(reserve,c.signal);current();if(reserved.kind==='terminal-refusal')return {kind:'conflict'};if(reserved.kind==='rejected')return {kind:reserved.reason};
    if(reserved.kind!=='committed'||!parseProfileReceipt(reserved.receipt,reserve))return stop();
    let outcome:'stored'|'failed'|'uncertain'='uncertain';
    try {const response=obj(await deps.storage.put(b,validated!.bytes,c.signal));current();const echoed=binding(response?.binding);
     if(response&&keys(response,'binding,kind')&&echoed&&sameBinding(b,echoed)){
      if(response.kind==='stored'){outcome='stored';stored=true;}else if(response.kind==='failed-no-effect')outcome='failed';
     }
    }catch{current();}
    const finish:ProfileWrite=Object.freeze({action:'finish',profileId,actorUserId:actor.userId,binding:b,outcome});
    const saved=await deps.persist(finish,c.signal);current();if(saved.kind==='terminal-refusal')return {kind:stored?'stored-unassociated':outcome==='failed'?'reconciliation-required':'uncertain',operationId,preserveInput:true};if(saved.kind!=='committed')return stop();
    const confirmed=parseProfileReceipt(saved.receipt,finish);if(!confirmed)return stop();
    if(outcome==='stored'&&confirmed.profile.photo)return {kind:'confirmed',photo:confirmed.profile.photo};
    return {kind:outcome==='failed'?'failed':'uncertain',operationId,preserveInput:true};
   };
   return await Promise.race([work(),timeout]);
  }catch{return stop();}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);c.abort();}
 }});
}
/** PREPARATION only. Future mutations must reauthorize, CAS profile version and
 * exact old object, retain old reference until replacement commit, reconcile
 * uncertainty before cleanup, and never infer ownership from a public URL.
 */
export type FutureProfilePhotoMutation={readonly command:'replace';readonly profileId:string;readonly expectedVersion:number;readonly previous:PrivatePhotoReference;readonly replacement:File}
 |{readonly command:'remove';readonly profileId:string;readonly expectedVersion:number;readonly previous:PrivatePhotoReference};
/** Future resolver must verify authority and reload canonical state; IDs are not authorization. No implementation supplied. */
export interface PrivatePhotoAccess {resolve(headers:HeaderFields,reference:{readonly profileId:string;readonly expectedVersion:number},signal:AbortSignal):Promise<{kind:'authorized-bytes';bytes:Uint8Array;mediaType:PhotoBinding['mediaType']}|{kind:'unavailable'}>}
export type FutureAdministrativeProfile={readonly profile:CanonicalUserProfile;readonly entity:{kind:'intent';registrationId:string}|{kind:'account';userId:string}|{kind:'incomplete-historical';profileId:string}};
/** PREPARATION ONLY: observation must come from an authorized, complete private
 * Storage ownership/content check. A matching objectKey alone is insufficient.
 * Any future apply must reauthorize and compare CURRENT profile version/entity,
 * not blindly replay an old reservation after linking or other changes.
 */
export interface FuturePhotoReconciliation {
 readonly profileId:string;readonly operationId:string;readonly expectedCurrentVersion:number;
 readonly binding:PhotoBinding;
 readonly observation:'stored-owned-content-verified'|'proven-no-effect'|'inconclusive';
}
export interface FutureProfileNameMutation {
 readonly profileId:string;readonly expectedVersion:number;readonly firstName:string;readonly lastName:string;
 // Future private command must validate existing form rules and update any
 // accounts.display_name compatibility projection atomically; no second profile.
}
