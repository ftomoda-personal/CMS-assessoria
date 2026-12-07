import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { dispatchOfferCommand } from "../src/features/offers/offerCommands.ts";
import type { createOffersWriteRepository } from "../src/features/offers/supabaseWriteRepository.ts";
import type { PersistedOffer, OfferSaveContent } from "../src/features/offers/mappers.ts";
import type { PersistedPartner } from "../src/features/partners/mappers.ts";
import { createPartnerMutationController } from "../src/features/partners/partnerMutation.ts";
import type { OfferWriteResult, OfferDeleteResult } from "../src/features/offers/supabaseWriteRepository.ts";
import { MutationError, parsePersistedUuid } from "../src/lib/supabase/mutation.ts";
const id = "00000000-0000-0000-0000-000000000001";
const partner = { id, available: true } as PersistedPartner;
const content: OfferSaveContent = { partnerId: id, title: "Title", description: "Description", publicationMode: "now", hasCoupon: false, hasExpiration: false };
function fixture(status: PersistedOffer["status"] = "draft") {
 const calls: unknown[][] = [];
 const repo = { save: async (...args: unknown[]) => { calls.push(["save", ...args]); }, setEnabled: async (...args: unknown[]) => { calls.push(["enabled", ...args]); }, activateScheduled: async (...args: unknown[]) => { calls.push(["activate", ...args]); } } as unknown as ReturnType<typeof createOffersWriteRepository>;
 const offer = { ...content, id, status, enabled: true, publishedAt: status === "draft" ? undefined : "2026-10-14T00:00:00Z" } as PersistedOffer;
 return { calls, repo, data: { partners: [partner], offers: [offer] } };
}
for (const [label, target, publish, mode] of [["draft create", null, false, "now"], ["draft edit", id, false, "now"], ["immediate publication", null, true, "now"], ["schedule publication", null, true, "scheduled"]] as const) test(label, async () => { const f = fixture(); await dispatchOfferCommand(f.repo, { kind: "save", id: target, publish, content: { ...content, publicationMode: mode, startsOn: mode === "scheduled" ? "2026-10-20" : undefined } }, f.data, {}); assert.equal(f.calls[0][0], "save"); assert.deepEqual(f.calls[0][2], { id: target, publish }); });
for (const enabled of [true, false]) test(`enabled ${enabled}`, async () => { const f = fixture("active"); await dispatchOfferCommand(f.repo, { kind: "enabled", id, enabled }, f.data, {}); assert.deepEqual(f.calls[0].slice(0, 3), ["enabled", id, enabled]); });
test("scheduled activation uses dedicated RPC adapter", async () => { const f = fixture("scheduled"); await dispatchOfferCommand(f.repo, { kind: "activate", id }, f.data, {}); assert.equal(f.calls[0][0], "activate"); });
test("expired enable preserves dates and does not calculate status", async () => { const f = fixture("expired"); await dispatchOfferCommand(f.repo, { kind: "enabled", id, enabled: true }, f.data, {}); assert.equal(f.data.offers[0].status, "expired"); assert.equal(f.calls[0][0], "enabled"); assert.throws(() => dispatchOfferCommand(f.repo, { kind: "activate", id }, f.data, {})); });
test("published association locked", () => { const f = fixture("active"); f.data.partners.push({ id: "00000000-0000-0000-0000-000000000002", available: true } as PersistedPartner); assert.throws(() => dispatchOfferCommand(f.repo, { kind: "save", id, publish: false, content: { ...content, partnerId: f.data.partners[1].id } }, f.data, {})); assert.equal(f.calls.length, 0); });
test("draft association can change to another persisted Partner", async () => { const f = fixture(); f.data.partners.push({ id: "00000000-0000-0000-0000-000000000002", available: true } as PersistedPartner); await dispatchOfferCommand(f.repo, { kind: "save", id, publish: false, content: { ...content, partnerId: f.data.partners[1].id } }, f.data, {}); assert.equal(f.calls.length, 1); });
for (const partnerId of ["mock-id", "00000000-0000-0000-0000-000000000002", undefined]) test(`invalid publication partner ${partnerId}`, () => { const f = fixture(); assert.throws(() => dispatchOfferCommand(f.repo, { kind: "save", id: null, publish: true, content: { ...content, partnerId } }, f.data, {})); assert.equal(f.calls.length, 0); });
test("missing target cannot dispatch", () => { const f = fixture(); f.data.offers = []; assert.throws(() => dispatchOfferCommand(f.repo, { kind: "enabled", id, enabled: true }, f.data, {})); assert.equal(f.calls.length, 0); });
test("no table write, Storage or verification bypass", () => { const command = readFileSync("src/features/offers/offerCommands.ts", "utf8"); const form = readFileSync("src/features/offers/components/OfferForm.tsx", "utf8"); assert.doesNotMatch(command + form, /\.from\(|\.insert\(|\.update\(|\.upload\(|verifyLogo/); });

test("UI and dispatcher do not assign authoritative Offer status", () => {
 for (const path of ["src/features/offers/offerCommands.ts", "src/features/offers/components/OfferForm.tsx"]) {
  const source = readFileSync(path, "utf8");
  assert.doesNotMatch(source, /setStatus\s*\(|activatedOffer\s*\(|from ["'][^"']*\/(?:repository|activation)["']/);
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, path.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  function inspect(node: ts.Node) {
   if (ts.isPropertyAssignment(node)) assert.notEqual(node.name.getText(file).replace(/["']/g, ""), "status");
   if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
    const target = node.left;
    if (ts.isPropertyAccessExpression(target)) assert.notEqual(target.name.text, "status");
    if (ts.isElementAccessExpression(target)) assert.notEqual(target.argumentExpression.getText(file).replace(/["']/g, ""), "status");
   }
   ts.forEachChild(node, inspect);
  }
  inspect(file);
 }
});

for (const status of ["draft", "scheduled", "expired", "inactive"] as const) test(`delete ${status} routes once, preserves history and forwards outcome`, async () => {
 const f = fixture(status);
 const before = structuredClone(f.data);
 const result: OfferDeleteResult = { outcome: "confirmed", operation: "delete", id: parsePersistedUuid(id), cleanup: { state: "not-needed" } };
 f.repo.softDelete = async (target, options) => { f.calls.push(["delete", target, options]); return result; };
 const options = { signal: new AbortController().signal };
 assert.equal(await dispatchOfferCommand(f.repo, { kind: "delete", id }, f.data, options), result);
 assert.deepEqual(f.calls, [["delete", id, options]]);
 assert.deepEqual(f.data, before);
});

test("active Offer deletion is rejected before invoking any repository method", () => {
 const f = fixture("active");
 f.repo.softDelete = async () => { assert.fail("active delete must not reach adapter"); };
 assert.throws(() => dispatchOfferCommand(f.repo, { kind: "delete", id }, f.data, {}), error => error instanceof MutationError && error.kind === "domain");
 assert.equal(f.calls.length, 0);
});

for (const outcome of ["confirmed", "uncertain"] as const) test(`delete ${outcome} through dispatcher and shared coordinator`, async () => {
 const f = fixture("inactive");
 const before = structuredClone(f.data);
 const result: OfferDeleteResult = outcome === "confirmed"
  ? { outcome, operation: "delete", id: parsePersistedUuid(id), cleanup: { state: "not-needed" } }
  : { outcome, id: parsePersistedUuid(id), error: new MutationError("uncertain") };
 let calls = 0, refreshes = 0;
 f.repo.softDelete = async () => { calls++; return result; };
 const states: string[] = [];
 const coordinator = createPartnerMutationController({ valid: async () => true, refresh: async () => { refreshes++; return false; }, publish: state => states.push(state) });
 const dispatch = () => dispatchOfferCommand(f.repo, { kind: "delete", id }, f.data, {});
 assert.equal(await coordinator.run(dispatch), outcome === "confirmed" ? result : undefined);
 await coordinator.run(dispatch);
 assert.equal(calls, 1);
 assert.equal(refreshes, outcome === "confirmed" ? 1 : 0);
 assert.deepEqual(states, ["pending", outcome === "confirmed" ? "refresh-failed" : "uncertain"]);
 assert.deepEqual(f.data, before);
});

test("incomplete draft dispatcher contract forwards nullable Partner and empty fields", async () => {
 const f = fixture();
 const incomplete = { ...content, partnerId: undefined, title: "", description: "", hasCoupon: true, coupon: undefined, hasExpiration: true, expiresOn: undefined };
 await dispatchOfferCommand(f.repo, { kind: "save", id: null, publish: false, content: incomplete }, f.data, {});
 assert.deepEqual(f.calls[0], ["save", incomplete, { id: null, publish: false }, {}]);
});

// Exercise Offer results through the same coordinator used by the provider.

for (const scenario of ["duplicate", "rejected", "uncertain", "refresh-failed", "logout", "replacement"]) test(`Offer orchestration ${scenario}`, async () => {
 const states: string[] = []; let dispatches = 0; let resolve!: (result: OfferWriteResult) => void;
 const c = createPartnerMutationController({ valid: async () => true, refresh: async () => scenario !== "refresh-failed", publish: state => states.push(state) });
 const result = { outcome: "confirmed", operation: "persist", id, refresh: { state: "completed" }, cleanup: { state: "not-needed" } } as unknown as OfferWriteResult;
 const dispatch = async () => { dispatches++; if (scenario === "rejected") throw new Error("rejection"); if (scenario === "uncertain") return { outcome: "uncertain" } as OfferWriteResult; return new Promise<OfferWriteResult>(r => { resolve = r; }); };
 const run = c.run(dispatch); await Promise.resolve(); await Promise.resolve();
 if (scenario === "duplicate") await c.run(dispatch);
 if (scenario === "logout" || scenario === "replacement") c.invalidate();
 if (resolve) resolve(result); await run;
 if (scenario === "uncertain") await c.run(dispatch);
 assert.equal(dispatches, 1);
 assert.equal(states.at(-1), scenario === "logout" || scenario === "replacement" ? "pending" : scenario === "duplicate" ? "confirmed" : scenario);
});
