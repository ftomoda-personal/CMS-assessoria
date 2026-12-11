import { randomUUID } from 'node:crypto';
import type { HeaderFields } from '../als/bearer.ts';
import type { createVerificationBoundary } from '../als/liveness.ts';
import { invitationUuid } from './adminInvitationOrchestration.ts';
import { consumeSyntheticEvidence } from './authIdentityProvenance.ts';
import type { SyntheticIdentityAuthority } from './authIdentityProvenance.ts';
import { matchesChallenge,challengeDigest } from './invitationChallenge.ts';
import { takeCycleAuthentication,qualifiedSyntheticCycleAuthentication } from './observedCycleAuthentication.ts';
import type { CycleGrantCapture,ObservedCycleAuthentication,SyntheticCycleAuthentication } from './observedCycleAuthentication.ts';
export const CYCLE_ACCESS_SQL='SELECT cms_private.coordinate_cycle_access($1::jsonb) AS result';
export const CYCLE_ACCESS_ROLE='cms_cycle_access_runtime'; // proposed, no grants/configuration
export interface CycleAccessSnapshot {
 readonly cycleId:string;readonly subjectId:string;readonly profileVersion:number;
 readonly role:'student'|'administrator';readonly status:'pending_invitation'|'active'|'disabled';readonly membership:boolean;
 readonly generation:string;readonly epoch:string;readonly phase:'initial'|'eligible'|'awaiting-auth'|'reactivation-pending'|'closed';
 readonly attempt:CycleGrantCapture['attempt'];
}
export type CycleAccessAction='inspect'|'bind'|'capture'|'complete'|'admit'|'disable'|'reactivate'|'change-role'|'logout'|'read';
export interface CycleAccessCommand {
 readonly action:CycleAccessAction;readonly operationId:string;readonly cycleId?:string;
 readonly subjectId?:string;readonly sessionId?:string;readonly actorUserId?:string;readonly actorSessionId?:string;
 readonly expectedVersion?:number;readonly confirmed?:true;readonly role?:'student'|'administrator';
 readonly mode?:'initial'|'admit';readonly validityMs?:number;readonly captureId?:string;
 readonly proof?:ObservedCycleAuthentication;readonly digest?:string;readonly observation?:unknown;
}
export interface CycleAccessReceipt {
 readonly action:CycleAccessAction;readonly operationId:string;
 readonly kind:'snapshot'|'capture'|'bound-pending'|'activated'|'admitted'|'disabled'|'reactivation-pending'|'role-changed'|'logged-out'|'denied';
 readonly snapshot:CycleAccessSnapshot|null;readonly capture:CycleGrantCapture|null;readonly sessionId:string|null;readonly admission:boolean;
}
export type CycleAccessPersistence={readonly kind:'committed';readonly value:unknown}|{readonly kind:'refused';readonly reason:'unauthorized'|'conflict'|'terminal'|'not-found'|'unavailable';readonly rollback:'confirmed'}|{readonly kind:'indeterminate'};
export const cycleCounter=(v:unknown):v is string=>typeof v==='string'&&/^[1-9][0-9]{0,18}$/.test(v)&&BigInt(v)<=9223372036854775807n;
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const exact=(v:Record<string,unknown>,keys:string)=>Object.keys(v).sort().join()===keys;
const version=(v:unknown):v is number=>Number.isSafeInteger(v)&&(v as number)>0&&(v as number)<2147483647;
export function validCycleAccessCommand(w:CycleAccessCommand):boolean {
 const keys:Record<CycleAccessAction,string>={read:'action,operationId,sessionId,subjectId',capture:'action,cycleId,expectedVersion,mode,operationId,validityMs',
  inspect:'action,actorSessionId,actorUserId,cycleId,expectedVersion,operationId',bind:'action,actorSessionId,actorUserId,cycleId,expectedVersion,observation,operationId',
  complete:'action,captureId,cycleId,digest,expectedVersion,operationId,proof',admit:'action,captureId,cycleId,expectedVersion,operationId,proof',
  disable:'action,actorSessionId,actorUserId,confirmed,cycleId,expectedVersion,operationId',reactivate:'action,actorSessionId,actorUserId,confirmed,cycleId,expectedVersion,operationId',
  'change-role':'action,actorSessionId,actorUserId,confirmed,cycleId,expectedVersion,operationId,role',logout:'action,actorSessionId,actorUserId,cycleId,operationId'};
 if(!w||!Object.hasOwn(keys,w.action)||!exact(w as unknown as Record<string,unknown>,keys[w.action])||!invitationUuid(w.operationId))return false;
 if(w.action==='read')return invitationUuid(w.subjectId)&&invitationUuid(w.sessionId);
 if(!invitationUuid(w.cycleId)||w.action!=='logout'&&!version(w.expectedVersion))return false;
 if(['inspect','bind','disable','reactivate','change-role','logout'].includes(w.action)&&(!invitationUuid(w.actorUserId)||!invitationUuid(w.actorSessionId)))return false;
 if(['disable','reactivate','change-role'].includes(w.action)&&w.confirmed!==true)return false;
 if(w.action==='change-role'&&!['student','administrator'].includes(w.role as string))return false;
 if(w.action==='capture'&&(!['initial','admit'].includes(w.mode as string)||!Number.isSafeInteger(w.validityMs)||(w.validityMs as number)<1000||(w.validityMs as number)>86400000))return false;
 if(w.action==='complete'||w.action==='admit'){
  const p=obj(w.proof);if(!invitationUuid(w.captureId)||!p||!exact(p,'completedAtMs,expiresAtMs,initialInvitationCompleted,initialPasswordCompleted,kind,live,reference,sessionCreatedAtMs,sessionId,startedAtMs,subjectId')
   ||!invitationUuid(p.reference)||!invitationUuid(p.subjectId)||!['password-grant','initial-completion'].includes(p.kind as string)
   ||p.sessionId!==null&&!invitationUuid(p.sessionId)||![p.startedAtMs,p.completedAtMs,p.expiresAtMs].every(Number.isSafeInteger)
   ||p.sessionCreatedAtMs!==null&&!Number.isSafeInteger(p.sessionCreatedAtMs)||p.live!==true||typeof p.initialInvitationCompleted!=='boolean'||typeof p.initialPasswordCompleted!=='boolean')return false;
  if(w.action==='complete'&&(typeof w.digest!=='string'||!/^[0-9a-f]{64}$/.test(w.digest)))return false;
 }
 if(w.action==='bind'){const e=obj(w.observation);if(!e||!exact(e,'case,effect,observedAtMs,reference,subjectId,validUntilMs'))return false;}
 return true;
}
function parseAttempt(v:unknown):CycleGrantCapture['attempt']|undefined {
 if(v===null)return null;const a=obj(v);
 if(!a||!exact(a,'attemptId,digest,expiresAtMs,issuedAtMs,registrationId,version')||!invitationUuid(a.registrationId)||!invitationUuid(a.attemptId)||!version(a.version)
  ||typeof a.digest!=='string'||!/^[0-9a-f]{64}$/.test(a.digest)||!Number.isSafeInteger(a.issuedAtMs)||!Number.isSafeInteger(a.expiresAtMs)
  ||(a.issuedAtMs as number)<0||(a.expiresAtMs as number)-(a.issuedAtMs as number)<1000||(a.expiresAtMs as number)-(a.issuedAtMs as number)>86400000)return undefined;
 return Object.freeze({...a}) as unknown as NonNullable<CycleGrantCapture['attempt']>;
}
export function parseCycleAccessSnapshot(value:unknown):CycleAccessSnapshot|null {
 const s=obj(value);if(!s||!exact(s,'attempt,cycleId,epoch,generation,membership,phase,profileVersion,role,status,subjectId')
  ||!invitationUuid(s.cycleId)||!invitationUuid(s.subjectId)||!version(s.profileVersion)||!cycleCounter(s.generation)||!cycleCounter(s.epoch)
  ||!['student','administrator'].includes(s.role as string)||!['pending_invitation','active','disabled'].includes(s.status as string)
  ||!['initial','eligible','awaiting-auth','reactivation-pending','closed'].includes(s.phase as string)||typeof s.membership!=='boolean'
  ||s.membership!==(s.status==='active'&&s.role==='administrator'))return null;
 const attempt=parseAttempt(s.attempt);return attempt===undefined?null:Object.freeze({...s,attempt}) as unknown as CycleAccessSnapshot;
}
function parseCapture(value:unknown,s:CycleAccessSnapshot):CycleGrantCapture|null {
 const c=obj(value);if(!c||!exact(c,'attempt,capturedAtMs,cycleId,epoch,generation,id,legacyGeneration,mode,profileVersion,subjectId,validUntilMs')
  ||!invitationUuid(c.id)||c.cycleId!==s.cycleId||c.subjectId!==s.subjectId||c.profileVersion!==s.profileVersion||c.epoch!==s.epoch||c.generation!==s.generation
  ||!['initial','admit'].includes(c.mode as string)||!Number.isSafeInteger(c.capturedAtMs)||!Number.isSafeInteger(c.validUntilMs)
  ||(c.capturedAtMs as number)<0||(c.validUntilMs as number)-(c.capturedAtMs as number)<1000||(c.validUntilMs as number)-(c.capturedAtMs as number)>86400000
  ||c.legacyGeneration!==null&&!cycleCounter(c.legacyGeneration))return null;
 const attempt=parseAttempt(c.attempt);if(attempt===undefined||JSON.stringify(attempt)!==JSON.stringify(s.attempt))return null;
 return Object.freeze({...c,attempt}) as unknown as CycleGrantCapture;
}
export function parseCycleAccessReceipt(value:unknown,w:CycleAccessCommand):CycleAccessReceipt|null {
 const r=obj(value);if(!r||!exact(r,'action,admission,capture,kind,operationId,sessionId,snapshot')||r.action!==w.action||r.operationId!==w.operationId
  ||!['snapshot','capture','bound-pending','activated','admitted','disabled','reactivation-pending','role-changed','logged-out','denied'].includes(r.kind as string)
  ||typeof r.admission!=='boolean'||r.sessionId!==null&&!invitationUuid(r.sessionId))return null;
 if(r.kind==='denied')return w.action==='read'&&r.snapshot===null&&r.capture===null&&r.sessionId===null&&r.admission===false?r as unknown as CycleAccessReceipt:null;
 const s=parseCycleAccessSnapshot(r.snapshot);if(!s||w.cycleId!==undefined&&s.cycleId!==w.cycleId||w.subjectId!==undefined&&s.subjectId!==w.subjectId)return null;
 const capture=r.capture===null?null:parseCapture(r.capture,s);if(r.capture!==null&&!capture)return null;
 const expected:Record<CycleAccessAction,string>= {inspect:'snapshot',bind:'bound-pending',capture:'capture',complete:'activated',admit:'admitted',disable:'disabled',reactivate:'reactivation-pending','change-role':'role-changed',logout:'logged-out',read:'snapshot'};
 if(r.kind!==expected[w.action]||(w.action==='capture')!==(capture!==null))return null;
 if(w.action==='capture'&&(capture?.mode!==w.mode||s.profileVersion!==w.expectedVersion))return null;
 if(r.admission&&(s.status!=='active'||s.phase!=='eligible'||!invitationUuid(r.sessionId)))return null;
 if(w.action==='read'&&(r.admission!==true||r.sessionId!==w.sessionId))return null;
 if(w.action==='admit'&&(r.admission!==true||r.sessionId!==w.proof?.sessionId))return null;
 if(w.action==='complete'&&(s.status!=='active'||r.admission!==(w.proof?.kind==='password-grant')||r.sessionId!==(w.proof?.sessionId??null)))return null;
 if(['disable','reactivate','change-role'].includes(w.action)&&![(w.expectedVersion??0)+1,(w.expectedVersion??0)+2].includes(s.profileVersion))return null;
 if(w.action==='disable'&&(s.status!=='disabled'||s.phase!=='closed'||r.admission))return null;
 if(w.action==='reactivate'&&(s.status!=='disabled'||s.phase!=='reactivation-pending'||r.admission))return null;
 if(w.action==='change-role'&&(s.status!=='active'||s.role!==w.role||r.admission))return null;
 if(w.action==='bind'&&(s.status!=='pending_invitation'||s.membership||r.admission))return null;
 return Object.freeze({...r,snapshot:s,capture}) as unknown as CycleAccessReceipt;
}
export interface CycleAccessDependencies {
 readonly persist:(w:CycleAccessCommand,signal:AbortSignal)=>Promise<CycleAccessPersistence>;
 readonly verification:ReturnType<typeof createVerificationBoundary>;
 readonly authentication:SyntheticCycleAuthentication;readonly identity:SyntheticIdentityAuthority;
 readonly nowMs:()=>number;readonly validityMs:number;readonly deadlineMs:number;
}
export type CycleAccessResult={readonly kind:'bound-pending'|'activated'|'admitted'|'disabled'|'reactivation-pending'|'role-changed'|'logged-out';readonly operationId:string;readonly admission:boolean}
 |{readonly kind:'invalid-data'|'unauthorized'|'conflict'|'terminal'|'not-found'|'unavailable'}|{readonly kind:'indeterminate';readonly operationId:string};
