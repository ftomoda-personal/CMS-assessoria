import { syntheticUser, syntheticTransition } from './browser/ap02-data.ts';
import { runForm } from '../src/features/user-feedback/operations.ts';
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import ts from "typescript";
import { createEditController, editDirty, lifecycleBlock, validateEdit } from "../src/features/user-edit/edit.ts";
import type { EditContext, EditOutcome, EditUser, SyntheticEditCallbacks } from "../src/features/user-edit/edit.ts";
import { validatePreviewPhoto } from "../src/features/student-registration/photo.ts";
const user: EditUser = { id: "fictional", firstName: "João Pedro", lastName: "da Conceição", email: "joao@example.invalid", role: "student", status: "active", photo: null };
function setup(patch: Partial<EditUser> = {}, context: EditContext = { ownAccount: false, lastActiveAdministrator: false }, driver?: () => Promise<EditOutcome>) {
  let current:EditUser={...syntheticUser(patch.status??user.status),...user,...patch};
  const calls: unknown[] = [], completed: unknown[] = []; let returned = 0;
  const callbacks: SyntheticEditCallbacks = { save: async payload => { calls.push(payload); return runForm('edit',payload,{data:async()=>{const v=driver?await driver():'confirmed';return v==='rejected'?'blocked':v==='unknown' as EditOutcome?'uncertain':v;},photo:async()=>({state:'confirmed',storage:payload.photo.kind==='remove'?'unchanged':'confirmed',association:'confirmed',availability:payload.photo.kind==='remove'?'unavailable':'available',previous:'unknown'}),invitation:async()=> 'not-started',canInvite:()=>false}); }, disable: async () => { calls.push("disable"); const outcome=driver?await driver():"confirmed";return outcome==="confirmed"?syntheticTransition(current,"disable"):outcome; }, reactivate: async () => { calls.push("reactivate"); const outcome=driver?await driver():"confirmed";return outcome==="confirmed"?syntheticTransition(current,"reactivate"):outcome; }, delete: async () => { calls.push("delete"); const outcome=driver?await driver():"confirmed";return outcome==="confirmed"?syntheticTransition(current,"delete"):outcome; }, onReturn: () => { returned++; }, rememberUser:next=>{current=next;}, onConfirmed: (op, value) => completed.push([op, value]) };
  const c = createEditController(current, context, callbacks);
  return { c, calls, completed, returned: () => returned };
}
test("email immutable: update payload preserves separate names and photo intent", async () => {
  const { c, calls } = setup(); c.change({ firstName: " Ana María ", lastName: "" }); await c.request("save");
  assert.deepEqual(calls, [{ firstName: "Ana María",lastName:"", role: "student",photo:{kind:"keep"},dataChanged:true }]); assert.equal(c.getSnapshot().user.email, user.email);
  assert.match(readFileSync("src/features/user-edit/UserEdit.tsx", "utf8"), /value=\{state.user.email\} readOnly/);
});
test("name required, surname optional, controls and combined length validated", () => {
  const { c } = setup(); c.change({ firstName: " ", lastName: "" }); assert.equal(c.saveEligible(), false);
  c.change({ firstName: "Ana", lastName: "" }); assert.equal(c.saveEligible(), true);
  c.change({ firstName: "a".repeat(201) }); assert.equal(c.saveEligible(), false);
  c.change({ firstName: "Ana\u0000" }); assert.equal(c.saveEligible(), false);
  assert.equal(validateEdit(user, { ...user, firstName: " João ", lastName: " da Conceição " }).fields.displayName, "João da Conceição");
});
test("dirty tracks reversion and confirmed baseline, including photo removal", async () => {
  const { c } = setup({ photo: "local-portrait" }); assert.equal(c.saveEligible(), false);
  c.change({ firstName: "Ana" }); assert.equal(editDirty(c.getSnapshot().user, c.getSnapshot().draft), true);
  c.change({ firstName: user.firstName }); assert.equal(c.saveEligible(), false);
  c.change({ photo: null }); assert.equal(c.saveEligible(), true); await c.request("save"); assert.equal(c.saveEligible(), false); assert.equal(c.getSnapshot().user.photo, null);
});
test("role changes require confirmation with no effect on cancel", async () => {
  const { c, calls } = setup(); c.change({ role: "administrator" }); await c.request("save");
  assert.equal(c.getSnapshot().dialog, "save"); assert.equal(calls.length, 0); c.closeDialog(); assert.equal(c.getSnapshot().user.role, "student");
  await c.request("save"); await c.confirm(); assert.equal(c.getSnapshot().user.role, "administrator"); assert.equal(calls.length, 1);
});
for (const context of [{ ownAccount: true, lastActiveAdministrator: false }, { ownAccount: false, lastActiveAdministrator: true }]) test(`administrator protections ${JSON.stringify(context)} preserve profile editing`, async () => {
  const { c, calls } = setup({ role: "administrator" }, context);
  c.change({ role: "student" }); assert.equal(c.getSnapshot().draft.role, "administrator");
  for (const action of ["disable", "delete"] as const) { await c.request(action); assert.equal(c.getSnapshot().dialog, null); }
  c.change({ firstName: "Ana" }); await c.request("save"); assert.equal(calls.length, 1);
});
test("pending and unknown never reactivate, disable or delete, preserve original state", async () => {
  for (const status of ["pending_invitation", "future_state"]) {
    const { c, calls } = setup({ status }); for (const action of ["disable", "reactivate", "delete"] as const) await c.request(action);
    assert.equal(calls.length, 0); assert.equal(c.getSnapshot().user.status, status); assert.equal(c.getSnapshot().dialog, null);
  }
});
test("lifecycle actions require confirmation and are independent of save", async () => {
  const { c, calls } = setup(); await c.request("delete"); assert.equal(c.getSnapshot().dialog, null);
  await c.request("disable"); assert.equal(calls.length, 0); await c.confirm(); assert.equal(c.getSnapshot().user.status, "disabled");
  await c.request("reactivate"); await c.confirm(); assert.equal(c.getSnapshot().user.status, "disabled"); assert.equal(c.getSnapshot().user.lifecycle?.reactivation,"pending"); assert.deepEqual(calls, ["disable", "reactivate"]);
});
test("disabled deletion has its own callback", async () => {
  const { c, calls, completed } = setup({ status: "disabled" }); await c.request("delete"); assert.equal(c.getSnapshot().dialog, "delete"); await c.confirm(); assert.deepEqual(calls, ["delete"]); assert.equal(completed.length, 1);
});
test("unsaved fields block lifecycle without losing edited data", async () => {
  const { c, calls } = setup(); c.change({ lastName: "Outro" }); await c.request("disable"); assert.equal(c.getSnapshot().dialog, null); assert.equal(calls.length, 0); assert.equal(c.getSnapshot().draft.lastName, "Outro");
  assert.match(lifecycleBlock(c.getSnapshot(), { ownAccount: false, lastActiveAdministrator: false }, "disable")!, /Salve ou descarte/);
});
test("cancel clean returns; dirty cancel can continue or discard without applying", async () => {
  const { c, returned, calls } = setup(); c.cancel(); assert.equal(returned(), 1); c.change({ firstName: "Ana" }); c.cancel(); assert.equal(c.getSnapshot().dialog, "discard"); c.closeDialog(); assert.equal(c.getSnapshot().draft.firstName, "Ana");
  c.cancel(); await c.confirm(); assert.equal(returned(), 2); assert.equal(c.getSnapshot().draft.firstName, user.firstName); assert.equal(calls.length, 0);
});
test("synchronous processing lock prevents duplicate and concurrent operations", async () => {
  let release!: (outcome: EditOutcome) => void;
  const { c, calls, returned } = setup({}, undefined, () => new Promise(resolve => { release = resolve; }));
  c.change({ firstName: "Ana" }); const running = c.request("save"); await c.request("save"); await c.request("disable"); c.change({ firstName: "Changed" }); c.cancel();
  assert.equal(calls.length, 1); assert.equal(returned(), 0); assert.equal(c.getSnapshot().draft.firstName, "Ana"); release("confirmed"); await running;
});
for (const outcome of ["failed", "rejected"] as const) test(`${outcome} preserves fields and permits deliberate retry`, async () => {
  const { c, calls } = setup({}, undefined, async () => outcome); c.change({ firstName: "Ana" }); await c.request("save"); assert.equal(c.getSnapshot().draft.firstName, "Ana"); assert.equal(c.getSnapshot().user.firstName, user.firstName); assert.equal(c.saveEligible(), true); await c.request("save"); assert.equal(calls.length, 2);
});
for (const driver of [async () => "uncertain" as const, async () => { throw new Error("synthetic"); }, async () => "unknown" as EditOutcome]) test("uncertain/throws/unknown lock all operations without claiming success", async () => {
  const { c, calls, completed, returned } = setup({}, undefined, driver); c.change({ firstName: "Ana" }); await c.request("save");
  assert.equal(c.getSnapshot().outcome, "uncertain"); await c.request("save"); await c.request("disable"); c.cancel(); c.change({ firstName: "Outro" }); assert.equal(calls.length, 1); assert.equal(completed.length, 0); assert.equal(returned(), 0); assert.equal(c.getSnapshot().draft.firstName, "Ana");
});
test("photo validator accepts matching PNG/JPEG and rejects invalid replacement", async () => {
  const png = new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0])], "fictional.png", { type: "image/png" });
  const jpeg = new File([new Uint8Array([255,216,255,0])], "fictional.jpeg", { type: "image/jpeg" });
  assert.equal(await validatePreviewPhoto(png), undefined); assert.equal(await validatePreviewPhoto(jpeg), undefined);
  for (const file of [new File(["invalid"], "bad.png", { type: "image/png" }), new File(["svg"], "bad.svg", { type: "image/svg+xml" }), new File([new Uint8Array(2 * 1024 * 1024 + 1)], "huge.png", { type: "image/png" })]) assert.ok(await validatePreviewPhoto(file));
});
test("runtime graph has no operational transport, auth, storage or environment dependencies", () => {
  const visited = new Set<string>();
  function visit(file: string) {
    if (visited.has(file)) return; visited.add(file); const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /\b(fetch|XMLHttpRequest|WebSocket)\s*\(|localStorage|sessionStorage|import\.meta\.env|process\.env/);
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    for (const node of ast.statements) {
      if (!ts.isImportDeclaration(node) || node.importClause?.isTypeOnly) continue;
      const name = (node.moduleSpecifier as ts.StringLiteral).text; if (name.endsWith(".css")) continue;
      assert.doesNotMatch(name, /supabase|server\/|useAuth|routes|fakeClient/);
      if (name.startsWith(".")) { const path = resolve(dirname(file), name); visit(/\.tsx?$/.test(path) ? path : existsSync(path + ".tsx") ? path + ".tsx" : path + ".ts"); }
      else assert.ok(["react", "react-dom/client", "@ftomoda/spectra-design-system", "lucide-react"].includes(name));
    }
  }
  visit(resolve("tests/browser/user-edit-fixture.tsx"));
});
