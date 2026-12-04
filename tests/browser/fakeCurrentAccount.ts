import { fakeFetch, supabase, lab } from './fakeClient.ts';
import type { CurrentAccountLookup } from '../../src/features/accounts/currentAccount.ts';
/** Offline browser transport replacement only; never creates a client or socket. */
export async function loadCurrentAccount(_token: string, expectedUserId: string, signal: AbortSignal): Promise<CurrentAccountLookup> {
  try {
    const response = await fakeFetch('http://127.0.0.1:4179/fake-only/cms_admins', { signal });
    const membership = await response.json();
    const { data } = await supabase.auth.getSession();
    if (signal.aborted) return { kind: 'unavailable' };
    if (!data.session) return { kind: 'unauthenticated' };
    if (data.session.user.id !== expectedUserId || lab.accountStatus !== 'active') return { kind: 'forbidden' };
    if (lab.accountRole === 'administrator' ? membership?.user_id !== expectedUserId : membership !== null) return { kind: 'forbidden' };
    return { kind: 'current', account: { userId: expectedUserId, role: lab.accountRole, status: 'active' } };
  } catch { return { kind: 'unavailable' }; }
}
