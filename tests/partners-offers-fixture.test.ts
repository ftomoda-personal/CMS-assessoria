import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { lab, seed, id, integratedFetch, setReviewClock, reviewToday, setPartnerEnabled, availabilitySnapshot, scheduleCancellationHistory } from "./browser/partners-offers/client.ts";
const rpc = (name: string, args: unknown) => integratedFetch(`http://127.0.0.1:4179/fake-only/rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
test("fixture soft deletion excludes active and retains Partner association history", async () => {
  seed(); const active = await rpc("soft_delete_offer", { p_id: id(6) }); assert.equal(active.status, 400); assert.equal(lab.offers.length, 16);
  const draft = await rpc("soft_delete_offer", { p_id: id(5) }); assert.equal(draft.status, 200); assert.equal(await draft.json(), null); assert.equal(lab.offers.length, 15); assert.equal(lab.partners[0].ever_associated, true);
});
test("fixture preserves explicit rejection and uncertainty without deleting data", async () => {
  for (const mutation of ["rejected", "uncertain"]) { seed(); lab.mutation = mutation; const result = await rpc("soft_delete_offer", { p_id: id(5) }); assert.ok(!result.ok); assert.equal(lab.offers.length, 16); }
});
test("fixture rejects actual destinations instead of invoking network fetch", async () => { await assert.rejects(integratedFetch('https://example.invalid/fake-only/offers')); });
test("dedicated config isolates aliases, environment and entry without modifying production", () => {
  const config = readFileSync('tests/browser/partners-offers/vite.config.ts', 'utf8');
  for (const text of ['envDir: false', 'envPrefix: []', '127.0.0.1', '4181', 'src/lib/supabase/client', 'src/lib/cms/currentAccountClient', 'BACKEND DISABLED']) assert.ok(config.includes(text));
  assert.doesNotMatch(config, /transformIndexHtml|process\.env/);
  const fixture = readFileSync('tests/browser/partners-offers/fixture.tsx', 'utf8'); assert.match(fixture, /src\/app\/App/); assert.match(fixture, /SEM BACKEND/);
});
test("fixture honors requested id ordering after an appended creation", async () => {
  seed();
  const url = 'http://127.0.0.1:4179/fake-only/partners';
  await integratedFetch(url, { method: 'POST', body: JSON.stringify({ name: 'Novo fictício', website: 'novo.example.invalid' }) });
  const rows = await (await integratedFetch(url + '?order=id.asc')).json();
  const ids = rows.map((row: { id: string }) => row.id);
  assert.deepEqual(ids, [...ids].sort()); assert.equal(rows.length, 4);
});


test("review clock uses São Paulo day and publication replaces legacy fixed date", async () => {
  seed(); setReviewClock(() => new Date("2026-12-04T02:30:00Z")); assert.equal(reviewToday(), "2026-12-03");
  const result = await rpc("save_offer", { p_id: id(5), p_partner_id: id(3), p_title: "Fictícia", p_subtitle: null, p_description: "Teste", p_publication_mode: "now", p_has_coupon: false, p_coupon: null, p_has_expiration: false, p_expires_on: null, p_starts_on: null, p_publish: true });
  const row = await result.json(); assert.equal(row.starts_on, "2026-12-03"); assert.equal(row.published_at, "2026-12-04T02:30:00.000Z");
  setReviewClock(() => new Date("2027-01-01T03:00:00Z")); assert.equal(reviewToday(), "2027-01-01"); setReviewClock(() => new Date());
});
test("synthetic disable atomically inactivates active, cancels schedules, preserves other states and history", async () => {
  seed(); const before = structuredClone(lab.offers); const partners = structuredClone(lab.partners);
  const scheduled = before.find(row => row.id === id(7))!;
  assert.equal(await setPartnerEnabled(id(3), false), true);
  const draft = lab.offers.find(row => row.id === id(7))!;
  assert.equal(draft.partner_id, scheduled.partner_id); assert.equal(draft.id, scheduled.id);
  assert.deepEqual(draft, { ...scheduled, effective_status: "draft", starts_on: null, published_at: null, publication_mode: "now", enabled: true });
  assert.deepEqual(lab.offers.find(row => row.id === id(6)), { ...before.find(row => row.id === id(6)), enabled: false, effective_status: "inactive" });
  for (const row of before.filter(row => ![id(6), id(7)].includes(String(row.id)))) assert.deepEqual(lab.offers.find(next => next.id === row.id), row);
  assert.deepEqual(lab.partners, partners);
  assert.deepEqual(scheduleCancellationHistory().map(item => item.before), [scheduled]);
  assert.ok(availabilitySnapshot().disabledIds.has(id(3)));
  for (const [name, args] of [["activate_scheduled_offer", { p_id: id(7) }], ["set_offer_enabled", { p_id: id(6), p_enabled: true }], ["save_offer", { p_id: id(7), p_partner_id: id(3), p_publish: true }]] as const) assert.equal((await rpc(name, args)).status, 400);
});
test("cancelled date passes and Partner reactivation cannot restore schedule or bypass explicit publication", async () => {
  seed(); setReviewClock(() => new Date("2026-12-04T15:00:00Z"));
  try {
    const original = structuredClone(lab.offers.find(row => row.id === id(7)));
    await setPartnerEnabled(id(3), false); const disabled = structuredClone(lab.offers);
    const history = structuredClone(scheduleCancellationHistory());
    setReviewClock(() => new Date("2026-12-21T15:00:00Z")); assert.equal(reviewToday(), "2026-12-21");
    await integratedFetch("http://127.0.0.1:4179/fake-only/offers?order=id.asc"); assert.deepEqual(lab.offers, [...disabled].sort((a,b)=>String(a.id).localeCompare(String(b.id))));
    assert.equal(await setPartnerEnabled(id(3), true), true); assert.deepEqual(lab.offers, [...disabled].sort((a,b)=>String(a.id).localeCompare(String(b.id)))); assert.deepEqual(scheduleCancellationHistory(), history);
    for (const name of ["activate_scheduled_offer", "set_offer_enabled"]) assert.equal((await rpc(name, { p_id: id(7), p_enabled: true })).status, 400);
    const result = await rpc("save_offer", { p_id: id(7), p_partner_id: id(3), p_title: "Republicação explícita", p_description: "Somente dados sintéticos", p_publication_mode: "now", p_has_coupon: false, p_coupon: null, p_has_expiration: false, p_expires_on: null, p_starts_on: null, p_publish: true });
    assert.equal(result.status, 200); const row = await result.json(); assert.equal(row.effective_status, "active"); assert.equal(row.starts_on, "2026-12-21");
    assert.deepEqual(scheduleCancellationHistory()[0].before, original); assert.equal(lab.partners.find(row => row.id === id(3))?.ever_associated, true);
  } finally { setReviewClock(() => new Date()); }
});
test("pending synthetic disable commits offers, availability and cancellation history together", async () => {
  seed(); const before = structuredClone(lab.offers); lab.delayMutations = true;
  const pending = setPartnerEnabled(id(3), false);
  assert.deepEqual(lab.offers, before); assert.equal(scheduleCancellationHistory().length, 0); assert.ok(availabilitySnapshot().enabledIds.has(id(3)));
  assert.equal(await setPartnerEnabled(id(3), false), false);
  lab.delayMutations = false; lab.waiting.splice(0).forEach(resolve => resolve());
  assert.equal(await pending, true); assert.equal(scheduleCancellationHistory().length, 1); assert.ok(availabilitySnapshot().disabledIds.has(id(3)));
  assert.equal(lab.offers.find(row => row.id === id(7))?.effective_status, "draft");
});
for (const outcome of ["rejected", "uncertain"] as const) test(`synthetic lifecycle ${outcome} cannot report partial success`, async () => {
  seed(); const before = structuredClone(lab.offers); lab.mutation = outcome;
  assert.equal(await setPartnerEnabled(id(3), false), false); assert.deepEqual(lab.offers, before); assert.equal(scheduleCancellationHistory().length, 0); assert.equal(availabilitySnapshot().disabledIds.size, 0);
  if (outcome === "uncertain") { assert.equal(availabilitySnapshot().uncertain, true); lab.mutation = "confirmed"; assert.equal(await setPartnerEnabled(id(3), false), false); }
});

test("C4/C5 inactive seed cannot acquire new associations or publish; historical draft remains editable", async () => {
  seed();
  for (const partnerId of [id(2), id(4), id(999)]) {
    for (const publish of [false, true]) {
      const before = structuredClone(lab.offers);
      const result = await rpc("save_offer", { p_id: null, p_partner_id: partnerId, p_title: "Indevida", p_description: "Teste", p_publish: publish });
      assert.equal(result.status, 400); assert.deepEqual(lab.offers, before);
    }
  }
  await setPartnerEnabled(id(3), false);
  const before = structuredClone(lab.offers);
  assert.equal((await rpc("save_offer", { p_id: id(5), p_partner_id: id(3), p_title: "Não publicar", p_publish: true })).status, 400);
  assert.deepEqual(lab.offers, before);
  const edit = await rpc("save_offer", { p_id: id(5), p_partner_id: id(3), p_title: "Histórico", p_description: "Teste", p_publication_mode: "now", p_publish: false });
  assert.equal(edit.status, 200); assert.equal(lab.offers.find(row => row.id === id(5))?.partner_id, id(3));
});
test("C4 transport rechecks eligibility after pending selection becomes inactive", async () => {
  seed(); lab.delayMutations = true;
  const before = structuredClone(lab.offers);
  const pending = rpc("save_offer", { p_id: null, p_partner_id: id(3), p_title: "Corrida", p_publish: true });
  lab.delayMutations = false;
  await setPartnerEnabled(id(3), false);
  const afterDisable = structuredClone(lab.offers);
  lab.waiting.splice(0).forEach(resolve => resolve());
  assert.equal((await pending).status, 400); assert.deepEqual(lab.offers, afterDisable); assert.equal(lab.offers.length, before.length);
});

test("synthetic failed-refresh stimulus cannot apply a partial schedule cancellation", async () => {
  seed(); const before = structuredClone(lab.offers); lab.failAfterWrite = true;
  assert.equal(await setPartnerEnabled(id(3), false), false); assert.deepEqual(lab.offers, before);
  assert.equal(scheduleCancellationHistory().length, 0); assert.ok(availabilitySnapshot().enabledIds.has(id(3)));
});
