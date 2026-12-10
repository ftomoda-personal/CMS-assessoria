import { classifyCycleEmailSnapshot } from './registrationCycle.ts';
import type { HeaderFields } from '../als/bearer.ts';
import type { createCurrentAccountService } from './currentAccount.ts';
import { parseCurrentAccount } from '../../src/features/accounts/currentAccount.ts';
import { invitationUuid } from './adminInvitationOrchestration.ts';
import { editTarget } from './adminUserEdit.ts';
import { registrationEmailKey } from './adminUserRegistration.ts';
export const USER_LIFECYCLE_SQL='SELECT cms_private.coordinate_user_lifecycle($1::jsonb) AS result';
export type LifecycleFailure='invalid-data'|'unauthorized'|'not-found'|'not-eligible'|'conflict'|'inconsistent'|'reconciliation-required'|'unavailable';
export type LifecycleWrite=Readonly<{action:'delete'|'cancel'|'reactivate';actorUserId:string;targetId:string;profileId:string;expectedVersion:number;confirmed:true;operationId:string}>|Readonly<{action:'assess-email';actorUserId:string;emailKey:string}>;
export type LifecycleProof={readonly kind:'terminal';readonly state:'deleted'|'cancelled';readonly version:number;readonly operationId:string;readonly externalReconciliationRequired:boolean}
 |{readonly kind:'admission-blocked';readonly reason:'fresh-authentication-not-qualified';readonly version:number;readonly operationId:string}
 |{readonly kind:'email-assessment';readonly state:'nonterminal'|'terminal'|'auth-unreconciled'|'inconsistent'|'unreserved';readonly reuse:'blocked';readonly reason:'identity-and-cycle-contract-not-qualified'};
export type LifecyclePersistence={readonly kind:'committed';readonly value:unknown}|{readonly kind:'rejected';readonly reason:LifecycleFailure;readonly rollback:'confirmed'}|{readonly kind:'indeterminate'|'unavailable'};
export type LifecycleResult=LifecycleProof|{readonly kind:LifecycleFailure}|{readonly kind:'indeterminate';readonly operationId:string};
/** Synthetic reconciliation shape only; never accepted as authority by execute,
 * registration, activation or SQL. Different UUIDs alone do not prove identity. */
export interface SyntheticLifecycleReconciliation {readonly kind:'synthetic-only';readonly historicalProfileId:string;readonly candidateRegistrationId:string;readonly candidateAuthUserId:string;readonly identityEvidence:'not-qualified'}
export interface LifecycleDependencies {readonly currentAccount:Pick<ReturnType<typeof createCurrentAccountService>,'query'>;readonly persist:(w:LifecycleWrite,s:AbortSignal)=>Promise<LifecyclePersistence>;readonly newOperationId:()=>string;readonly deadlineMs:number}
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const exact=(v:Record<string,unknown>,s:string)=>Object.keys(v).sort().join()===s;
const ver=(v:unknown):v is number=>Number.isSafeInteger(v)&&(v as number)>0&&(v as number)<2147483647;
export function validLifecycleWriteContext(w:LifecycleWrite):boolean {
 if(!invitationUuid(w.actorUserId))return false;
 return w.action==='assess-email'?typeof w.emailKey==='string'&&w.emailKey.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(w.emailKey)
 :['delete','cancel','reactivate'].includes(w.action)&&invitationUuid(w.operationId)&&invitationUuid(w.profileId)&&editTarget(w.targetId)&&ver(w.expectedVersion)&&w.confirmed===true;
}
export function parseLifecycleProof(value:unknown,w:LifecycleWrite):LifecycleProof|null {
 const r=obj(value);if(!r||r.actorUserId!==w.actorUserId)return null;
 if(w.action==='assess-email')return exact(r,'actorUserId,assessment,kind,reason,reuse,state')&&classifyCycleEmailSnapshot(r.assessment,w.emailKey)===r.state&&r.kind==='email-assessment'&&['nonterminal','terminal','auth-unreconciled','inconsistent','unreserved'].includes(r.state as string)&&r.reuse==='blocked'&&r.reason==='identity-and-cycle-contract-not-qualified'?{kind:r.kind,state:r.state as Extract<LifecycleProof,{kind:'email-assessment'}>['state'],reuse:r.reuse,reason:r.reason}:null;
 if(r.operationId!==w.operationId||r.targetId!==w.targetId||r.profileId!==w.profileId||!ver(r.version))return null;
 if(w.action==='reactivate')return exact(r,'actorUserId,kind,operationId,profileId,reason,targetId,version')&&r.kind==='admission-blocked'&&r.reason==='fresh-authentication-not-qualified'&&r.version===w.expectedVersion?{kind:r.kind,reason:r.reason,version:r.version,operationId:w.operationId}:null;
 return exact(r,'actorUserId,externalReconciliationRequired,kind,operationId,profileId,state,targetId,version')&&r.kind==='terminal'&&r.state===(w.action==='delete'?'deleted':'cancelled')&&r.version===w.expectedVersion+1&&typeof r.externalReconciliationRequired==='boolean'&&!(w.action==='delete'&&r.externalReconciliationRequired)?{kind:r.kind,state:r.state as 'deleted'|'cancelled',version:r.version,operationId:w.operationId,externalReconciliationRequired:r.externalReconciliationRequired}:null;
}
function input(v:unknown){const r=obj(v);if(!r)return null;
 if(r.action==='assess-email'&&exact(r,'action,email')&&typeof r.email==='string'&&r.email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email))return Object.freeze({action:'assess-email' as const,emailKey:registrationEmailKey(r.email)});
 if(!['delete','cancel','reactivate'].includes(r.action as string)||!exact(r,'action,confirmed,expectedVersion,profileId,targetId')||r.confirmed!==true||!ver(r.expectedVersion)||!invitationUuid(r.profileId)||!editTarget(r.targetId))return null;
 return Object.freeze({action:r.action as 'delete'|'cancel'|'reactivate',confirmed:true as const,expectedVersion:r.expectedVersion,profileId:r.profileId,targetId:r.targetId});
}
/** Inert source-only boundary. No Auth/Storage mutation, retry or default binding.
 * Reactivation records a blocked preparation; it NEVER sets active/membership. */
