import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { ReadClient } from "../src/lib/supabase/readDataset.ts";
import { createPartnerAvailabilityRepository, parseAvailabilityReceipt, isAvailabilityWriteRejected, availabilityReceiptMessage } from "../src/features/partners/availabilityRepository.ts";
import { createPartnerMutationController } from "../src/features/partners/partnerMutation.ts";
import { mapPartnerRow } from "../src/features/partners/mappers.ts";
import { derivePartners } from "../src/features/partners/list.ts";
import { dispatchOfferCommand } from "../src/features/offers/offerCommands.ts";
import type { PersistedPartner } from "../src/features/partners/mappers.ts";
import type { PersistedOffer, OfferSaveContent } from "../src/features/offers/mappers.ts";
import type { createOffersWriteRepository } from "../src/features/offers/supabaseWriteRepository.ts";
import { MutationError } from "../src/lib/supabase/mutation.ts";

const id = "aaaaaaaa-0000-4000-8000-000000000001";
const receipt = { partner_id: id, available: false, changed: true, event_id: "123", deactivated: 2, schedules_cancelled: 3, unaffected: 4 };
function fixture(options: { status?: number; data?: unknown; network?: boolean; member?: boolean; replace?: boolean } = {}) {
  let replaced = false;
  const writes: { url: string; body: unknown }[] = [];
  const sdk = createClient("https://synthetic.invalid", "not-a-real-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (input, init) => {
      const url = String(input);
      if (url.includes("cms_admins")) return Response.json(options.member === false ? null : { user_id: id });
      assert.match(url, /\/rpc\/set_partner_availability$/);
      writes.push({ url, body: JSON.parse(String(init?.body)) });
      if (options.replace) replaced = true;
      if (options.network) throw new Error("private provider error");
      return Response.json("data" in options ? options.data : receipt, { status: options.status ?? 200 });
    } },
  });
  const auth: ReadClient["auth"] = {
    getSession: (async () => ({ data: { session: { user: { id }, access_token: replaced ? "replacement" : "synthetic" } }, error: null })) as ReadClient["auth"]["getSession"],
    getClaims: (async () => ({ data: { claims: { sub: id, session_id: replaced ? "bbbbbbbb-0000-4000-8000-000000000001" : "cccccccc-0000-4000-8000-000000000001" } }, error: null })) as NonNullable<ReadClient["auth"]["getClaims"]>,
  };
  return { repo: createPartnerAvailabilityRepository({ from: sdk.from.bind(sdk), rpc: sdk.rpc.bind(sdk), auth }), writes };
}

