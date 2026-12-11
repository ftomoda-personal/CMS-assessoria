import { invitationUuid } from './adminInvitationOrchestration.ts';

export interface CycleGrantCapture {
 readonly id:string; readonly cycleId:string; readonly subjectId:string; readonly profileVersion:number;
 readonly generation:string; readonly epoch:string; readonly mode:'initial'|'admit';
 readonly capturedAtMs:number; readonly validUntilMs:number; readonly legacyGeneration:string|null;
 readonly attempt:null|Readonly<{registrationId:string;attemptId:string;version:number;digest:string;issuedAtMs:number;expiresAtMs:number}>;
}
export interface ObservedCycleAuthentication {
 readonly kind:'password-grant'|'initial-completion'|'refresh'|'reset'|'otp'|'preexisting-session'|'indeterminate';
 readonly reference:string; readonly subjectId:string; readonly sessionId:string|null;
 readonly startedAtMs:number; readonly completedAtMs:number; readonly sessionCreatedAtMs:number|null; readonly expiresAtMs:number;
 readonly initialInvitationCompleted:boolean; readonly initialPasswordCompleted:boolean; readonly live:boolean;
}
declare const proofBrand:unique symbol;
export interface CycleAuthenticationProof {readonly [proofBrand]:true}
export interface SyntheticCycleAuthentication {
 observe(capture:CycleGrantCapture,signal:AbortSignal):Promise<CycleAuthenticationProof>;
}
const authorities=new WeakSet<object>();
const proofs=new WeakMap<object,{capture:CycleGrantCapture;signal:AbortSignal;value:ObservedCycleAuthentication}>();
/** Trusted synthetic composition only. No credentials, SDK, environment, network,
 * token parser, Auth user creation or operational password-grant implementation. */
export function createSyntheticCycleAuthentication(handler:(capture:CycleGrantCapture,signal:AbortSignal)=>Promise<ObservedCycleAuthentication>):SyntheticCycleAuthentication {
 const refs=new Set<string>();
 const authority=Object.freeze({async observe(capture:CycleGrantCapture,signal:AbortSignal){
  const snapshot=Object.freeze({...capture,attempt:capture.attempt?Object.freeze({...capture.attempt}):null});
  const value=Object.freeze({...await handler(snapshot,signal)});
  if(!invitationUuid(value.reference)||refs.has(value.reference))throw Error('Synthetic evidence reference reused');
  refs.add(value.reference);const proof=Object.freeze({}) as CycleAuthenticationProof;proofs.set(proof,{capture:snapshot,signal,value});return proof;
 }});authorities.add(authority);return authority;
}
export const qualifiedSyntheticCycleAuthentication=(value:SyntheticCycleAuthentication):boolean=>authorities.has(value);
function consumeObservation(value:unknown,capture:CycleGrantCapture,signal:AbortSignal,nowMs:number):ObservedCycleAuthentication|null {
 if(!value||typeof value!=='object')return null;
 const entry=proofs.get(value);proofs.delete(value);
 if(!entry||entry.signal!==signal||signal.aborted||JSON.stringify(entry.capture)!==JSON.stringify(capture))return null;
 const p=entry.value;
 if(Object.keys(p).sort().join()!=='completedAtMs,expiresAtMs,initialInvitationCompleted,initialPasswordCompleted,kind,live,reference,sessionCreatedAtMs,sessionId,startedAtMs,subjectId'
  ||!invitationUuid(p.reference)||p.subjectId!==capture.subjectId||!['password-grant','initial-completion','indeterminate'].includes(p.kind)||p.live!==true
  ||![nowMs,p.startedAtMs,p.completedAtMs,p.expiresAtMs].every(Number.isSafeInteger)
  ||p.startedAtMs<capture.capturedAtMs||p.completedAtMs<p.startedAtMs||p.completedAtMs>nowMs||nowMs>=p.expiresAtMs||nowMs>=capture.validUntilMs
  ||p.expiresAtMs-p.startedAtMs>86400000||typeof p.initialInvitationCompleted!=='boolean'||typeof p.initialPasswordCompleted!=='boolean')return null;
 if(p.kind==='indeterminate')return p;
 if(capture.mode==='initial'&&(!p.initialInvitationCompleted||!p.initialPasswordCompleted))return null;
 if(p.kind==='initial-completion')return capture.mode==='initial'&&p.sessionId===null&&p.sessionCreatedAtMs===null?p:null;
 if(!invitationUuid(p.sessionId)||!Number.isSafeInteger(p.sessionCreatedAtMs)||(p.sessionCreatedAtMs as number)<capture.capturedAtMs||(p.sessionCreatedAtMs as number)>p.completedAtMs)return null;
 return p;
}

export function takeCycleAuthentication(value:unknown,capture:CycleGrantCapture,signal:AbortSignal,nowMs:number):{readonly kind:'qualified';readonly value:ObservedCycleAuthentication}|{readonly kind:'indeterminate'|'insufficient'} {
 const observation=consumeObservation(value,capture,signal,nowMs);
 return !observation?{kind:'insufficient'}:observation.kind==='indeterminate'?{kind:'indeterminate'}:{kind:'qualified',value:observation};
}
export function consumeCycleAuthentication(value:unknown,capture:CycleGrantCapture,signal:AbortSignal,nowMs:number):ObservedCycleAuthentication|null {
 const result=takeCycleAuthentication(value,capture,signal,nowMs);return result.kind==='qualified'?result.value:null;
}
