import { randomUUID } from 'node:crypto';
import type { HeaderFields } from '../als/bearer.ts';
import type { createCurrentAccountService } from './currentAccount.ts';
import { parseCurrentAccount } from '../../src/features/accounts/currentAccount.ts';
import { invitationUuid } from './adminInvitationOrchestration.ts';
import { createInvitationChallenge, discardInvitationChallenge, challengeDigest, matchesChallenge, validChallengeScope, syntheticChallengeWasTaken } from './invitationChallenge.ts';
import type { ChallengeScope, EphemeralInvitationSecret } from './invitationChallenge.ts';
export interface ProvenanceSnapshot {
 readonly cycleId:string;readonly registrationId:string;readonly profileVersion:number;readonly intendedRole:'student'|'administrator';readonly subjectId:string|null;
 readonly terminal:boolean;readonly linked:boolean;readonly currentAttempt:null|Readonly<{attemptId:string;version:number;state:string;challengeState:string;digest:string;issuedAtMs:number;expiresAtMs:number}>;
}
export type SyntheticObservation=Readonly<{case:'absent'|'terminal-owned'|'unmanaged-qualified'|'owned-current'|'identity-only'|'created-by-attempt'|'verification'|'no-effect'|'indeterminate'|'divergent'|'nonterminal';subjectId:string|null;reference:string;observedAtMs:number;validUntilMs:number;effect:'confirmed'|'none'|'indeterminate'}>;
export type EvidencePurpose='inspect'|'dispatch'|'bind'|'verify'|'resolve';
export interface ObservationContext extends ChallengeScope {readonly subjectId:string|null;readonly purpose:EvidencePurpose}
declare const evidenceBrand:unique symbol;
export interface SyntheticIdentityEvidence {readonly [evidenceBrand]:true}
const proofs=new WeakMap<object,{context:ObservationContext;observation:SyntheticObservation;signal:AbortSignal}>();
const authorities=new WeakSet<object>();
export interface SyntheticIdentityAuthority {observe(context:ObservationContext,signal:AbortSignal,secret?:EphemeralInvitationSecret):Promise<SyntheticIdentityEvidence>}
/** Explicit synthetic-only trust boundary. Construct ONLY in trusted server/test
 * composition. No SDK/client/environment lookup, default binding or real Auth.
 * A raw SDK object, email match or client-provided object cannot become proof. */
export function createSyntheticIdentityAuthority(handler:(context:ObservationContext,signal:AbortSignal,secret?:EphemeralInvitationSecret)=>Promise<SyntheticObservation>):SyntheticIdentityAuthority {
 const references=new Set<string>();
 const authority=Object.freeze({async observe(context:ObservationContext,signal:AbortSignal,secret?:EphemeralInvitationSecret){
  const observation=Object.freeze({...await handler(Object.freeze({...context}),signal,secret)});
  if(!invitationUuid(observation.reference)||references.has(observation.reference))throw Error('Synthetic evidence reference reused');references.add(observation.reference);
  const proof=Object.freeze({}) as SyntheticIdentityEvidence;proofs.set(proof,{context:Object.freeze({...context}),observation,signal});return proof;
 }});authorities.add(authority);return authority;
}
export function consumeSyntheticEvidence(proof:unknown,context:ObservationContext,signal:AbortSignal,now:number):SyntheticObservation|null {
 if(!proof||typeof proof!=='object')return null;
 const e=proofs.get(proof);proofs.delete(proof);
 if(!e||e.signal!==signal||signal.aborted||JSON.stringify(e.context)!==JSON.stringify(context))return null;
 const o=e.observation;
 if(Object.keys(o).sort().join()!=='case,effect,observedAtMs,reference,subjectId,validUntilMs'
  ||!['absent','terminal-owned','unmanaged-qualified','owned-current','identity-only','created-by-attempt','verification','no-effect','indeterminate','divergent','nonterminal'].includes(o.case)
  ||!['confirmed','none','indeterminate'].includes(o.effect)||!invitationUuid(o.reference)||(o.subjectId!==null&&!invitationUuid(o.subjectId))
  ||!Number.isSafeInteger(now)||!Number.isSafeInteger(o.observedAtMs)||!Number.isSafeInteger(o.validUntilMs)
  ||o.observedAtMs>now||o.validUntilMs<=now||o.validUntilMs-o.observedAtMs>86400000||o.observedAtMs<0)return null;
 if((o.case==='absent'||o.case==='no-effect')&&(o.subjectId!==null||o.effect!=='none'))return null;
 if(['terminal-owned','unmanaged-qualified','owned-current','identity-only','created-by-attempt','verification'].includes(o.case)&&(o.subjectId===null||o.effect!=='confirmed'))return null;
 if(context.subjectId!==null&&o.subjectId!==context.subjectId&&!['no-effect','indeterminate'].includes(o.case))return null;
 return o;
}
export type ProvenanceCommand=Readonly<{action:'inspect'|'reserve'|'record'|'resolve'|'bind'|'verify'|'revoke';actorUserId:string;cycleId:string;operationId:string;
 expectedVersion?:number;attemptId?:string;version?:number;previousAttemptId?:string|null;digest?:string;issuedAtMs?:number;expiresAtMs?:number;observation?:SyntheticObservation;mode:'synthetic-only'}>;
