import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as spectra from "@ftomoda/spectra-design-system";
import ts from "typescript";
import { deriveUserList, initialUserListControls, userListReducer, userRole, userStatus } from "../src/features/user-list/list.ts";
import type { UserListState } from "../src/features/user-list/list.ts";
import { userListFixtures, userListPageSize } from "./browser/user-list-data.ts";
const require = createRequire(import.meta.url);
function loadTsx(file: string): Record<string, unknown> {
  const module = { exports: {} };
  const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const localRequire = (name: string): unknown => name === "@ftomoda/spectra-design-system" ? spectra : name.endsWith(".css") ? {} : name.startsWith(".")
    ? name.endsWith(".ts") ? require(resolve(dirname(file), name)) : loadTsx(resolve(dirname(file), name + ".tsx")) : require(name);
  new Function("require", "module", "exports", code)(localRequire, module, module.exports);
  return module.exports;
}
const { UserList } = loadTsx(resolve("src/features/user-list/UserList.tsx")) as { UserList: typeof import("../src/features/user-list/UserList.tsx").UserList };
function html(state: UserListState) { return renderToStaticMarkup(createElement(UserList, { state, pageSize: userListPageSize, onAdd: () => {}, onEdit: () => {} })); }
const derive = (query = "", filter: "all" | "active" | "disabled" = "all", page = 1) => deriveUserList(userListFixtures, { query, filter, page }, userListPageSize);

test("six columns retain required order, both roles, accessible edit labels and current page", () => {
  const output = html({ kind: "ready", users: userListFixtures });
  const labels = [...output.matchAll(/<th\b[^>]*>(.*?)<\/th>/g)].map(match => match[1].replace(/<[^>]*>/g, ""));
  assert.deepEqual(labels, ["E-mailUsuário", "Nome", "Sobrenome", "Status", "Função", "Ações"]);
  for (const label of ["Aluno", "Administrador", "Adicionar usuário", "Gerencie os usuários e suas permissões"]) assert.ok(output.includes(label));
  assert.match(output, /Editar usuário: João Pedro da Conceição/);
  assert.match(output, /aria-current="page"/);
  assert.doesNotMatch(output, /Moderador/);
});

test("counters derive from search before selected status; pending counts as visually inactive", () => {
  assert.deepEqual(derive().counts, { all: 18, active: 7, disabled: 11 });
  assert.equal(derive("", "active").total, 7); assert.equal(derive("", "disabled").total, 11);
  assert.ok(derive().visible.some(user => user.status === "pending_invitation"));
  const result = derive("CONCEIÇÃO", "disabled");
  assert.deepEqual(result.counts, { all: 1, active: 0, disabled: 1 }); assert.equal(result.total, 1);
});

for (const query of ["JOAO", "conceicao", "joao pedro da conceicao", "PESSOA1@EXAMPLE.INVALID"]) test(`search by accent/case insensitive name parts/full name/email: ${query}`, () => {
  assert.equal(derive(query).total, 1); assert.equal(derive(query).visible[0].id, "synthetic-user-1");
});

test("status semantics preserve pending/unknown without inventing a role or classification", () => {
  assert.deepEqual(userStatus("pending_invitation"), { label: "Inativo", variant: "error" });
  assert.equal(userStatus("unknown").label, "Estado desconhecido");
  assert.equal(userRole("student"), "Aluno"); assert.equal(userRole("administrator"), "Administrador");
  assert.equal(userRole("moderator"), "Função não reconhecida");
});

test("pagination slices, interval, final page and clamp on shrink are correct", () => {
  assert.deepEqual(derive().visible.map(user => user.id), userListFixtures.slice(0, 5).map(user => user.id));
  const last = derive("", "all", 4); assert.equal(last.start, 16); assert.equal(last.end, 18); assert.equal(last.visible.length, 3);
  assert.equal(derive("", "active", 99).currentPage, 2);
  assert.deepEqual(derive("missing").visible, []); assert.equal(derive("missing").start, 0); assert.equal(derive("missing").totalPages, 0);
  assert.throws(() => deriveUserList([], initialUserListControls, 0), RangeError);
});

