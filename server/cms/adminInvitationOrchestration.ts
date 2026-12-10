import type { HeaderFields } from '../als/bearer.ts';
import type { createCurrentAccountService } from './currentAccount.ts';
import { parseCurrentAccount } from '../../src/features/accounts/currentAccount.ts';
import type { AccountRole } from '../../src/features/accounts/domain.ts';
import { validateStudentRegistration } from '../../src/features/student-registration/form.ts';

export type AttemptState = 'processing' | 'confirmed' | 'failed' | 'partial' | 'uncertain' | 'expired' | 'blocked';
export interface InvitationBinding {
  readonly registrationId: string; readonly attemptId: string; readonly version: number;
  readonly actorUserId: string; readonly email: string; readonly intendedRole: AccountRole;
}
export interface InvitationAttempt extends InvitationBinding {
  readonly state: AttemptState; readonly authUserId: string | null;
}
export interface InvitationRegistration {
  readonly registrationId: string; readonly originActorUserId: string; readonly email: string;
  readonly displayName: string; readonly intendedRole: AccountRole;
}
export type InvitationOutcome = Readonly<{kind: 'confirmed' | 'failed' | 'partial' | 'uncertain' | 'blocked' | 'expired'; authUserId: string | null}>;
export type InvitationWrite = Readonly<{action: 'inspect' | 'reserve' | 'record' | 'resolve' | 'expire'; registrationId: string; actorUserId: string;
  attemptId?: string; previousAttemptId?: string | null; version?: number; observation?: InvitationOutcome}>;
export interface InvitationReceipt {
  readonly action: InvitationWrite['action']; readonly actorUserId: string;
  readonly registration: InvitationRegistration; readonly current: InvitationAttempt | null;
}
export type InvitationPersistenceResult = {readonly kind: 'committed'; readonly receipt: unknown}
  | {readonly kind: 'rejected'; readonly rollback: 'confirmed'; readonly reason: 'unauthorized' | 'conflict' | 'not-found' | 'unavailable'}
  | {readonly kind:'terminal-refusal';readonly rollback:'confirmed';readonly currentTransactionEffect:'none'}
  | {readonly kind: 'uncertain'};

// One-shot gateway handoff follows the existing contained student mechanism.
// It proves only in-process provenance AFTER acknowledged durable reservation.
// It is neither durable authorization nor evidence of an external Auth result.
declare const dispatchBrand: unique symbol;
export interface AdministrativeInvitationDispatch { readonly [dispatchBrand]: true }
const dispatches = new WeakMap<object, {binding: InvitationBinding; authUserId: string | null; signal: AbortSignal}>();
export function consumeAdministrativeInvitationDispatch(value: unknown, signal: AbortSignal): Readonly<{binding: InvitationBinding; authUserId: string | null}> | null {
  if (!value || typeof value !== 'object') return null;
  const entry = dispatches.get(value); if (!entry || entry.signal !== signal) return null;
  dispatches.delete(value); return signal.aborted ? null : Object.freeze({binding: entry.binding, authUserId: entry.authUserId});
}
export interface InvitationDependencies {
  readonly currentAccount: Pick<ReturnType<typeof createCurrentAccountService>, 'query'>;
  readonly persist: (write: InvitationWrite, signal: AbortSignal) => Promise<InvitationPersistenceResult>;
  readonly newAttemptId: () => string;
  readonly deadlineMs: number;
  /** Complete qualified observation, never browser data/list pagination as absence.
   * owned means the exact identity already proven by the previous attempt, NOT
   * an email match. Echo registrationId/email; optional ID must match persisted ID.
   */
  readonly inspectIdentity: (registration: InvitationRegistration, ownedAuthUserId: string | null, signal: AbortSignal) => Promise<unknown>;
  readonly external: {execute(dispatch: AdministrativeInvitationDispatch, signal: AbortSignal): Promise<unknown>};
  /** REQUIRED independently qualified evidence policy, synthetic in this increment.
   * Raw SDK success is NOT proof of new identity, invite acceptance or delivery.
   * For confirmed: prove identity created by THIS initial attempt, or exact owned
   * identity retained for an expired-attempt resend, AND invite processing accepted.
   * partial: prove effect/identity provenance, not completion. failed: prove NO
   * effect and terminal/no outstanding dispatch. resolve/expire require terminal
   * externally qualified evidence, not clock expiry or an observation while live.
   * Return {binding, outcome}; no constructor/default assertion is supplied.
   */
  readonly evidence: (purpose: 'external' | 'resolve' | 'expire', attempt: InvitationAttempt, raw: unknown, signal: AbortSignal) => Promise<unknown>;
}
export type InvitationExternalEffect = 'confirmed-effect'|'partial-effect'|'indeterminate'|'proven-no-effect';
export type InvitationResult = Readonly<{kind: 'confirmed' | 'failed' | 'partial' | 'uncertain' | 'expired' | 'blocked' | 'reconciliation-required'; attemptId: string; externalEffect?:InvitationExternalEffect; evidenceConflict?:true}>
  | Readonly<{kind: 'invalid-data' | 'unauthorized' | 'conflict' | 'not-found' | 'unavailable' | 'auth-reconciliation-required'}>;