/** Private, synthetic-only composition; no caller actor/proof/epoch/session input,
 * passwords, SDK/default runtime, automatic retry, endpoint or operational grant. */
export function createContainedCycleAccess(deps?:CycleAccessDependencies){return Object.freeze({async execute(headers:HeaderFields,raw:unknown,signal?:AbortSignal):Promise<CycleAccessResult>{
 const i=obj(raw);if(!i||!['bind','activate','admit','disable','reactivate','change-role','logout'].includes(i.action as string)||!invitationUuid(i.cycleId))return {kind:'invalid-data'};
 const keys=i.action==='activate'?'action,cycleId,expectedVersion,secret':i.action==='change-role'?'action,confirmed,cycleId,expectedVersion,role':['disable','reactivate'].includes(i.action as string)?'action,confirmed,cycleId,expectedVersion':i.action==='logout'?'action,cycleId':'action,cycleId,expectedVersion';
 if(!exact(i,keys)||i.action!=='logout'&&!version(i.expectedVersion)||i.action==='activate'&&typeof i.secret!=='string'
  ||['disable','reactivate','change-role'].includes(i.action as string)&&i.confirmed!==true||i.action==='change-role'&&!['student','administrator'].includes(i.role as string))return {kind:'invalid-data'};
 if(!deps||!qualifiedSyntheticCycleAuthentication(deps.authentication)||signal?.aborted||!version(deps.deadlineMs)||!Number.isSafeInteger(deps.validityMs)||deps.validityMs<1000||deps.validityMs>86400000)return {kind:'unavailable'};
 const c=new AbortController(),operationId=randomUUID(),started=performance.now();let timer:ReturnType<typeof setTimeout>|undefined,dispatched=false,authorityExpiresAtMs=Infinity;
 const stop=():CycleAccessResult=>dispatched?{kind:'indeterminate',operationId}:{kind:'unavailable'};const cancel=()=>c.abort();signal?.addEventListener('abort',cancel,{once:true});
 const guard=()=>{if(c.signal.aborted||performance.now()-started>=deps.deadlineMs||deps.nowMs()>=authorityExpiresAtMs)throw Error('Stopped');};
 try{const work=async():Promise<CycleAccessResult>=>{
  const invoke=async(w:CycleAccessCommand)=>{dispatched=true;const result=await deps.persist(w,c.signal);guard();if(result.kind==='refused')return {kind:'failure' as const,reason:result.reason};if(result.kind!=='committed')return null;const value=parseCycleAccessReceipt(result.value,w);return value?{kind:'receipt' as const,value}:null;};
  const base={cycleId:i.cycleId as string,operationId,expectedVersion:i.expectedVersion as number};
  if(i.action==='activate'||i.action==='admit'){
   const captured=await invoke({...base,action:'capture',mode:i.action==='activate'?'initial':'admit',validityMs:deps.validityMs});
   if(!captured)return stop();if(captured.kind==='failure')return {kind:captured.reason};const cap=captured.value.capture;if(!cap)return stop();
   if(i.action==='activate'&&(!cap.attempt||!matchesChallenge({cycleId:cap.cycleId,registrationId:cap.attempt.registrationId,attemptId:cap.attempt.attemptId,version:cap.attempt.version},i.secret as string,cap.attempt.digest,deps.nowMs(),cap.attempt.issuedAtMs,cap.attempt.expiresAtMs)))return {kind:'conflict'};
   const observed=takeCycleAuthentication(await deps.authentication.observe(cap,c.signal),cap,c.signal,deps.nowMs());guard();if(observed.kind==='indeterminate')return {kind:'indeterminate',operationId};if(observed.kind!=='qualified')return {kind:'conflict'};const proof=observed.value;
   const digest=i.action==='activate'?challengeDigest({cycleId:cap.cycleId,registrationId:cap.attempt!.registrationId,attemptId:cap.attempt!.attemptId,version:cap.attempt!.version},i.secret as string)!:undefined;
   const done=await invoke({...base,action:i.action==='activate'?'complete':'admit',captureId:cap.id,proof,...(digest?{digest}:{})});
   if(!done)return stop();if(done.kind==='failure')return {kind:done.reason};if(done.value.kind==='denied')return {kind:'unauthorized'};
   return {kind:i.action==='activate'?'activated':'admitted',operationId,admission:done.value.admission};
  }
  const principal=await deps.verification.verify(headers,c.signal);guard();if(principal.kind!=='verified-live'||!deps.verification.owns(principal.context)||principal.context.identity.expiresAt*1000<=deps.nowMs())return {kind:principal.kind==='unavailable'?'unavailable':'unauthorized'};
  authorityExpiresAtMs=principal.context.identity.expiresAt*1000;guard();
  const actor={actorUserId:principal.context.identity.userId,actorSessionId:principal.context.identity.sessionId};
  if(i.action==='bind'){
   const inspected=await invoke({...base,...actor,action:'inspect'});if(!inspected)return stop();if(inspected.kind==='failure')return {kind:inspected.reason};const s=inspected.value.snapshot,a=s?.attempt;if(!s||!a)return {kind:'conflict'};
   const context={cycleId:s.cycleId,registrationId:a.registrationId,attemptId:a.attemptId,version:a.version,subjectId:s.subjectId,purpose:'bind' as const};
   const evidence=consumeSyntheticEvidence(await deps.identity.observe(context,c.signal),context,c.signal,deps.nowMs());guard();if(!evidence||!['created-by-attempt','terminal-owned','unmanaged-qualified','owned-current'].includes(evidence.case)||evidence.effect!=='confirmed')return {kind:'conflict'};
   const bound=await invoke({...base,...actor,action:'bind',observation:evidence});if(!bound)return stop();if(bound.kind==='failure')return {kind:bound.reason};return {kind:'bound-pending',operationId,admission:false};
  }
  const command:CycleAccessCommand={...base,...actor,action:i.action as 'disable'|'reactivate'|'change-role'|'logout',...(i.action==='logout'?{}:{confirmed:true}),...(i.action==='change-role'?{role:i.role as 'student'|'administrator'}:{})};
  if(i.action==='logout')delete (command as {expectedVersion?:number}).expectedVersion;
  const done=await invoke(command);if(!done)return stop();if(done.kind==='failure')return {kind:done.reason};if(done.value.kind==='denied')return {kind:'unauthorized'};
  return {kind:({disable:'disabled',reactivate:'reactivation-pending','change-role':'role-changed',logout:'logged-out'} as const)[i.action as 'disable'|'reactivate'|'change-role'|'logout'],operationId,admission:false};
 };const deadline=new Promise<CycleAccessResult>(resolve=>{c.signal.addEventListener('abort',()=>resolve(stop()),{once:true});timer=setTimeout(cancel,deps.deadlineMs);});return await Promise.race([work(),deadline]);
 }catch{return stop();}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);c.abort();}
}});}
/** Reader seam for CurrentAccount: one session-bound snapshot, no transport/default.
 * The actor and SID must originate in verified Auth, never request JSON. */
export function cycleSessionAccountReader(persist:CycleAccessDependencies['persist']){return async(subjectId:string,signal:AbortSignal,sessionId?:string)=>{
 if(!invitationUuid(subjectId)||!invitationUuid(sessionId))throw Error('Session-bound reader required');
 const w:CycleAccessCommand={action:'read',operationId:randomUUID(),subjectId,sessionId};const result=await persist(w,signal);
 if(result.kind!=='committed')throw Error('Unconfirmed admission read');const r=parseCycleAccessReceipt(result.value,w);
 if(!r||r.kind==='denied'||!r.snapshot)return {account:null,membership:null,admission:null};const s=r.snapshot;
 return {account:{user_id:s.subjectId,role:s.role,status:s.status},membership:s.membership?{user_id:s.subjectId}:null,
  admission:{cycleId:s.cycleId,subjectId:s.subjectId,sessionId,epoch:s.epoch,generation:s.generation}};
};}
