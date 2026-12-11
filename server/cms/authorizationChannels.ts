/** I04 source closure inventory. No runtime, credential, endpoint or grant.
 * Owner-only historical coordinators are synthetic/internal contracts; an
 * initial CurrentAccount lookup never upgrades them to a protected write seam.
 */
export const authorizationChannels = Object.freeze({
 'current-account': 'session-snapshot',
 'student-catalog': 'session-snapshot',
 'cycle-access': 'transactional-session-gate',
 'administrative-registration': 'contained-owner-only',
 'invitation-reconciliation': 'contained-owner-only',
 'administrative-protection-legacy': 'blocked-legacy',
 'profile-photo': 'contained-owner-only',
 'administrative-user-reader': 'blocked-legacy',
 'administrative-user-editor': 'blocked-legacy',
 'administrative-lifecycle': 'contained-owner-only',
 'partners-rest-rpc': 'blocked-legacy',
 'offers-rest-rpc': 'blocked-legacy',
 'storage-partner-logo-write': 'blocked-legacy',
 'provisioning-legacy': 'blocked-legacy',
 'revocation-legacy': 'contained-owner-only',
} as const);
export type AuthorizationChannel = keyof typeof authorizationChannels;
/** This is a denial, never a capability/predicate authorizing later work. */
export function blockedChannelResult(channel:unknown):Readonly<{kind:'unavailable'|'forbidden'}> {
 return Object.freeze({kind:typeof channel==='string'&&Object.hasOwn(authorizationChannels,channel)?'unavailable':'forbidden'});
}