test("one explicit RPC, trusted counts, no direct Offer/Partner cascade", async () => {
  const f = fixture();
  const result = await f.repo.setAvailable(id, false);
  assert.equal(result.outcome, "confirmed");
  if (result.outcome === "confirmed") assert.deepEqual(result.receipt, receipt);
  assert.equal(f.writes.length, 1);
  assert.deepEqual(f.writes[0].body, { p_id: id, p_available: false });
});
for (const code of ["42501", "23514", "40001", "40P01"]) test(`definitive rejection ${code} is sanitized, never replayed`, async () => {
  const f = fixture({ status: 400, data: { code, message: "private provider error" } });
  await assert.rejects(f.repo.setAvailable(id, false), e => e instanceof MutationError && isAvailabilityWriteRejected(e) && !e.message.includes("private"));
  assert.equal(f.writes.length, 1);
});
for (const options of [{ network: true }, { status: 503, data: { code: "42501" } }, { data: null }, { data: { ...receipt, deactivated: -1 } }, { data: { ...receipt, available: true } }, { data: { ...receipt, event_id: null } }]) {
  test(`possible dispatch/malformed receipt stays uncertain ${JSON.stringify(options)}`, async () => {
    const f = fixture(options); const result = await f.repo.setAvailable(id, false);
    assert.equal(result.outcome, "uncertain"); assert.equal(f.writes.length, 1);
  });
}
test("unauthorized preflight sends no RPC", async () => {
  const f = fixture({ member: false }); await assert.rejects(f.repo.setAvailable(id, false)); assert.equal(f.writes.length, 0);
});
test("confirmation plus read failure remains confirmed and blocks duplicate dispatch", async () => {
  const f = fixture(); const states: string[] = [];
  const coordinator = createPartnerMutationController({ valid: async () => true, refresh: async () => false, publish: state => states.push(state) });
  const first = await coordinator.run(() => f.repo.setAvailable(id, false));
  await coordinator.run(() => f.repo.setAvailable(id, false));
  assert.equal(first?.outcome, "confirmed"); assert.deepEqual(states, ["pending", "refresh-failed"]); assert.equal(f.writes.length, 1);
});
test("uncertainty seals coordinator even when a subsequent read would succeed", async () => {
  const f = fixture({ network: true }); const states: string[] = [];
  const coordinator = createPartnerMutationController({ valid: async () => true, refresh: async () => true, publish: state => states.push(state) });
  await coordinator.run(() => f.repo.setAvailable(id, false)); await coordinator.run(() => f.repo.setAvailable(id, false));
  assert.deepEqual(states, ["pending", "uncertain"]); assert.equal(f.writes.length, 1);
});
test("receipt rejects inconsistent no-op/reactivation and projects known fields", () => {
  assert.throws(() => parseAvailabilityReceipt({ ...receipt, changed: false }, id, false));
  assert.throws(() => parseAvailabilityReceipt({ ...receipt, available: true }, id, true));
  assert.throws(() => parseAvailabilityReceipt({ ...receipt, partner_id: "bbbbbbbb-0000-4000-8000-000000000001" }, id, false));
  assert.throws(() => parseAvailabilityReceipt({ ...receipt, unaffected: Number.MAX_SAFE_INTEGER }, id, false));
  assert.deepEqual(parseAvailabilityReceipt({ ...receipt, secret: "forbidden" }, id, false), receipt);
  const noOp = parseAvailabilityReceipt({ ...receipt, changed: false, event_id: null, deactivated: 0, schedules_cancelled: 0 }, id, false);
  assert.equal(noOp.changed, false);
  assert.match(availabilityReceiptMessage(noOp), /já estava inativa/);
});
test("mapper and list use explicit availability independent of Offer counts; unknown fails conservatively", () => {
  const base = { id, name: "Synthetic", website: "synthetic.invalid", logo_path: null, logo_name: null, ever_associated: false };
  for (const available of [true, false, null]) {
    const partner = mapPartnerRow({ ...base, available });
    const list = derivePartners([partner], []);
    assert.equal(list[0].status, available === true ? "active" : available === false ? "inactive" : "unknown");
  }
  assert.throws(() => mapPartnerRow({ ...base, available: "active" as unknown as boolean }));
});
for (const available of [false, null, undefined]) test(`dispatch blocks new association/publication/activation for ${available}`, () => {
  let calls = 0;
  const repo = { save: () => { calls++; }, setEnabled: () => { calls++; }, activateScheduled: () => { calls++; } } as unknown as ReturnType<typeof createOffersWriteRepository>;
  const partner = { id, available } as PersistedPartner;
  const content: OfferSaveContent = { partnerId: id, title: "Synthetic", description: "Synthetic", publicationMode: "now", hasCoupon: false, hasExpiration: false };
  const scheduled = { ...content, id, partnerId: id, publishedAt: "2026-12-01T00:00:00Z", status: "scheduled" } as PersistedOffer;
  const data = { partners: [partner], offers: [scheduled] };
  for (const command of [{ kind: "save", id: null, content, publish: false }, { kind: "save", id: null, content, publish: true }, { kind: "activate", id }, { kind: "enabled", id, enabled: true }] as const) {
    assert.throws(() => dispatchOfferCommand(repo, command, data, {}));
  }
  assert.equal(calls, 0);
  dispatchOfferCommand(repo, { kind: "save", id, content, publish: false }, data, {});
  assert.equal(calls, 1, "unchanged historical association stays editable");
});
