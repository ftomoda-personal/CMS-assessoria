import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { invitationUuid } from './adminInvitationOrchestration.ts';
export interface ChallengeScope { readonly cycleId:string; readonly registrationId:string; readonly attemptId:string; readonly version:number }
declare const secretBrand:unique symbol;
export interface EphemeralInvitationSecret { readonly [secretBrand]:true }
const secrets=new WeakMap<object,string>();
const handedOff=new WeakSet<object>();
export function validChallengeScope(s:ChallengeScope):boolean{return invitationUuid(s.cycleId)&&invitationUuid(s.registrationId)&&invitationUuid(s.attemptId)&&Number.isSafeInteger(s.version)&&s.version>0&&s.version<2147483647;}
export function challengeDigest(scope:ChallengeScope,raw:string):string|null {
 if(!validChallengeScope(scope)||typeof raw!=='string'||!(/^[A-Za-z0-9_-]{43}$/).test(raw))return null;
 const bytes=Buffer.from(raw,'base64url');if(bytes.length!==32||bytes.toString('base64url')!==raw)return null;
 return createHash('sha256').update(JSON.stringify(['cms-invitation-v1',scope.cycleId,scope.registrationId,scope.attemptId,scope.version,raw])).digest('hex');
}
/** Parameters are bounded contract inputs, NOT an operational product TTL.
 * Raw 256-bit secret exists only in WeakMap until one synthetic handoff. */
export function createInvitationChallenge(scope:ChallengeScope,nowMs:number,ttlMs:number){
 if(!validChallengeScope(scope)||!Number.isSafeInteger(nowMs)||nowMs<0||!Number.isSafeInteger(ttlMs)||ttlMs<1000||ttlMs>86400000||!Number.isSafeInteger(nowMs+ttlMs))throw Error('Invalid challenge contract');
 const raw=randomBytes(32).toString('base64url'),secret=Object.freeze({}) as EphemeralInvitationSecret;
 secrets.set(secret,raw);return Object.freeze({secret,digest:challengeDigest(scope,raw)!,issuedAtMs:nowMs,expiresAtMs:nowMs+ttlMs});
}
/** Only trusted synthetic gateway composition receives this one-shot capsule. */
export function takeSyntheticChallenge(secret:EphemeralInvitationSecret):string|null {const raw=secrets.get(secret);secrets.delete(secret);if(raw!==undefined)handedOff.add(secret);return raw??null;}
export function discardInvitationChallenge(secret:EphemeralInvitationSecret):void {secrets.delete(secret);}
export function matchesChallenge(scope:ChallengeScope,raw:string,expectedDigest:string,nowMs:number,issuedAtMs:number,expiresAtMs:number):boolean {
 const actual=challengeDigest(scope,raw);
 return actual!==null&&/^[0-9a-f]{64}$/.test(expectedDigest)&&Number.isSafeInteger(nowMs)&&Number.isSafeInteger(issuedAtMs)&&Number.isSafeInteger(expiresAtMs)
  &&issuedAtMs<=nowMs&&nowMs<expiresAtMs&&expiresAtMs-issuedAtMs>=1000&&expiresAtMs-issuedAtMs<=86400000
  &&timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(expectedDigest,'hex'));
}

export function syntheticChallengeWasTaken(secret:EphemeralInvitationSecret):boolean{return handedOff.has(secret);}