const object = (x: unknown): Record<string, unknown> | null => x !== null && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : null;
export const invitationUuid = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x) && x !== '00000000-0000-0000-0000-000000000000';
const keys = (x: Record<string, unknown>, expected: string) => Object.keys(x).sort().join() === expected;
export function invitationBinding(attempt: InvitationAttempt): InvitationBinding {
  return Object.freeze({registrationId: attempt.registrationId, attemptId: attempt.attemptId, version: attempt.version,
    actorUserId: attempt.actorUserId, email: attempt.email, intendedRole: attempt.intendedRole});
}
export function parseInvitationReceipt(raw: unknown, write: InvitationWrite): InvitationReceipt | null {
  const r = object(raw), reg = object(r?.registration), a = object(r?.current);
  if (!r || !keys(r, 'action,actorUserId,current,registration') || r.action !== write.action || r.actorUserId !== write.actorUserId
    || !reg || !keys(reg, 'displayName,email,intendedRole,originActorUserId,registrationId')
    || reg.registrationId !== write.registrationId || !invitationUuid(reg.originActorUserId)
    || typeof reg.email !== 'string' || typeof reg.displayName !== 'string'
    || (reg.intendedRole !== 'student' && reg.intendedRole !== 'administrator')) return null;
  const validated = validateStudentRegistration({displayName: reg.displayName, email: reg.email});
  if (Object.keys(validated.errors).length || validated.fields.email !== reg.email || validated.fields.displayName !== reg.displayName) return null;
  if (r.current !== null) {
    if (!a || !keys(a, 'actorUserId,attemptId,authUserId,email,intendedRole,registrationId,state,version')
      || !invitationUuid(a.attemptId) || !invitationUuid(a.actorUserId) || a.registrationId !== reg.registrationId
      || a.email !== reg.email || a.intendedRole !== reg.intendedRole || !Number.isSafeInteger(a.version) || (a.version as number) < 1
      || !['processing','confirmed','failed','partial','uncertain','expired','blocked'].includes(a.state as string)
      || (a.authUserId !== null && !invitationUuid(a.authUserId))
      || (['confirmed','expired'].includes(a.state as string) && a.authUserId === null)
      || (a.state === 'blocked' && a.authUserId !== null)) return null;
  }
  if (write.action !== 'inspect' && (!a || a.attemptId !== write.attemptId)) return null;
  if (write.action === 'reserve' && (a?.state !== 'processing' || a.actorUserId !== write.actorUserId)) return null;
  if (write.observation && (a?.state !== write.observation.kind || a.authUserId !== write.observation.authUserId || a.version !== write.version)) return null;
  return Object.freeze({action: r.action, actorUserId: r.actorUserId, registration: Object.freeze({...reg}), current: a ? Object.freeze({...a}) : null}) as unknown as InvitationReceipt;
}
function outcomeFromEvidence(value: unknown, attempt: InvitationAttempt): InvitationOutcome | null {
  const v = object(value), b = object(v?.binding), o = object(v?.outcome), expected = invitationBinding(attempt);
  if (!v || !keys(v, 'binding,outcome') || !b || !keys(b, 'actorUserId,attemptId,email,intendedRole,registrationId,version')
    || Object.entries(expected).some(([k,x]) => b[k] !== x) || !o || !keys(o, 'authUserId,kind')
    || !['confirmed','failed','partial','uncertain','blocked','expired'].includes(o.kind as string)
    || (o.authUserId !== null && !invitationUuid(o.authUserId))
    || (['confirmed','expired'].includes(o.kind as string) && o.authUserId === null)
    || ((o.kind === 'blocked' || o.kind === 'failed' && attempt.authUserId === null) && o.authUserId !== null)
    || (attempt.authUserId !== null && o.authUserId !== attempt.authUserId)) return null;
  return Object.freeze({kind: o.kind, authUserId: o.authUserId}) as InvitationOutcome;
}
/** Knowledge of an earlier effect survives an inconclusive observation or SQL
 * refusal. Partial means a known effect, never proof of complete processing. */
