import {externalDestination,resolveOfferDestination} from '../../src/features/offers/destination.ts';
import type { HeaderFields } from '../als/bearer.ts';
import { currentCycleSession } from './currentAccount.ts';
import type { createCurrentAccountService } from './currentAccount.ts';
import { parseCurrentAccount } from '../../src/features/accounts/currentAccount.ts';
import type { CatalogOffer, StudentCatalogState } from '../../src/features/student-catalog/presentation.ts';
import { STUDENT_CATALOG_SQL } from './studentCatalogQuery.ts';

/** Trusted server-only composition. A callback is not authentication: bind the
 * existing verified current-account service and a separately qualified student
 * database channel. Never accept dependencies, actor, account or SQL from HTTP.
 * No default client/transport/credential/environment or administrative repository.
 */
export interface StudentCatalogDependencies {
  readonly currentAccount: Pick<ReturnType<typeof createCurrentAccountService>, 'query'>;
  readonly deadlineMs: number;
  /** Trusted server-side public-logo resolver; no default Storage binding. */
  readonly resolvePartnerLogo?: (path: string) => string | null;
  /** Execute the exact single statement on a coherent, current database snapshot.
   * Return only after confirmed statement completion, with the whole result.
   * Errors/partial reads must throw, never become an empty catalogue.
   * Principal, TLS, transaction policy and ACL qualification remain prerequisites
   * to binding a real implementation; this module grants no database authority.
   */
  readonly readSnapshot: (statement: Readonly<{ text: string; values: readonly [string,string,string,string,string] }>, signal: AbortSignal) => Promise<unknown>;
}
export type StudentCatalogResult =
  | { readonly kind: 'ready'; readonly offers: readonly CatalogOffer[] }
  | { readonly kind: 'unauthenticated' | 'forbidden' | 'unavailable' };
const unavailable = Object.freeze({ kind: 'unavailable' } as const);
const record = (v: unknown): Record<string, unknown> | null => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) && v !== '00000000-0000-0000-0000-000000000000';
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const statuses = new Set(['active', 'inactive', 'draft', 'scheduled', 'expired']);
function project(value: unknown, resolveLogo?: (path:string)=>string|null): CatalogOffer | null {
  const row = record(value);
  if (!row || !uuid(row.id) || !statuses.has(row.status as string)
    || typeof row.partnerAvailable !== 'boolean' || typeof row.enabled !== 'boolean'
    || !(row.deletedAt === null || text(row.deletedAt))
    || !(row.publishedAt === null || text(row.publishedAt))) throw Error('Invalid catalogue evidence');
  if (row.status !== 'active' || !row.partnerAvailable || !row.enabled || row.deletedAt !== null || row.publishedAt === null) return null;
  if (!text(row.title) || !text(row.description) || !text(row.partnerName)
    || !(row.subtitle === null || typeof row.subtitle === 'string')
    || !/^\d{4}-\d{2}-\d{2}T/.test(row.publishedAt as string)
    || !Number.isFinite(Date.parse(row.publishedAt as string))) throw Error('Invalid catalogue content');
  // Output is an explicit allowlist. Never spread source/account/partner records.
  return Object.freeze({ id: row.id, title: row.title, subtitle: row.subtitle ?? undefined,
    description: row.description, partnerName: row.partnerName,
    partnerLogoUrl: text(row.partnerLogoPath) && resolveLogo ? externalDestination(resolveLogo(row.partnerLogoPath)) ?? undefined : undefined,
    coupon: row.hasCoupon === true && text(row.coupon) ? row.coupon : undefined,
    destinationUrl: resolveOfferDestination(typeof row.destinationUrl === "string" ? row.destinationUrl : row.destinationUrl == null ? undefined : "INVALID", row.partnerWebsite) ?? undefined,
    status: 'active', publishedAt: row.publishedAt as string });
}

export function createStudentCatalogReader(deps?: StudentCatalogDependencies) {
  return Object.freeze({ async query(headers: HeaderFields, signal?: AbortSignal): Promise<StudentCatalogResult> {
    if (!deps || !Number.isSafeInteger(deps.deadlineMs) || deps.deadlineMs < 1 || deps.deadlineMs > 2_147_483_647 || signal?.aborted) return unavailable;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => controller.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    const started = performance.now();
    const current = () => { if (controller.signal.aborted || performance.now() - started >= deps.deadlineMs) throw Error('Unavailable'); };
    try {
      const stopped = new Promise<StudentCatalogResult>(resolve => {
        controller.signal.addEventListener('abort', () => resolve(unavailable), { once: true });
        timer = setTimeout(cancel, deps.deadlineMs);
      });
      const work = async (): Promise<StudentCatalogResult> => {
        current();
        const auth = await deps.currentAccount.query(headers, controller.signal); current();
        if (!auth || auth.kind !== 'current') {
          return auth?.kind === 'unauthenticated' || auth?.kind === 'forbidden' ? { kind: auth.kind } : unavailable;
        }
        const account = parseCurrentAccount({ account: auth.account }, auth.account?.userId); // Validate even trusted adapter output.
        if (!account) return unavailable;
        if (account.role !== 'student') return { kind: 'forbidden' };
        const admission=currentCycleSession(auth.account);if(!admission||admission.subjectId!==account.userId)return unavailable;
        const statement = Object.freeze({ text: STUDENT_CATALOG_SQL, values: Object.freeze([account.userId,admission.sessionId,admission.cycleId,admission.generation,admission.epoch] as const) });
        const snapshot = record(await deps.readSnapshot(statement, controller.signal)); current();
        if (!snapshot || snapshot.actorUserId !== account.userId || !Array.isArray(snapshot.offers)||!record(snapshot.admission)||Object.entries(admission).some(([k,v])=>record(snapshot.admission)?.[k]!==v)) return unavailable;
        if (snapshot.account === null) return { kind: 'forbidden' };
        const raw = record(snapshot.account);
        if (!raw || !uuid(raw.userId) || !['student', 'administrator'].includes(raw.role as string)
          || !['active', 'pending_invitation', 'disabled'].includes(raw.status as string)) return unavailable;
        if (raw.userId !== account.userId || raw.role !== 'student' || raw.status !== 'active') return { kind: 'forbidden' };
        if (snapshot.membership !== null) return record(snapshot.membership) && uuid(record(snapshot.membership)?.userId) ? { kind: 'forbidden' } : unavailable;
        const seen = new Set<string>();
        const offers: CatalogOffer[] = [];
        for (const value of snapshot.offers) {
          const offer = project(value,deps.resolvePartnerLogo);
          if (offer) { if (seen.has(offer.id)) return unavailable; seen.add(offer.id); offers.push(offer); }
        }
        current();
        return Object.freeze({ kind: 'ready', offers: Object.freeze(offers) });
      };
      return await Promise.race([work(), stopped]);
    } catch { return unavailable; }
    finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); controller.abort(); }
  } });
}

/** Explicit future presentation adaptation, without wiring an operational route.
 * Any denial/unavailability discards the previous dataset; never fixture fallback.
 */
export function studentCatalogPresentation(result: StudentCatalogResult): StudentCatalogState {
  return result.kind === 'ready' ? { kind: 'ready', offers: result.offers }
    : result.kind === 'unavailable' ? { kind: 'error' } : { kind: 'unavailable' };
}
