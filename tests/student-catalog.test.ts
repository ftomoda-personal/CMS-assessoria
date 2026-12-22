import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import ts from "typescript";
import { createElement } from "react";
import * as spectra from "@ftomoda/spectra-design-system";
import { renderToStaticMarkup } from "react-dom/server";
import { presentStudentCatalog } from "../src/features/student-catalog/presentation.ts";
import type { CatalogOffer } from "../src/features/student-catalog/presentation.ts";
import { studentA, studentB, catalogOffers } from "./browser/student-catalog-data.ts";

// Compile actual TSX in memory using installed TypeScript, without a build or CSS
// loader. Reuse the installed ESM Spectra components rather than stubbing them.
const require = createRequire(import.meta.url);
function loadTsx(file: string): Record<string, unknown> {
  const source = readFileSync(file, "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const module = { exports: {} };
  const localRequire = (name: string) => name === "@ftomoda/spectra-design-system" ? spectra : name.endsWith(".css") ? {} : name.startsWith(".")
    ? name.endsWith(".ts") ? require(resolve(dirname(file), name)) : loadTsx(resolve(dirname(file), name + ".tsx")) : require(name);
  new Function("require", "module", "exports", code)(localRequire, module, module.exports);
  return module.exports;
}
const { StudentCatalog } = loadTsx(resolve("src/features/student-catalog/StudentCatalog.tsx")) as {
  StudentCatalog: typeof import("../src/features/student-catalog/StudentCatalog.tsx").StudentCatalog;
};
function html(state: Parameters<typeof StudentCatalog>[0]["state"]) {
  return renderToStaticMarkup(createElement(StudentCatalog, { state }));
}

test("two active students see the same complete eligible set without segmentation or mutation", () => {
  const before = structuredClone(catalogOffers);
  const a = presentStudentCatalog(studentA.user_id, studentA, catalogOffers);
  const b = presentStudentCatalog(studentB.user_id, studentB, catalogOffers);
  assert.deepEqual(a, b);
  assert.equal(a.kind, "ready");
  if (a.kind !== "ready") assert.fail();
  assert.deepEqual(a.offers.map(o => o.id), ["synthetic-offer-1", "synthetic-offer-2", "synthetic-offer-3"]);
  assert.deepEqual(catalogOffers, before);
  const output = html(a);
  assert.equal((output.match(/<article /g) ?? []).length, 3);
  assert.match(output, /Parceiro Horizonte/);
  assert.doesNotMatch(output, /Não exibir/);
});

test("missing, pending, disabled, mismatched and administrative accounts expose no offers", () => {
  for (const account of [null, { ...studentA, status: "pending_invitation" as const }, { ...studentA, status: "disabled" as const }, { ...studentA, role: "administrator" as const }, studentB]) {
    const state = presentStudentCatalog(studentA.user_id, account, catalogOffers);
    assert.deepEqual(state, { kind: "unavailable" });
    assert.doesNotMatch(html(state), /<article/);
  }
  assert.deepEqual(presentStudentCatalog(null, studentA, catalogOffers), { kind: "unavailable" });
});

test("only explicit active and published observations qualify; no client date calculation", () => {
  const base = catalogOffers[0];
  const candidates = ["draft", "scheduled", "expired", "inactive", "unknown", null].map((status, i) => ({ ...base, id: `bad-${i}`, status })) as unknown as CatalogOffer[];
  candidates.push(...[undefined, "", "   "].map(publishedAt => ({ ...base, publishedAt })));
  assert.deepEqual(presentStudentCatalog(studentA.user_id, studentA, candidates), { kind: "ready", offers: [] });
});

test("loading, error, unavailable and empty are distinct, omit stale items and raw errors", () => {
  for (const [state, message, role] of [
    [{ kind: "loading" }, "Carregando ofertas", "status"],
    [{ kind: "error" }, "Não foi possível carregar", "alert"],
    [{ kind: "unavailable" }, "Acesso indisponível", "status"],
    [{ kind: "ready", offers: [] }, "Nenhuma oferta disponível", "status"],
  ] as const) {
    const output = html(state);
    assert.ok(output.includes(message));
    assert.ok(output.includes(`role="${role}"`));
    assert.doesNotMatch(output, /<article/);
  }
});

test("content is escaped and read-only, headings identify cards and long text is retained", () => {
  const output = html({ kind: "ready", offers: [{ ...catalogOffers[0], title: "<script>unsafe</script>", description: "Texto longo ".repeat(200) }] });
  assert.match(output, /&lt;script&gt;unsafe&lt;\/script&gt;/);
  assert.match(output, /student-catalog-title/);
  assert.match(output, /<article /);
  assert.match(output, /Texto longo/);
  assert.doesNotMatch(output, /<(a|input|script)\b/);
  assert.match(output, /Ver oferta/);
});

test("isolated entry graph has no Auth/data clients, production entry or backend calls", () => {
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
      assert.doesNotMatch(name, /supabase|useAuth|CmsData|AuthProvider|fakeClient|controls|app\/App|src\/main/);
      if (name.startsWith(".")) {
        const path = resolve(dirname(file), name);
        const extension = /\.tsx?$/.test(path) ? "" : name.endsWith("StudentCatalog") || name.endsWith("PageHeader") || name.endsWith("OfferCard") ? ".tsx" : ".ts";
        visit(path + extension);
      } else assert.ok(["react", "react-dom/client", "@ftomoda/spectra-design-system", "lucide-react"].includes(name));
    }
  }
  visit(resolve("tests/browser/student-catalog-fixture.tsx"));
  assert.ok(visited.size >= 5);
  const config = readFileSync("tests/browser/student-catalog.vite.config.ts", "utf8");
  assert.doesNotMatch(config, /controls\.ts|fakeClient|fakeCurrentAccount|transformIndexHtml/);
  assert.match(config, /envDir: false, envPrefix: \[\]/);
});

test("every short/long offer keeps its original content and the external action, with no detail Dialog", () => {
  const state = presentStudentCatalog(studentA.user_id, studentA, catalogOffers);
  assert.equal(state.kind, "ready");
  if (state.kind !== "ready") assert.fail();
  const output = html(state);
  for (const offer of state.offers) {
    assert.ok(output.includes(offer.title));
    assert.ok(output.includes(offer.partnerName));
    assert.ok(output.includes(offer.description));
    assert.ok(output.includes("Ver oferta"));
  }
  assert.equal((output.match(/student-catalog-action/g) ?? []).length, 3);
});

test("absent optional subtitle preserves the card/action without inserting substitute content", () => {
  const offer = catalogOffers[1];
  assert.equal(offer.subtitle, undefined);
  const output = html({ kind: "ready", offers: [offer] });
  assert.doesNotMatch(output, /class="student-catalog-subtitle"/);
  assert.ok(output.includes(offer.description));
  assert.ok(output.includes("Ver oferta"));
  assert.doesNotMatch(output, /undefined|null/);
});