export type ProvenancePersistence={readonly kind:'committed';readonly receipt:unknown}|{readonly kind:'refused';readonly reason:'unauthorized'|'conflict'|'terminal'|'not-found'|'unavailable';readonly rollback:'confirmed'}|{readonly kind:'indeterminate'};
export interface ProvenanceDependencies {readonly currentAccount:Pick<ReturnType<typeof createCurrentAccountService>,'query'>;readonly persist:(command:ProvenanceCommand,signal:AbortSignal)=>Promise<ProvenancePersistence>;
 readonly authority:SyntheticIdentityAuthority;readonly nowMs:()=>number;readonly challengeTtlMs:number;readonly deadlineMs:number}
export type ProvenanceResult={readonly kind:'prepared'|'verified'|'bound-pending'|'revoked'|'reconciled';readonly operationId:string;readonly attemptId:string}|{readonly kind:'reconciliation-required'|'indeterminate';readonly operationId:string;readonly externalEffect:'none'|'confirmed'|'indeterminate'}|{readonly kind:'invalid-data'|'unauthorized'|'conflict'|'terminal'|'not-found'|'unavailable'};
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const version=(v:unknown):v is number=>Number.isSafeInteger(v)&&(v as number)>0&&(v as number)<2147483647;
export function parseProvenanceSnapshot(value:unknown,cycleId:string):ProvenanceSnapshot|null {
 const s=obj(value),a=obj(s?.currentAttempt);
 if(!s||Object.keys(s).sort().join()!=='currentAttempt,cycleId,intendedRole,linked,profileVersion,registrationId,subjectId,terminal'||s.cycleId!==cycleId
  ||!invitationUuid(s.cycleId)||!invitationUuid(s.registrationId)||!version(s.profileVersion)||!['student','administrator'].includes(s.intendedRole as string)
  ||typeof s.linked!=='boolean'||s.linked&&s.subjectId===null||typeof s.terminal!=='boolean'||(s.subjectId!==null&&!invitationUuid(s.subjectId)))return null;
 if(s.currentAttempt!==null&&(!a||Object.keys(a).sort().join()!=='attemptId,challengeState,digest,expiresAtMs,issuedAtMs,state,version'
  ||!invitationUuid(a.attemptId)||!version(a.version)||!['processing','confirmed','failed','partial','uncertain','expired','blocked'].includes(a.state as string)
  ||!['reserved','issued','verified','expired','revoked','superseded','consumed','uncertain'].includes(a.challengeState as string)
  ||typeof a.digest!=='string'||!(/^[0-9a-f]{64}$/).test(a.digest)||!Number.isSafeInteger(a.issuedAtMs)||!Number.isSafeInteger(a.expiresAtMs)
  ||(a.issuedAtMs as number)<0||(a.expiresAtMs as number)-(a.issuedAtMs as number)<1000||(a.expiresAtMs as number)-(a.issuedAtMs as number)>86400000))return null;
 return Object.freeze({...s,currentAttempt:a?Object.freeze({...a}):null}) as unknown as ProvenanceSnapshot;
}
export function parseProvenanceReceipt(raw:unknown,command:ProvenanceCommand):ProvenanceSnapshot|null {
 const r=obj(raw);return r&&Object.keys(r).sort().join()==='action,actorUserId,operationId,snapshot'&&r.action===command.action&&r.actorUserId===command.actorUserId&&r.operationId===command.operationId?parseProvenanceSnapshot(r.snapshot,command.cycleId):null;
}
/** No default dependencies, endpoints, grant issuance, activation or admission.
 * Verify stages a one-use evidence record; final consumption is I-03-only. */
