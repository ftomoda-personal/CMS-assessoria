import { invitationUuid } from './adminInvitationOrchestration.ts';
import { registrationEmailKey } from './adminUserRegistration.ts';

export type CycleEmailState = 'nonterminal' | 'terminal' | 'auth-unreconciled' | 'inconsistent' | 'unreserved';
const record = (v: unknown): Record<string, unknown> | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
const exact = (v: Record<string, unknown>, keys: string) => Object.keys(v).sort().join() === keys;
const nullableUuid = (v: unknown) => v === null || invitationUuid(v);

/** Private DB snapshot, NOT caller evidence or identity reconciliation. All rows
 * are cycles, never deduplicated by email. profile_id is the existing immutable
 * cycle ID. NULL return means malformed/incomplete/indeterminate evidence.
 * Even unreserved/terminal NEVER authorizes registration, linking or admission. */
export function classifyCycleEmailSnapshot(raw: unknown, emailKey: string): CycleEmailState | null {
 const s = record(raw);
 if (!s || !exact(s, 'authSubjects,complete,cycles,emailKey,legacyConflict') || s.complete !== true
  || s.emailKey !== emailKey || registrationEmailKey(emailKey) !== emailKey || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailKey)
  || emailKey.length > 254 || typeof s.legacyConflict !== 'boolean' || !Array.isArray(s.cycles) || !Array.isArray(s.authSubjects)
  || s.authSubjects.some(v => !invitationUuid(v)) || new Set(s.authSubjects).size !== s.authSubjects.length) return null;
 const cycles = new Set<string>(), registrations = new Set<string>(), accounts = new Set<string>();
 let live = 0, terminal = 0, inconsistent = s.legacyConflict;
 for (const rawCycle of s.cycles) {
  const c = record(rawCycle);
  if (!c || !exact(c, 'accountUserId,authSubjectId,consistent,cycleId,emailKey,ownership,registrationId,status,terminalState')
   || !invitationUuid(c.cycleId) || !nullableUuid(c.registrationId) || !nullableUuid(c.accountUserId) || !nullableUuid(c.authSubjectId)
   || c.emailKey !== emailKey || typeof c.consistent !== 'boolean'
   || !['pending_invitation', 'active', 'disabled'].includes(c.status as string)
   || (c.terminalState !== null && c.terminalState !== 'deleted' && c.terminalState !== 'cancelled')) return null;
  if (cycles.has(c.cycleId)) inconsistent = true;
  cycles.add(c.cycleId);
  for (const [value, seen] of [[c.registrationId, registrations], [c.accountUserId, accounts]] as const) {
   if (typeof value === 'string') { if (seen.has(value)) inconsistent = true; seen.add(value); }
  }
  if (!c.consistent || (c.registrationId === null && c.accountUserId === null)
   || (c.accountUserId === null && c.status !== 'pending_invitation')
   || (c.terminalState === 'deleted' && c.status !== 'disabled')
   || (c.terminalState === 'cancelled' && c.status !== 'pending_invitation')
   || c.accountUserId !== c.authSubjectId
   || (c.authSubjectId !== null && !s.authSubjects.includes(c.authSubjectId))) inconsistent = true;
  const o = record(c.ownership);
  if (!o || !exact(o, 'released,version') || typeof o.released !== 'boolean'
   || o.version !== (o.released ? 2 : 1) || o.released !== (c.terminalState !== null)) inconsistent = true;
  if (c.terminalState === null) live++;
  else { terminal++; if (c.status === 'active') inconsistent = true; }
 }
 if (inconsistent || live > 1) return 'inconsistent';
 return live === 1 ? 'nonterminal' : terminal > 0 ? 'terminal' : s.authSubjects.length > 0 ? 'auth-unreconciled' : 'unreserved';
}
