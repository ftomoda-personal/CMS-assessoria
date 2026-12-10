import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyCycleEmailSnapshot } from '../server/cms/registrationCycle.ts';
import { parseLifecycleProof, createAdminUserLifecycle } from '../server/cms/adminUserLifecycle.ts';
import type { LifecycleWrite } from '../server/cms/adminUserLifecycle.ts';
const id = (n: number) => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`;
const key = 'person@example.invalid';
const snapshot = (cycles: unknown[] = [], authSubjects: string[] = []) => ({ emailKey: key, complete: true, legacyConflict: false, cycles, authSubjects });
const cycle = (n = 1, patch: Record<string, unknown> = {}) => ({ cycleId: id(n), registrationId: id(n + 10), accountUserId: null, authSubjectId: null, emailKey: key, status: 'pending_invitation', terminalState: null, consistent: true, ownership: { released: false, version: 1 }, ...patch });
const terminal = (n = 1) => cycle(n, { terminalState: 'cancelled', ownership: { released: true, version: 2 } });
const linked = (status: string = 'active') => cycle(2, { accountUserId: id(20), authSubjectId: id(20), status });
const assess: LifecycleWrite = { action: 'assess-email', actorUserId: id(90), emailKey: key };
const proof = (assessment: unknown, state: string) => ({ kind: 'email-assessment', actorUserId: id(90), state, assessment, reuse: 'blocked', reason: 'identity-and-cycle-contract-not-qualified' });
test('empty CMS snapshot distinguishes provider identity from cadastral absence', () => {
 assert.equal(classifyCycleEmailSnapshot(snapshot(), key), 'unreserved');
 assert.equal(classifyCycleEmailSnapshot(snapshot([], [id(20)]), key), 'auth-unreconciled');
});
for (const status of ['pending_invitation', 'active', 'disabled']) test(`linked ${status} occupies email without second cycle`, () => {
 const c = linked(status);
 assert.equal(classifyCycleEmailSnapshot(snapshot([c], [id(20)]), key), 'nonterminal');
 assert.notEqual(c.cycleId, c.accountUserId);
});
test('pending unlinked intent occupies email', () => assert.equal(classifyCycleEmailSnapshot(snapshot([cycle()]), key), 'nonterminal'));
test('terminal history alone has no live cadastral ownership but reuse stays blocked', () => {
 const s = snapshot([terminal()]);
 assert.equal(classifyCycleEmailSnapshot(s, key), 'terminal');
 assert.deepEqual(parseLifecycleProof(proof(s, 'terminal'), assess), { kind: 'email-assessment', state: 'terminal', reuse: 'blocked', reason: 'identity-and-cycle-contract-not-qualified' });
});
test('L01: terminal intent cannot hide a different live account cycle', () => {
 const s = snapshot([terminal(), linked()], [id(20)]);
 assert.equal(classifyCycleEmailSnapshot(s, key), 'nonterminal');
 assert.equal(parseLifecycleProof(proof(s, 'terminal'), assess), null);
 assert.equal(parseLifecycleProof(proof(s, 'nonterminal'), assess)?.kind, 'email-assessment');
 assert.equal(classifyCycleEmailSnapshot({ ...s, cycles: [...s.cycles].reverse() }, key), 'nonterminal');
});
test('L01: distinct live intent and account are inconsistent, never deduplicated', () => assert.equal(classifyCycleEmailSnapshot(snapshot([cycle(), linked()], [id(20)]), key), 'inconsistent'));
test('two live intentions conflict even with identical email and different UUIDs', () => assert.equal(classifyCycleEmailSnapshot(snapshot([cycle(), cycle(2)]), key), 'inconsistent'));
test('same canonical linked cycle appears once; duplicated source row is inconsistent', () => assert.equal(classifyCycleEmailSnapshot(snapshot([linked(), linked()], [id(20)]), key), 'inconsistent'));
test('multiple terminal cycles preserve independent history', () => assert.equal(classifyCycleEmailSnapshot(snapshot([terminal(), terminal(2)]), key), 'terminal'));
test('same Auth subject cannot inherit eligibility in two cycles', () => assert.equal(classifyCycleEmailSnapshot(snapshot([linked(), cycle(3, { accountUserId: id(20), authSubjectId: id(20) })], [id(20)]), key), 'inconsistent'));
test('same registration cannot silently belong to distinct cycles', () => assert.equal(classifyCycleEmailSnapshot(snapshot([cycle(), cycle(2, { registrationId: id(11) })]), key), 'inconsistent'));
for (const patch of [
 { status: 'active' }, { terminalState: 'deleted', ownership: { released: true, version: 2 } }, { consistent: false }, { registrationId: null, accountUserId: null }, { ownership: null },
 { ownership: { released: true, version: 2 } }, { ownership: { released: false, version: 2 } },
 { accountUserId: id(20), authSubjectId: id(21) }, { terminalState: 'deleted', status: 'active', ownership: { released: true, version: 2 } },
]) test(`inconsistent evidence blocks ${JSON.stringify(patch)}`, () => assert.equal(classifyCycleEmailSnapshot(snapshot([cycle(1, patch)]), key), 'inconsistent'));
for (const patch of [{ complete: false }, { complete: null }, { emailKey: 'other@example.invalid' }, { legacyConflict: null }, { cycles: null }, { authSubjects: null }, { authSubjects: [id(20), id(20)] }, { privileged: true }]) test(`incomplete/hostile snapshot is indeterminate ${JSON.stringify(patch)}`, () => assert.equal(classifyCycleEmailSnapshot({ ...snapshot(), ...patch }, key), null));
for (const patch of [{ cycleId: null }, { registrationId: 'bad' }, { status: 'deleted' }, { emailKey: 'other@example.invalid' }, { terminalState: 'active' }, { membership: true }]) test(`malformed cycle cannot become absence ${JSON.stringify(patch)}`, () => assert.equal(classifyCycleEmailSnapshot(snapshot([cycle(1, patch)]), key), null));
test('legacy overlap blocks even when only terminal CMS history exists', () => assert.equal(classifyCycleEmailSnapshot({ ...snapshot([terminal()]), legacyConflict: true }, key), 'inconsistent'));
test('subject missing from exact provider snapshot blocks linked account', () => assert.equal(classifyCycleEmailSnapshot(snapshot([linked()]), key), 'inconsistent'));
test('case folding does not introduce provider aliases or trim emails', () => {
 assert.equal(classifyCycleEmailSnapshot({ ...snapshot(), emailKey: 'Person@example.invalid' }, 'Person@example.invalid'), null);
 assert.equal(classifyCycleEmailSnapshot(snapshot(), 'p.erson@example.invalid'), null);
 assert.equal(classifyCycleEmailSnapshot(snapshot(), 'person+tag@example.invalid'), null);
});
test('legacy minimal proof without all-source assessment fails closed', () => {
 const { assessment: _assessment, ...old } = proof(snapshot(), 'unreserved');
 assert.equal(parseLifecycleProof(old, assess), null);
});
test('client cannot inject cycle/admission evidence into lifecycle command', async () => {
 assert.equal((await createAdminUserLifecycle().execute([], { action: 'assess-email', email: key, assessment: snapshot() })).kind, 'invalid-data');
});
test('private cycle identities/provenance are not returned with the public assessment', () => {
 const r = parseLifecycleProof(proof(snapshot([linked()], [id(20)]), 'nonterminal'), assess);
 assert.ok(r); assert.ok(!JSON.stringify(r).includes(id(20))); assert.ok(!JSON.stringify(r).includes(key));
});
test('unknown and inconsistent results never acquire reusable/admission capability', () => {
 for (const [s, state] of [[snapshot(), 'unreserved'], [snapshot([cycle(), cycle(2)]), 'inconsistent']] as const) {
  assert.equal(parseLifecycleProof(proof(s, state), assess)?.kind, 'email-assessment');
  assert.equal(parseLifecycleProof({ ...proof(s, state), reuse: 'allowed' }, assess), null);
 }
});
// These are artifact/containment checks, not simulated PostgreSQL qualification.
test('prepared evolution replaces only exact historical intent uniqueness after backfill', () => {
 const s = readFileSync('supabase/migrations/20261210000000_registration_cycle_email_ownership.sql', 'utf8');
 assert.ok(s.indexOf('insert into cms_private.registration_email_ownership') < s.indexOf('drop constraint user_registration_intents_email_key_key'));
 assert.match(s, /unique index registration_email_one_live_owner[\s\S]*where not released/);
 assert.equal((s.match(/drop constraint/g) ?? []).length, 1);
 assert.doesNotMatch(s, /drop (?:table|column)|disable (?:trigger|row level)|grant\s+(?:execute|select|usage)|delete from auth|update auth|force row level security/i);
});
test('prepared source protects identity and all CMS source commits, retires unqualified legacy', () => {
 const s = readFileSync('supabase/migrations/20261210000000_registration_cycle_email_ownership.sql', 'utf8');
 for (const name of ['public.accounts', 'public.cms_admins', 'cms_private.user_profiles', 'cms_private.user_registration_intents', 'cms_private.account_registration_links', 'cms_private.user_lifecycle_terminals']) assert.ok(s.includes(`'${name}'`));
 assert.match(s, /deferrable initially deferred/); assert.match(s, /Legacy history requires explicit reconciliation/);
 assert.match(s, /Immutable cycle identity/); assert.match(s, /version=version\+1/);
 assert.match(s, /identity-and-cycle-contract-not-qualified/); assert.match(s, /fresh-authentication-not-qualified/);
 assert.doesNotMatch(s, /on conflict\(email_key\)/);
});
test('CurrentAccount provisioning has a hard cycle prerequisite and no old-reader fallback', () => {
 for (const f of ['provision-current-account.sql', 'provision-administrative-reader.sql']) assert.match(readFileSync('server/cms/sql/' + f, 'utf8'), /select cms_private.read_cycle_account_authority\(p_actor\)/);
});
