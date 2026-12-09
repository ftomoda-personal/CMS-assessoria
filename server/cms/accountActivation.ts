import type { HeaderFields } from '../als/bearer.ts';
import type { createCurrentAccountService } from './currentAccount.ts';
import { parseCurrentAccount } from '../../src/features/accounts/currentAccount.ts';
import type { AccountRole, AccountStatus } from '../../src/features/accounts/domain.ts';
import { invitationUuid, parseInvitationReceipt } from './adminInvitationOrchestration.ts';
import type { InvitationRegistration, InvitationAttempt } from './adminInvitationOrchestration.ts';

export interface AccountRegistrationLink {
  readonly authUserId:string; readonly accountUserId:string|null;
  readonly originAttemptId:string; readonly originVersion:number;
}
export interface ActivationSnapshot {
  readonly registration:InvitationRegistration; readonly current:InvitationAttempt|null;
  readonly link:AccountRegistrationLink|null;
  readonly account:Readonly<{userId:string;role:AccountRole;status:AccountStatus}>|null;
  readonly membership:boolean;
}
/** INTERNAL evidence policy result, not Supabase fields, SDK events or client data.
 * Stable evidenceId is a reviewed private consumption key, not a secret/link/token.
 * complete must prove the initial invitation AND its password-setting step for the
 * CURRENT attempt/identity, distinguish reset/login, and prove no expiration or
 * substitution. No default verifier or public proof constructor is provided.
 */
export interface ActivationEvidence {
  readonly kind:'identity-provenance'|'initial-invitation-completed';
  readonly evidenceId:string; readonly registrationId:string; readonly attemptId:string;
  readonly version:number; readonly authUserId:string; readonly email:string;
  readonly intendedRole:AccountRole; readonly passwordStep:'not-applicable'|'completed';
}
export interface ActivationWrite {
  readonly action:'inspect'|'link'|'activate'; readonly registrationId:string;
  readonly actorUserId:string|null; readonly evidence?:ActivationEvidence;
}
export type ActivationPersistenceResult = {readonly kind:'committed';readonly value:unknown}
 | {readonly kind:'rejected';readonly rollback:'confirmed';readonly reason:'unauthorized'|'conflict'|'not-found'|'unavailable'}
 | {readonly kind:'uncertain'};
export interface ActivationDependencies {
  readonly currentAccount:Pick<ReturnType<typeof createCurrentAccountService>,'query'>;
  readonly persist:(write:ActivationWrite,signal:AbortSignal)=>Promise<ActivationPersistenceResult>;
  /** Trusted policy only, synthetic here. Request context/proof comes from reviewed
   * server composition, NEVER execute's input. A UUID/email/session/password-reset
   * event alone cannot establish either kind. Auth contracts remain unqualified.
   */
  readonly verify:(purpose:'link'|'complete',snapshot:ActivationSnapshot,signal:AbortSignal)=>Promise<unknown>;
  readonly deadlineMs:number;
}
export interface ActivationReceipt {
  readonly action:'link'|'activate';readonly evidenceId:string;readonly registrationId:string;
  readonly attemptId:string;readonly version:number;readonly authUserId:string;readonly intendedRole:AccountRole;
  readonly status:'pending_invitation'|'active';readonly membership:boolean;
  readonly profileComplete:false;readonly photoPersisted:false;
}
export type ActivationResult = {readonly kind:'confirmed';readonly receipt:ActivationReceipt}
 | {readonly kind:'invalid-data'|'unauthorized'|'conflict'|'not-found'|'unavailable'|'evidence-required'}
 | {readonly kind:'uncertain';readonly registrationId:string;readonly evidenceId:string};
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null;
const keys=(x:Record<string,unknown>,names:string)=>Object.keys(x).sort().join()===names;
export function parseActivationSnapshot(raw:unknown,registrationId:string):ActivationSnapshot|null {
  const r=obj(raw),reg=obj(r?.registration),link=obj(r?.link),a=obj(r?.account);
  if(!r||!keys(r,'account,current,link,membership,registration')||!reg||reg.registrationId!==registrationId||typeof r.membership!=='boolean')return null;
  // Reuse the invitation SHAPE validator. Origin UUID here is only metadata for
  // that validator's envelope; it is NOT used as actor authority or a DB command.
  const invitation=parseInvitationReceipt({action:'inspect',actorUserId:reg.originActorUserId,registration:reg,current:r.current},
    {action:'inspect',registrationId,actorUserId:reg.originActorUserId as string});
  if(!invitation)return null;
  if(r.link!==null&&(!link||!keys(link,'accountUserId,authUserId,originAttemptId,originVersion')||!invitationUuid(link.authUserId)
    ||(link.accountUserId!==null&&link.accountUserId!==link.authUserId)||!invitationUuid(link.originAttemptId)
    ||!Number.isSafeInteger(link.originVersion)||(link.originVersion as number)<1))return null;
  if(r.account!==null&&(!a||!keys(a,'role,status,userId')||!invitationUuid(a.userId)||(a.role!=='student'&&a.role!=='administrator')
    ||!['pending_invitation','active','disabled'].includes(a.status as string)))return null;
  if(a&&(!link||a.userId!==link.accountUserId)||!a&&link?.accountUserId!=null)return null;
  return Object.freeze({registration:invitation.registration,current:invitation.current,link:link?Object.freeze({...link}):null,
    account:a?Object.freeze({...a}):null,membership:r.membership}) as ActivationSnapshot;
}
function evidenceFor(raw:unknown,s:ActivationSnapshot,purpose:'link'|'complete'):ActivationEvidence|null {
  const e=obj(raw),a=s.current;
  if(!e||!a||!keys(e,'attemptId,authUserId,email,evidenceId,intendedRole,kind,passwordStep,registrationId,version')
    ||e.kind!==(purpose==='link'?'identity-provenance':'initial-invitation-completed')
    ||e.passwordStep!==(purpose==='link'?'not-applicable':'completed')||!invitationUuid(e.evidenceId)
    ||e.registrationId!==s.registration.registrationId||e.attemptId!==a.attemptId||e.version!==a.version
    ||e.authUserId!==a.authUserId||!invitationUuid(e.authUserId)||e.email!==s.registration.email||e.intendedRole!==s.registration.intendedRole)return null;
  return Object.freeze({...e}) as unknown as ActivationEvidence;
}
export function parseActivationReceipt(raw:unknown,w:ActivationWrite):ActivationReceipt|null {
  const r=obj(raw),e=w.evidence;
  if(!r||!e||!keys(r,'action,attemptId,authUserId,evidenceId,intendedRole,membership,photoPersisted,profileComplete,registrationId,status,version')
    ||r.action!==w.action||r.evidenceId!==e.evidenceId||r.registrationId!==e.registrationId||r.attemptId!==e.attemptId
    ||r.version!==e.version||r.authUserId!==e.authUserId||r.intendedRole!==e.intendedRole
    ||r.status!==(w.action==='link'?'pending_invitation':'active')||r.membership!==(w.action==='activate'&&e.intendedRole==='administrator')
    ||r.profileComplete!==false||r.photoPersisted!==false)return null;
  return Object.freeze({...r}) as unknown as ActivationReceipt;
}
/** Contained commands only. complete is automatic after trusted completion,
 * without a new administrator approval; it is NOT an authentication alternative.
 * Normal access still goes through currentAccount/guards. No binding/defaults.
 */