function effectKnowledge(previous:InvitationAttempt|null, observation:InvitationOutcome|null=null):{externalEffect:InvitationExternalEffect;evidenceConflict?:true} {
 const before:InvitationExternalEffect=previous?.state==='partial'?'partial-effect':previous&&['confirmed','expired'].includes(previous.state)?'confirmed-effect':previous?.state==='failed'?'proven-no-effect':'indeterminate';
 const after:InvitationExternalEffect=observation?.kind==='partial'?'partial-effect':observation&&['confirmed','expired'].includes(observation.kind)?'confirmed-effect':observation?.kind==='failed'?'proven-no-effect':'indeterminate';
 if((before==='partial-effect'||before==='confirmed-effect')&&after==='proven-no-effect')return {externalEffect:before,evidenceConflict:true};
 return {externalEffect:before==='confirmed-effect'||after==='confirmed-effect'?'confirmed-effect':before==='partial-effect'||after==='partial-effect'?'partial-effect':after==='proven-no-effect'?'proven-no-effect':before};
}
function sameBindingAndRegistration(receipt: InvitationReceipt, registration: InvitationRegistration, attempt: InvitationAttempt) {
  return Object.entries(registration).every(([k,v]) => (receipt.registration as unknown as Record<string, unknown>)[k] === v)
    && receipt.current !== null && Object.entries(invitationBinding(attempt)).every(([k,v]) => (receipt.current as unknown as Record<string, unknown>)[k] === v);
}
/** No default dependencies, operational entry point, external SDK, activation or
 * identity creation. The future automatic-after-registration handoff must call
 * this command with the SAME trusted request authority and revalidate it; a stored
 * original actor UUID alone is never permission to dispatch later/background.
 */
