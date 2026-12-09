import type { HeaderFields } from '../als/bearer.ts';
import type { RegistrationResult } from './adminUserRegistration.ts';
import type { ProfilePhotoResult } from './userProfilePersistence.ts';
import type { createAdminUserRegistration } from './adminUserRegistration.ts';
import type { createUserProfilePersistence } from './userProfilePersistence.ts';
/** Inert private composition, not an operational binding. Names commit first;
 * an optional photo uses the canonical profile returned by that commit. Preserve
 * the distinct results: a photo failure does NOT undo a committed registration.
 * RN-09 permits orchestration after confirmed registration regardless of photo
 * failure/uncertainty. This decision is NOT authority, dispatch or mail delivery;
 * current authorization and all existing invitation controls must still pass.
 */
export interface ProfileRegistrationContinuation {
 readonly eligibility:'may-proceed'|'blocked';
 readonly reason:'registration-confirmed'|'registration-uncertain'|'registration-not-confirmed'|'authorization-required';
 readonly requiresCurrentAuthorization:true;readonly dispatch:'not-orchestrated';
 readonly reconciliation:Readonly<{registration:boolean;photo:boolean}>;
 readonly photoNotice:'none'|'photo-confirmed'|'photo-failed'|'photo-invalid'|'photo-review-required';
 readonly preservePhotoInput:boolean;
}
/** RN-09 decision only. Never promotes an uncertain registration or photo ACK to
 * success. It neither retries storage nor calls an invitation gateway. */
export function profileRegistrationContinuation(registration:RegistrationResult,photo:ProfilePhotoResult|null):ProfileRegistrationContinuation {
 const confirmed=registration.kind==='accepted';
 const denied=registration.kind==='unauthorized'||photo?.kind==='unauthorized';
 const uncertain=registration.kind==='uncertain';
 const notice:ProfileRegistrationContinuation['photoNotice']=!photo?(confirmed?'photo-review-required':'none'):photo.kind==='absent'?'none':photo.kind==='confirmed'?'photo-confirmed':photo.kind==='failed'?'photo-failed':photo.kind==='invalid-data'?'photo-invalid':'photo-review-required';
 return Object.freeze({eligibility:confirmed&&!denied?'may-proceed':'blocked',
  reason:denied?'authorization-required':uncertain?'registration-uncertain':confirmed?'registration-confirmed':'registration-not-confirmed',
  requiresCurrentAuthorization:true,dispatch:'not-orchestrated',
  reconciliation:Object.freeze({registration:uncertain,photo:notice==='photo-review-required'}),
  photoNotice:notice,preservePhotoInput:notice!=='none'&&notice!=='photo-confirmed'});
}
export function createRegistrationWithProfile(deps:{
 readonly registration:ReturnType<typeof createAdminUserRegistration>;
 readonly profiles:ReturnType<typeof createUserProfilePersistence>;
}) {
 return Object.freeze({async register(headers:HeaderFields,input:unknown,signal?:AbortSignal){
  const draft=input!==null&&typeof input==='object'&&!Array.isArray(input)?Object.freeze({...input as Record<string,unknown>}):input;
  const result=await deps.registration.register(headers,draft,signal);
  if(result.kind!=='accepted')return Object.freeze({registration:result,photo:null,invitation:'not-orchestrated' as const,continuation:profileRegistrationContinuation(result,null)});
  const photo=(draft as {photo?:File|null}).photo??null;
  let stored:Awaited<ReturnType<typeof deps.profiles.photo>>;
  try {stored=await deps.profiles.photo(headers,{profileId:result.profileId,photo},signal);}
  catch {stored={kind:'uncertain',operationId:'',preserveInput:true};}
  return Object.freeze({registration:result,photo:stored,invitation:'not-orchestrated' as const,continuation:profileRegistrationContinuation(result,stored)});
 }});
}