export function createAccountActivation(deps?:ActivationDependencies) {
  async function run(purpose:'link'|'complete',headers:HeaderFields,input:unknown,signal?:AbortSignal):Promise<ActivationResult>{
    const i=obj(input);if(!i||!keys(i,'registrationId')||!invitationUuid(i.registrationId))return {kind:'invalid-data'};
    const registrationId=i.registrationId;
    if(!deps||signal?.aborted||!Number.isSafeInteger(deps.deadlineMs)||deps.deadlineMs<1||deps.deadlineMs>2_147_483_647)return {kind:'unavailable'};
    const c=new AbortController(),started=performance.now();let timer:ReturnType<typeof setTimeout>|undefined;let sent=false,evidenceId='';
    const cancel=()=>c.abort(),stop=():ActivationResult=>sent?{kind:'uncertain',registrationId,evidenceId}:{kind:'unavailable'};
    const current=()=>{if(c.signal.aborted||performance.now()-started>=deps.deadlineMs)throw Error('Stopped');};
    signal?.addEventListener('abort',cancel,{once:true});
    try {
      const timeout=new Promise<ActivationResult>(resolve=>{c.signal.addEventListener('abort',()=>resolve(stop()),{once:true});timer=setTimeout(cancel,deps.deadlineMs);});
      const work=async():Promise<ActivationResult>=>{
        let actorUserId:string|null=null;
        if(purpose==='link') {
          const authority=await deps.currentAccount.query(headers,c.signal);current();
          if(authority.kind!=='current')return {kind:authority.kind==='unavailable'?'unavailable':'unauthorized'};
          const actor=parseCurrentAccount({account:authority.account},authority.account?.userId);
          if(!actor||actor.role!=='administrator')return {kind:'unauthorized'};actorUserId=actor.userId;
        }
        const inspect:ActivationWrite=Object.freeze({action:'inspect',registrationId,actorUserId});
        const read=await deps.persist(inspect,c.signal);current();
        if(read.kind==='rejected')return {kind:read.reason};if(read.kind!=='committed')return {kind:'unavailable'};
        const s=parseActivationSnapshot(read.value,registrationId);if(!s)return {kind:'unavailable'};
        if(s.current?.state!=='confirmed'||!s.current.authUserId)return {kind:'conflict'};
        if(s.account?.status==='disabled'||s.account&&s.account.role!==s.registration.intendedRole)return {kind:'conflict'};
        if(purpose==='link'&&s.account?.status==='active')return {kind:'conflict'};
        if(purpose==='complete'&&(!s.link||s.link.accountUserId!==s.current.authUserId||!s.account))return {kind:'conflict'};
        const evidence=evidenceFor(await deps.verify(purpose,s,c.signal),s,purpose);current();
        if(!evidence)return {kind:'evidence-required'};evidenceId=evidence.evidenceId;
        const w:ActivationWrite=Object.freeze({action:purpose==='link'?'link':'activate',registrationId,actorUserId,evidence});
        sent=true;const saved=await deps.persist(w,c.signal);current();
        if(saved.kind==='rejected')return {kind:saved.reason};if(saved.kind!=='committed')return stop();
        const receipt=parseActivationReceipt(saved.value,w);return receipt?{kind:'confirmed',receipt}:stop();
      };
      return await Promise.race([work(),timeout]);
    } catch{return stop();}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);c.abort();}
  }
  return Object.freeze({link:(headers:HeaderFields,input:unknown,signal?:AbortSignal)=>run('link',headers,input,signal),
    complete:(input:unknown,signal?:AbortSignal)=>run('complete',[],input,signal)});
}