test("query and tab reset page; invalid page requests do not corrupt state", () => {
  const third = userListReducer(initialUserListControls, { type: "page", value: 3 });
  assert.equal(userListReducer(third, { type: "query", value: "ana" }).page, 1);
  assert.equal(userListReducer(third, { type: "filter", value: "disabled" }).page, 1);
  assert.equal(userListReducer(third, { type: "page", value: -1 }), third);
});

test("loading/error/base empty distinguish feedback and never show stale rows", () => {
  const loading = html({ kind: "loading" }), error = html({ kind: "error" }), empty = html({ kind: "ready", users: [] });
  assert.match(loading, /Carregando usuários/); assert.match(loading, /aria-busy="true"/);
  assert.match(error, /role="alert"/); assert.match(error, /Não foi possível carregar/);
  assert.match(empty, /Nenhum usuário cadastrado nesta base sintética/); assert.match(empty, /Mostrando 0-0 de 0/);
  for (const output of [loading, error, empty]) assert.doesNotMatch(output, /pessoa1@example.invalid/);
});

test("no automatic name split, data mutation or unsafe HTML rendering", () => {
  const before = structuredClone(userListFixtures); derive("a", "active", 2); assert.deepEqual(userListFixtures, before);
  const user = { ...userListFixtures[0], firstName: undefined, lastName: undefined, displayName: "<script>nome</script>" };
  const output = html({ kind: "ready", users: [user] });
  assert.match(output, /&lt;script&gt;nome&lt;\/script&gt;/); assert.equal((output.match(/>—<\/td>/g) ?? []).length, 2);
  assert.doesNotMatch(output, /<script>/);
});

test("isolated runtime graph excludes backend/auth/mutation/production entry dependencies", () => {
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
      assert.doesNotMatch(name, /supabase|server\/|useAuth|CmsData|fakeClient|app\/routes|student-registration|student-catalog\/StudentCatalog/);
      if (name.startsWith(".")) {
        const path = resolve(dirname(file), name); visit(/\.tsx?$/.test(path) ? path : existsSync(path + ".tsx") ? path + ".tsx" : path + ".ts");
      } else assert.ok(["react", "react-dom/client", "@ftomoda/spectra-design-system", "lucide-react"].includes(name));
    }
  }
  visit(resolve("tests/browser/user-list-fixture.tsx"));
  const entry = readFileSync("tests/browser/user-list-fixture.html", "utf8");
  assert.match(entry, /href="\/fonts\/fonts.css"/); assert.doesNotMatch(entry, /https?:/);
});

test("visual projection preserves pending records and excludes unknown states from status tabs", () => {
  const pending = userListFixtures.find(user => user.status === "pending_invitation")!;
  const unknown = { ...pending, id: "unknown", status: "future_status" } as unknown as typeof pending;
  const before = structuredClone([pending, unknown]);
  const result = deriveUserList([pending, unknown], { query: "", filter: "disabled", page: 1 }, 5);
  assert.deepEqual(result.counts, { all: 2, active: 0, disabled: 1 });
  assert.equal(result.visible[0], pending);
  assert.equal(result.visible[0].status, "pending_invitation");
  assert.deepEqual([pending, unknown], before);
  assert.match(html({ kind: "ready", users: [unknown] }), /Estado desconhecido/);
});

test("compact identity retains full email, name and visually omitted role in the same table", () => {
  const output = html({ kind: "ready", users: [userListFixtures[0]] });
  assert.equal((output.match(/<table\b/g) ?? []).length, 1);
  assert.match(output, /user-identity/);
  assert.match(output, /tabindex="0" aria-label="E-mail: pessoa1@example.invalid"/);
  assert.match(output, /class="[^"]*user-role[^"]*"/);
  assert.match(output, /João Pedro da Conceição<\/span>/);
});