export function createAdminUserLifecycle(deps?:LifecycleDependencies){return Object.freeze({async execute(headers:HeaderFields,raw:unknown,signal?:AbortSignal):Promise<LifecycleResult>{
 const i=input(raw);if(!i)return {kind:'invalid-data'};if(!deps||signal?.aborted||!ver(deps.deadlineMs))return {kind:'unavailable'};
 const c=new AbortController(),start=performance.now();let timer:ReturnType<typeof setTimeout>|undefined,dispatched=false,operationId='';
 const stopped=():LifecycleResult=>dispatched&&i.action!=='assess-email'?{kind:'indeterminate',operationId}:{kind:'unavailable'};const cancel=()=>c.abort();signal?.addEventListener('abort',cancel,{once:true});
 try{const fields=Object.freeze([...headers].map(([k,v])=>Object.freeze([k,v] as const)));const guard=()=>{if(c.signal.aborted||performance.now()-start>=deps.deadlineMs)throw Error('Stopped');};
 const work=async():Promise<LifecycleResult>=>{const auth=await deps.currentAccount.query(fields,c.signal);guard();if(auth.kind!=='current')return {kind:auth.kind==='unavailable'?'unavailable':'unauthorized'};
 const actor=parseCurrentAccount({account:auth.account},auth.account?.userId);if(!actor||actor.role!=='administrator')return {kind:'unauthorized'};
 if(i.action!=='assess-email'&&i.targetId==='account:'+actor.userId)return {kind:'unauthorized'};
 if(i.action!=='assess-email'){operationId=deps.newOperationId();if(!invitationUuid(operationId))return {kind:'unavailable'};}
 const w:LifecycleWrite=Object.freeze(i.action==='assess-email'?{...i,actorUserId:actor.userId}:{...i,actorUserId:actor.userId,operationId});dispatched=true;
 const r=await deps.persist(w,c.signal);guard();if(r.kind==='rejected')return {kind:r.reason};if(r.kind!=='committed')return r.kind==='unavailable'?{kind:'unavailable'}:stopped();
 const proof=parseLifecycleProof(r.value,w);if(!proof)return stopped();
 if(i.action==='assess-email'){const final=await deps.currentAccount.query(fields,c.signal);guard();if(final.kind!=='current'||!parseCurrentAccount({account:final.account},actor.userId)||final.account.role!=='administrator')return {kind:'unauthorized'};}
 return proof;};const timeout=new Promise<LifecycleResult>(resolve=>{c.signal.addEventListener('abort',()=>resolve(stopped()),{once:true});timer=setTimeout(cancel,deps.deadlineMs);});return await Promise.race([work(),timeout]);
 }catch{return stopped();}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);c.abort();}
}});}