export function createContainedIdentityInvitations(deps?:ProvenanceDependencies){return Object.freeze({async execute(headers:HeaderFields,raw:unknown,signal?:AbortSignal):Promise<ProvenanceResult>{
 const i=obj(raw);if(!i||!['invite','bind','verify','revoke','resolve'].includes(i.action as string)||!invitationUuid(i.cycleId)||!version(i.expectedVersion))return {kind:'invalid-data'};
 const allowed=i.action==='invite'?['action','cycleId','expectedVersion','previousAttemptId','reconciliationConfirmed']:i.action==='verify'?['action','cycleId','expectedVersion','attemptId','secret']:['action','cycleId','expectedVersion','attemptId'];
 if(Object.keys(i).sort().join()!==allowed.sort().join()||(i.action==='invite'?(i.previousAttemptId!==null&&!invitationUuid(i.previousAttemptId))||typeof i.reconciliationConfirmed!=='boolean':!invitationUuid(i.attemptId))||i.action==='verify'&&typeof i.secret!=='string')return {kind:'invalid-data'};
 if(!deps||!authorities.has(deps.authority)||signal?.aborted||!version(deps.deadlineMs)||!Number.isSafeInteger(deps.challengeTtlMs)||deps.challengeTtlMs<1000||deps.challengeTtlMs>86400000)return {kind:'unavailable'};
 const c=new AbortController(),operationId=randomUUID();let refusal:'unauthorized'|'conflict'|'terminal'|'not-found'|'unavailable'|undefined;let mutated=false,effect:'none'|'confirmed'|'indeterminate'='none',capsule:EphemeralInvitationSecret|undefined;
 const stop=():ProvenanceResult=>refusal?(effect==='none'?{kind:refusal}:{kind:'reconciliation-required',operationId,externalEffect:effect}):mutated?{kind:'indeterminate',operationId,externalEffect:effect}:{kind:'unavailable'};const cancel=()=>c.abort();signal?.addEventListener('abort',cancel,{once:true});const start=performance.now();let timer:ReturnType<typeof setTimeout>|undefined;
 const guard=()=>{if(c.signal.aborted||performance.now()-start>=deps.deadlineMs)throw Error('Stopped');};
 try{const work=async():Promise<ProvenanceResult>=>{
  const auth=await deps.currentAccount.query(headers,c.signal);guard();if(auth.kind!=='current')return {kind:auth.kind==='unavailable'?'unavailable':'unauthorized'};
  const actor=parseCurrentAccount({account:auth.account},auth.account.userId);if(!actor||actor.role!=='administrator')return {kind:'unauthorized'};
  const base={actorUserId:actor.userId,cycleId:i.cycleId as string,operationId,mode:'synthetic-only' as const};
  const inspect:ProvenanceCommand={...base,action:'inspect'};const read=await deps.persist(inspect,c.signal);guard();if(read.kind==='refused')return {kind:read.reason};if(read.kind!=='committed')return {kind:'unavailable'};
  const s=parseProvenanceReceipt(read.receipt,inspect);if(!s)return {kind:'unavailable'};if(s.terminal)return {kind:'terminal'};if(s.profileVersion!==i.expectedVersion)return {kind:'conflict'};
  const a=s.currentAttempt;
  if(i.action!=='invite'&&a)effect=['confirmed','partial','expired'].includes(a.state)?'confirmed':['processing','uncertain'].includes(a.state)?'indeterminate':'none';
  const persist=async(command:ProvenanceCommand)=>{mutated=true;const result=await deps.persist(command,c.signal);guard();if(result.kind==='refused'){refusal=result.reason;return null;}if(result.kind!=='committed')return null;const snap=parseProvenanceReceipt(result.receipt,command);if(!snap||snap.terminal||snap.registrationId!==s.registrationId||snap.intendedRole!==s.intendedRole||snap.profileVersion!==s.profileVersion)return null;return snap;};
  const observe=async(purpose:EvidencePurpose,scope:ChallengeScope,subjectId:string|null,secret?:EphemeralInvitationSecret)=>{const context={...scope,subjectId,purpose};const proof=await deps.authority.observe(context,c.signal,secret);guard();return consumeSyntheticEvidence(proof,context,c.signal,deps.nowMs());};
  if(i.action==='invite'){
   if((a?.attemptId??null)!==i.previousAttemptId||a&&['processing','partial','uncertain','blocked'].includes(a.state))return {kind:'conflict'};
   const scope={cycleId:s.cycleId,registrationId:s.registrationId,attemptId:randomUUID(),version:(a?.version??0)+1};
   const origin=await observe('inspect',scope,s.subjectId);if(!origin||!['absent','terminal-owned','unmanaged-qualified','owned-current'].includes(origin.case))return {kind:'conflict'};
   if(origin.case!=='absent'&&origin.case!=='owned-current'&&i.reconciliationConfirmed!==true)return {kind:'conflict'};
   const challenge=createInvitationChallenge(scope,deps.nowMs(),deps.challengeTtlMs);capsule=challenge.secret;
   const reserved=await persist({...base,action:'reserve',expectedVersion:s.profileVersion,previousAttemptId:i.previousAttemptId as string|null,attemptId:scope.attemptId,version:scope.version,digest:challenge.digest,issuedAtMs:challenge.issuedAtMs,expiresAtMs:challenge.expiresAtMs,observation:origin});
   if(!reserved||reserved.currentAttempt?.attemptId!==scope.attemptId||reserved.currentAttempt.version!==scope.version||reserved.currentAttempt.challengeState!=='reserved'||reserved.currentAttempt.digest!==challenge.digest||reserved.currentAttempt.issuedAtMs!==challenge.issuedAtMs||reserved.currentAttempt.expiresAtMs!==challenge.expiresAtMs)return stop();
   const dispatchNow=deps.nowMs();
   if(!Number.isSafeInteger(dispatchNow)||dispatchNow<challenge.issuedAtMs||dispatchNow>=challenge.expiresAtMs)return {kind:'reconciliation-required',operationId,externalEffect:'none'};
   effect='indeterminate';let observation:SyntheticObservation|null=null;
   try{observation=await observe('dispatch',scope,origin.subjectId,capsule);}catch{guard();}finally{discardInvitationChallenge(capsule);}
   if(!observation||!['created-by-attempt','terminal-owned','unmanaged-qualified','owned-current','identity-only','no-effect','indeterminate'].includes(observation.case))return {kind:'reconciliation-required',operationId,externalEffect:effect};
   effect=observation.effect;
   if(effect==='confirmed'&&!syntheticChallengeWasTaken(capsule))return {kind:'reconciliation-required',operationId,externalEffect:effect};
   const saved=await persist({...base,action:'record',expectedVersion:s.profileVersion,attemptId:scope.attemptId,version:scope.version,observation});
   if(!saved)return {kind:'reconciliation-required',operationId,externalEffect:effect};
   if(saved.currentAttempt?.attemptId===scope.attemptId&&saved.currentAttempt.version===scope.version&&['failed','confirmed'].includes(saved.currentAttempt.state)&&['expired','revoked'].includes(saved.currentAttempt.challengeState))return {kind:'reconciled',operationId,attemptId:scope.attemptId};
   return observation.effect==='confirmed'&&saved.currentAttempt?.state==='confirmed'&&saved.currentAttempt.challengeState==='issued'?{kind:'prepared',operationId,attemptId:scope.attemptId}:{kind:'reconciliation-required',operationId,externalEffect:effect};
  }
  if(!a||a.attemptId!==i.attemptId)return {kind:'conflict'};
  const scope={cycleId:s.cycleId,registrationId:s.registrationId,attemptId:a.attemptId,version:a.version};if(!validChallengeScope(scope))return {kind:'conflict'};
  if(i.action==='revoke'){const saved=await persist({...base,action:'revoke',expectedVersion:s.profileVersion,attemptId:a.attemptId,version:a.version});return saved?.currentAttempt?.challengeState==='revoked'?{kind:'revoked',operationId,attemptId:a.attemptId}:stop();}
  if(i.action==='bind'&&(['expired','revoked','superseded','consumed'].includes(a.challengeState)||deps.nowMs()<a.issuedAtMs||deps.nowMs()>=a.expiresAtMs))return {kind:'conflict'};
  if(i.action==='verify'&&(!s.linked||a.challengeState!=='issued'||!matchesChallenge(scope,i.secret as string,a.digest,deps.nowMs(),a.issuedAtMs,a.expiresAtMs)))return {kind:'conflict'};
  const observation=await observe(i.action==='verify'?'verify':i.action==='bind'?'bind':'resolve',scope,s.subjectId);
  if(!observation||i.action==='verify'&&observation.case!=='verification')return {kind:'conflict'};
  if(i.action==='resolve'&&!['created-by-attempt','terminal-owned','unmanaged-qualified','owned-current','identity-only','no-effect','indeterminate'].includes(observation.case))return {kind:'reconciliation-required',operationId,externalEffect:effect};
  if(i.action==='bind'&&(!['created-by-attempt','terminal-owned','unmanaged-qualified','owned-current'].includes(observation.case)||observation.effect!=='confirmed'))return {kind:'conflict'};
  if(i.action==='resolve'&&effect==='confirmed'&&observation.effect!=='confirmed')return {kind:'reconciliation-required',operationId,externalEffect:effect};
  effect=observation.effect;
  const saved=await persist({...base,action:i.action as 'verify'|'bind'|'resolve',expectedVersion:s.profileVersion,attemptId:a.attemptId,version:a.version,observation,...(i.action==='verify'?{digest:challengeDigest(scope,i.secret as string)!}:{})});
  if(!saved)return stop();
  if(i.action==='resolve'&&saved.currentAttempt?.attemptId===a.attemptId&&saved.currentAttempt.version===a.version&&['failed','confirmed'].includes(saved.currentAttempt.state)&&['expired','revoked'].includes(saved.currentAttempt.challengeState))return {kind:'reconciled',operationId,attemptId:a.attemptId};
  if(i.action==='resolve'&&(saved.currentAttempt?.state!=='confirmed'||saved.currentAttempt.challengeState!=='issued'))return {kind:'reconciliation-required',operationId,externalEffect:effect};
  if(i.action==='verify'&&saved.currentAttempt?.challengeState!=='verified')return stop();
  if(i.action==='bind'&&(!saved.linked||saved.subjectId!==observation.subjectId))return stop();
  return {kind:i.action==='verify'?'verified':i.action==='bind'?'bound-pending':'prepared',operationId,attemptId:a.attemptId};
 };const timeout=new Promise<ProvenanceResult>(resolve=>{c.signal.addEventListener('abort',()=>resolve(stop()),{once:true});timer=setTimeout(cancel,deps.deadlineMs);});return await Promise.race([work(),timeout]);
 }catch{return stop();}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);c.abort();if(capsule)discardInvitationChallenge(capsule);}
}});}
