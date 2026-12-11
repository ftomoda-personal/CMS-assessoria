import { blockedChannelResult } from './authorizationChannels.ts';
import type { HeaderFields } from '../als/bearer.ts';
import type { createCurrentAccountService } from './currentAccount.ts';

const administrativeOperations = [
  'partners:read', 'partners:create', 'partners:update', 'partners:delete',
  'offers:read', 'offers:save', 'offers:set-enabled', 'offers:activate-scheduled', 'offers:soft-delete',
] as const;

type AdministrativeOperation = typeof administrativeOperations[number];
type Authorization =
  | { readonly kind: 'unauthenticated' | 'forbidden' | 'unavailable' };

/** I04: legacy forwarding remains explicitly unavailable after authentication.
 * A future binding must revalidate session/cycle/epoch and target atomically.
 * This function never authorizes legacy REST/RPC operations or returns an actor
 * capability for a later independent write.
 */
export function createAdministrativeOperationAuthority(
  currentAccount: Pick<ReturnType<typeof createCurrentAccountService>, 'query'>,
) {
  const permissions: ReadonlySet<string> = new Set(administrativeOperations);
  return async (operation: AdministrativeOperation, headers: HeaderFields, signal: AbortSignal): Promise<Authorization> => {
    if (!permissions.has(operation)) return { kind: 'forbidden' };
    try {
      const result = await currentAccount.query(headers, signal);
      if (signal.aborted) return { kind: 'unavailable' };
      if (result.kind !== 'current') return { kind: result.kind };
      if (result.account.role !== 'administrator' || result.account.status !== 'active') return { kind: 'forbidden' };
      // UID-only forwarding into old REST/RPC cannot carry transactional admission.
      return blockedChannelResult(operation.startsWith('partners:')?'partners-rest-rpc':'offers-rest-rpc');
    } catch {
      return { kind: 'unavailable' };
    }
  };
}