export function createAdminInvitationOrchestration(deps?: InvitationDependencies) {
  return Object.freeze({async execute(headers: HeaderFields, input: unknown, signal?: AbortSignal): Promise<InvitationResult> {
    const i = object(input);
    if (!i || !keys(i, 'command,registrationId') || !invitationUuid(i.registrationId)
      || !['invite','resend','reconcile','expire'].includes(i.command as string)) return {kind:'invalid-data'};
    const registrationId = i.registrationId, command = i.command;
    if (!deps || signal?.aborted || !Number.isSafeInteger(deps.deadlineMs) || deps.deadlineMs < 1 || deps.deadlineMs > 2_147_483_647) return {kind:'unavailable'};
    const c = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined; let attemptId = ''; let mutationSent = false; let knowledge:ReturnType<typeof effectKnowledge>={externalEffect:'indeterminate'};
    const started = performance.now(), cancel = () => c.abort();
    const stop = (): InvitationResult => mutationSent ? {kind:'uncertain',attemptId,...knowledge} : attemptId && knowledge.externalEffect!=='indeterminate'?{kind:'reconciliation-required',attemptId,...knowledge}:{kind:'unavailable'};
    const current = () => {if (c.signal.aborted || performance.now()-started >= deps.deadlineMs) throw Error('Stopped');};
    signal?.addEventListener('abort', cancel, {once:true});
    try {
      const timeout = new Promise<InvitationResult>(resolve => {c.signal.addEventListener('abort',()=>resolve(stop()),{once:true});timer=setTimeout(cancel,deps.deadlineMs);});
      const work = async (): Promise<InvitationResult> => {
        const auth = await deps.currentAccount.query(headers,c.signal); current();
        if (auth.kind !== 'current') return {kind: auth.kind === 'unavailable' ? 'unavailable' : 'unauthorized'};
        const actor = parseCurrentAccount({account:auth.account},auth.account?.userId);
        if (!actor || actor.role !== 'administrator') return {kind:'unauthorized'};
        const inspect: InvitationWrite = Object.freeze({action:'inspect',registrationId,actorUserId:actor.userId});
        const read = await deps.persist(inspect,c.signal); current();
        if (read.kind === 'terminal-refusal') return {kind:'conflict'};
        if (read.kind === 'rejected') return {kind:read.reason};
        if (read.kind !== 'committed') return {kind:'unavailable'};
        const snapshot = parseInvitationReceipt(read.receipt,inspect); if (!snapshot) return {kind:'unavailable'};
        const previous = snapshot.current;
        if (command === 'reconcile' || command === 'expire') {
          if (!previous) return {kind:'not-found'};
          attemptId = previous.attemptId; knowledge=effectKnowledge(previous);
          if (command === 'expire' ? previous.state !== 'confirmed' : !['processing','uncertain','partial'].includes(previous.state)) return {kind:'conflict'};
          const observation = outcomeFromEvidence(await deps.evidence(command === 'expire' ? 'expire' : 'resolve',previous,null,c.signal),previous); knowledge=effectKnowledge(previous,observation); current();
          if (!observation || previous.state === 'partial' && observation.kind === 'failed' || (command === 'expire' ? observation.kind !== 'expired' : !['confirmed','failed','blocked'].includes(observation.kind))) return {kind:'reconciliation-required',attemptId,...knowledge};
          const write: InvitationWrite = Object.freeze({action:command === 'expire' ? 'expire' : 'resolve',registrationId,actorUserId:actor.userId,attemptId,version:previous.version,observation});
          mutationSent=true; const saved = await deps.persist(write,c.signal); current();
          if(saved.kind==='terminal-refusal')return {kind:'reconciliation-required',attemptId,...knowledge};
          const receipt = saved.kind === 'committed' ? parseInvitationReceipt(saved.receipt,write) : null;
          if (!receipt || !sameBindingAndRegistration(receipt,snapshot.registration,previous)) return stop();
          return {kind:observation.kind,attemptId,...knowledge};
        }
        if (command === 'invite' ? previous !== null : !previous || !['failed','expired'].includes(previous.state)) return previous ? {kind:'reconciliation-required',attemptId:previous.attemptId} : {kind:'conflict'};
        const owned = previous?.authUserId ?? null;
        const observed = object(await deps.inspectIdentity(snapshot.registration,owned,c.signal)); current();
        if (!observed || !keys(observed,'authUserId,email,kind,registrationId') || observed.registrationId !== registrationId || observed.email !== snapshot.registration.email) return {kind:'unavailable'};
        if (observed.kind === 'preexisting') return {kind:'auth-reconciliation-required'};
        if (owned ? observed.kind !== 'owned' || observed.authUserId !== owned : observed.kind !== 'absent' || observed.authUserId !== null) return {kind:'unavailable'};
        attemptId=deps.newAttemptId(); if (!invitationUuid(attemptId)) return {kind:'unavailable'};
        const reserve: InvitationWrite = Object.freeze({action:'reserve',registrationId,actorUserId:actor.userId,attemptId,previousAttemptId:previous?.attemptId ?? null});
        mutationSent=true; const reserved = await deps.persist(reserve,c.signal); current();
        if (reserved.kind === 'terminal-refusal') return {kind:'conflict'};
        if (reserved.kind === 'rejected') return {kind:reserved.reason};
        if (reserved.kind !== 'committed') return stop();
        const acknowledged=parseInvitationReceipt(reserved.receipt,reserve), active=acknowledged?.current;
        if (!active || active.version !== (previous?.version ?? 0)+1 || active.authUserId !== owned
          || Object.entries(snapshot.registration).some(([key,value]) => (acknowledged.registration as unknown as Record<string, unknown>)[key] !== value)) return stop();
        // Reservation COMMIT precedes gateway invocation. Capability cannot replay.
        const binding=invitationBinding(active), dispatch=Object.freeze({}) as AdministrativeInvitationDispatch;
        dispatches.set(dispatch,{binding,authUserId:owned,signal:c.signal});
        let observation: InvitationOutcome = {kind:'uncertain',authUserId:owned};
        try {
          const raw=await deps.external.execute(dispatch,c.signal); current();
          if (dispatches.has(dispatch)) throw Error('Gateway did not consume dispatch');
          observation=outcomeFromEvidence(await deps.evidence('external',active,raw,c.signal),active) ?? observation;
          knowledge=effectKnowledge(active,observation);
          if (observation.kind === 'expired') observation={kind:'uncertain',authUserId:owned};
        } catch {current();} finally {dispatches.delete(dispatch);}
        knowledge=effectKnowledge(active,observation);
        const write: InvitationWrite=Object.freeze({action:'record',registrationId,actorUserId:actor.userId,attemptId,version:active.version,observation});
        const saved=await deps.persist(write,c.signal); current();
        if(saved.kind==='terminal-refusal')return {kind:'reconciliation-required',attemptId,...knowledge};
          const receipt = saved.kind === 'committed' ? parseInvitationReceipt(saved.receipt,write) : null;
        if (!receipt || !sameBindingAndRegistration(receipt,snapshot.registration,active)) return stop();
        return {kind:observation.kind,attemptId,...knowledge};
      };
      return await Promise.race([work(),timeout]);
    } catch {return stop();} finally {clearTimeout(timer);signal?.removeEventListener('abort',cancel);c.abort();}
  }});
}
/** PREPARATION ONLY: not permission/proof or an implemented account transition.
 * Future linking must recheck qualified attempt proof, latest version, Auth FK,
 * all CMS duplicates/disabled states, and persist one canonical registration->user
 * link before administrative counts/pagination. No account/membership is written.
 */
export interface PendingInvitationAccountHandoff {
  readonly registrationId: string; readonly attemptId: string; readonly version: number;
  readonly provenAuthUserId: string; readonly intendedRole: AccountRole;
  readonly status: 'pending_invitation'; readonly membershipAllowed: false;
}
