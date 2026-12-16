import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as spectra from "@ftomoda/spectra-design-system";
import ts from "typescript";
import { validatePreviewPhoto, photoPreviewMaxBytes } from "../src/features/student-registration/photo.ts";
import { adaptUserRegistration, createRegistrationController, validateStudentRegistration, registrationFeedback } from "../src/features/student-registration/form.ts";
import type { SyntheticRegistrationOutcome } from "../src/features/student-registration/form.ts";
import { createSyntheticRegistrationDriver, fictionalStudent } from "./browser/student-registration-data.ts";
const require = createRequire(import.meta.url);
function loadTsx(file: string): Record<string, unknown> {
  const source = readFileSync(file, "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const module = { exports: {} };
  const localRequire = (name: string): unknown => name === "@ftomoda/spectra-design-system" ? spectra : name.endsWith(".css") ? {} : name.startsWith(".")
    ? name.endsWith(".ts") ? require(resolve(dirname(file), name)) : loadTsx(resolve(dirname(file), name + ".tsx")) : require(name);
  new Function("require", "module", "exports", code)(localRequire, module, module.exports);
  return module.exports;
}
const { UserRegistrationForm } = loadTsx(resolve("src/features/student-registration/StudentRegistrationForm.tsx")) as { UserRegistrationForm: typeof import("../src/features/student-registration/StudentRegistrationForm.tsx").UserRegistrationForm };

test("renders only documented required fields with associated labels and a synthetic submit", () => {
  const output = renderToStaticMarkup(createElement(UserRegistrationForm, { gateway: {data:async()=> 'confirmed' as const,photo:async()=>({state:'confirmed' as const,storage:'confirmed' as const,association:'confirmed' as const,availability:'available' as const,previous:'unknown' as const}),invitation:async()=> 'confirmed' as const,canInvite:()=>true},onComplete:()=>{}, onCancel: () => {} }));
  assert.equal((output.match(/type="radio"/g) ?? []).length, 2);
  for (const name of ["firstName", "lastName", "email"]) assert.ok(output.includes(`name="${name}"`));
  assert.equal((output.match(/required=""/g) ?? []).length, 2);
  assert.match(output, /<input[^>]*checked=""[^>]*value="student"/);
  assert.match(output, /type="submit"[^>]*disabled=""/);
  assert.match(output, /Nome/); assert.match(output, /E-mail/);
  assert.match(output, /<label[^>]*for="[^"]+"/);
  assert.match(output, /Salvar/);
  assert.doesNotMatch(output, /type="password"|<select/);
});

test("matches existing trim, case preservation, lengths, name controls and email rules", () => {
  assert.deepEqual(validateStudentRegistration({ displayName: "  Aluno  ", email: "  Aluno+Teste@example.invalid  " }), { fields: { displayName: "Aluno", email: "Aluno+Teste@example.invalid" }, errors: {} });
  for (const displayName of ["", "  ", "a".repeat(201), "a\u0000b", "a\u007fb"]) assert.ok(validateStudentRegistration({ ...fictionalStudent, displayName }).errors.displayName);
  assert.equal(validateStudentRegistration({ ...fictionalStudent, displayName: "a".repeat(200) }).errors.displayName, undefined);
  for (const email of ["", "a@", "a@b", "a b@example.invalid", "a".repeat(255) + "@example.invalid"]) assert.ok(validateStudentRegistration({ ...fictionalStudent, email }).errors.email);
  const email254 = "a".repeat(238) + "@example.invalid";
  assert.equal(email254.length, 254);
  assert.equal(validateStudentRegistration({ ...fictionalStudent, email: email254 }).errors.email, undefined);
});

test("invalid fields never invoke driver", async () => {
  const driver = createSyntheticRegistrationDriver(), controller = createRegistrationController(driver.submit);
  await controller.run({ displayName: "", email: "bad" });
  assert.equal(driver.getCalls(), 0); assert.equal(controller.getSnapshot(), "idle");
});

for (const result of ["confirmed", "rejected", "failed", "uncertain"] as const) test(`pending, duplicate guard and ${result} observation`, async () => {
  const driver = createSyntheticRegistrationDriver(), controller = createRegistrationController(driver.submit);
  const transitions: string[] = [], unsubscribe = controller.subscribe(() => transitions.push(controller.getSnapshot()));
  const input = { ...fictionalStudent };
  const work = controller.run(input);
  assert.equal(controller.getSnapshot(), "pending");
  await controller.run(input); assert.equal(driver.getCalls(), 1);
  driver.complete(result); await work;
  assert.equal(controller.getSnapshot(), result); assert.deepEqual(input, fictionalStudent);
  assert.deepEqual(transitions, ["pending", result]); unsubscribe();
  if (result === "confirmed" || result === "uncertain") { await controller.run(input); assert.equal(driver.getCalls(), 1); }
});

test("explicit synthetic failed/rejected recovery keeps fields, no automatic replay", async () => {
  let calls = 0;
  const controller = createRegistrationController(async fields => { assert.deepEqual(fields, fictionalStudent); return ++calls === 1 ? "failed" : "confirmed"; });
  await controller.run(fictionalStudent); assert.equal(calls, 1); assert.equal(controller.getSnapshot(), "failed");
  await controller.run(fictionalStudent); assert.equal(calls, 2); assert.equal(controller.getSnapshot(), "confirmed");
});

test("exceptions and unknown outcomes are generic uncertain and cannot be retried", async () => {
  for (const submit of [async () => { throw Error("private technical message"); }, async () => "unknown" as SyntheticRegistrationOutcome]) {
    const controller = createRegistrationController(submit); await controller.run(fictionalStudent);
    assert.equal(controller.getSnapshot(), "uncertain");
    assert.doesNotMatch(registrationFeedback.uncertain, /private technical message/);
    await controller.run(fictionalStudent); assert.equal(controller.getSnapshot(), "uncertain");
  }
  assert.match(registrationFeedback.confirmed, /Nenhuma conta real/);
  assert.match(registrationFeedback.confirmed, /nenhum convite/);
});

test("presentation/fixture runtime graph contains no backend, Auth, invitation or storage dependency", () => {
  const visited = new Set<string>();
  function visit(file: string) {
    if (visited.has(file)) return; visited.add(file);
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /\b(fetch|WebSocket|XMLHttpRequest)\s*\(|localStorage|sessionStorage|process\.env|import\.meta\.env/);
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    for (const node of ast.statements) {
      if (!ts.isImportDeclaration(node) || node.importClause?.isTypeOnly) continue;
      const name = (node.moduleSpecifier as ts.StringLiteral).text;
      if (name.endsWith(".css")) continue;
      assert.doesNotMatch(name, /supabase|server\/|useAuth|CmsData|fakeClient|controls/);
      if (name.startsWith(".")) {
        const path = resolve(dirname(file), name);
        visit(/\.tsx?$/.test(path) ? path : existsSync(path + ".tsx") ? path + ".tsx" : path + ".ts");
      } else assert.ok(["react", "react-dom/client", "@ftomoda/spectra-design-system", "lucide-react"].includes(name));
    }
  }
  visit(resolve("tests/browser/student-registration-fixture.tsx"));
  assert.ok(visited.size >= 4);
});


test("composes compound/accented names only at presentation boundary without decomposing or adding persisted fields", () => {
  const a = adaptUserRegistration({ firstName: "  Ana María  ", lastName: " da Conceição e Silva  ", email: fictionalStudent.email, role: "student" });
  assert.deepEqual(a.errors, {});
  assert.deepEqual(a.fields, { displayName: "Ana María da Conceição e Silva", email: fictionalStudent.email });
  assert.equal(adaptUserRegistration({ firstName: "Nara", lastName: "", email: fictionalStudent.email, role: "student" }).errors.firstName, undefined);
  assert.ok(adaptUserRegistration({ firstName: "", lastName: "Silva", email: fictionalStudent.email, role: "student" }).errors.firstName);
  assert.ok(adaptUserRegistration({ firstName: "a".repeat(100), lastName: "b".repeat(100), email: fictionalStudent.email, role: "student" }).errors.firstName);
});

for (const role of ["student", "administrator"] as const) test(`shared synthetic dispatch forwards ${role} as intent, with no operational binding`, async () => {
  const calls: unknown[] = [];
  const controller = createRegistrationController(async (fields, intent) => { calls.push({ fields, intent }); return "rejected"; });
  await controller.run(fictionalStudent, role);
  assert.deepEqual(calls, [{ fields: fictionalStudent, intent: role }]);
  assert.equal(controller.getSnapshot(), "rejected");
});

test("valid draft enables Save and offers explicit cancel and mutually exclusive role choices", () => {
  const output = renderToStaticMarkup(createElement(UserRegistrationForm, { onCancel: () => {}, gateway: {data:async()=> 'confirmed' as const,photo:async()=>({state:'confirmed' as const,storage:'confirmed' as const,association:'confirmed' as const,availability:'available' as const,previous:'unknown' as const}),invitation:async()=> 'confirmed' as const,canInvite:()=>true},onComplete:()=>{},
    initialValues: { firstName: "Aluno", lastName: "Fictício", email: fictionalStudent.email, role: "administrator" } }));
  assert.match(output, /<input[^>]*checked=""[^>]*value="administrator"/);
  const submit = output.match(/<button[^>]*type="submit"[^>]*>/)?.[0];
  assert.ok(submit); assert.doesNotMatch(submit, /disabled/);
  assert.match(output, /Cancelar/); assert.match(output, /ADICIONAR USUÁRIO/);
});

test("photo preview accepts PNG/JPEG signatures only and rejects SVG, mismatch and oversize", async () => {
  assert.equal(await validatePreviewPhoto(new File([new Uint8Array([137,80,78,71,13,10,26,10])], "synthetic.png", { type: "image/png" })), undefined);
  assert.equal(await validatePreviewPhoto(new File([new Uint8Array([255,216,255,224])], "synthetic.jpg", { type: "image/jpeg" })), undefined);
  for (const file of [new File(["<svg/>"], "image.svg", { type: "image/svg+xml" }), new File(["not a PNG"], "image.png", { type: "image/png" }), new File([new Uint8Array(photoPreviewMaxBytes+1)], "big.jpg", { type: "image/jpeg" })]) assert.ok(await validatePreviewPhoto(file));
});
