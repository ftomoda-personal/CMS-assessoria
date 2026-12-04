import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { runInNewContext } from "node:vm";
import ts from "typescript";
const original = "vendor/ftomoda-spectra-design-system-0.1.1.tgz";
const installed = "node_modules/@ftomoda/spectra-design-system/";
const readOriginal = (file: string) => execFileSync("tar", ["-xOf", original, "package/" + file], { maxBuffer: 2_000_000 });
const oldMap = JSON.parse(readOriginal("dist/spectra-design-system.js.map").toString());
const newMap = JSON.parse(readFileSync(installed + "dist/spectra-design-system.js.map", "utf8"));
const sources = (map: typeof newMap) => new Map<string, string>(map.sources.map((s: string, i: number) => [s, map.sourcesContent[i]]));
const oldSources = sources(oldMap), newSources = sources(newMap);

test("selective vendor preserves the definitive committed DatePicker with historical patch audit, with no unrelated JS source changes", () => {
  const provenance = JSON.parse(readFileSync(installed + "DATE_PICKER_PROVENANCE.json", "utf8"));
  assert.equal(provenance.datePicker, "74b9fbc99377905be09372b731a5fe6fa5e6e0f7");
  const patch = readFileSync("vendor/spectra-datepicker-boundary-focus.patch");
  assert.equal(provenance.localCorrection.versioned, true);
  assert.equal(provenance.localCorrection.commit, provenance.datePicker);
  assert.equal(provenance.historicalCorrection.versioned, false);
  assert.equal(createHash("sha256").update(patch).digest("hex"), provenance.historicalCorrection.patchSha256);
  const scratch = mkdtempSync(join(tmpdir(), "cms-datepicker-patch-"));
  try {
    mkdirSync(join(scratch, "src/components/DatePicker"), { recursive: true });
    const source = join(scratch, "src/components/DatePicker/DatePicker.tsx");
    writeFileSync(source, newSources.get("../src/components/DatePicker/DatePicker.tsx")!);
    execFileSync("patch", ["-R", "-s", "-p1"], { cwd: scratch, input: patch });
    assert.equal(createHash("sha256").update(readFileSync(source)).digest("hex"), "5f911cc4d3143a8a9450c72ed28acd4383695a7b7320cc04a0f4d5cb80e76918", "reversing only the patch must recover the exact approved 56000b3 source");
  } finally { rmSync(scratch, { recursive: true, force: true }); }

  assert.equal(createHash("sha256").update(readFileSync(original)).digest("hex"), provenance.oldArchiveSha256);
  assert.deepEqual([...oldSources].filter(([s, content]) => newSources.get(s) !== content).map(([s]) => s), ["../src/components/DatePicker/DatePicker.tsx"]);
  assert.deepEqual([...newSources.keys()].filter(s => !oldSources.has(s)), ["../src/components/DatePicker/dateInput.ts"]);
  for (const name of ["DatePicker.tsx", "dateInput.ts"]) assert.equal(createHash("sha256").update(newSources.get("../src/components/DatePicker/" + name)!).digest("hex"), provenance.sources[name]);
  assert.deepEqual(JSON.parse(readFileSync(installed + "package.json", "utf8")).dependencies, JSON.parse(readOriginal("package.json").toString()).dependencies);
});

test("all CSS blocks outside DatePicker and non-DatePicker declarations are unchanged", () => {
  const blocks = (css: string) => {
    const result: string[] = []; let start = 0, depth = 0;
    for (let i = 0; i < css.length; i++) {
      if (css[i] === "{") depth++;
      if (css[i] === "}" && --depth === 0) { result.push(css.slice(start, i + 1).trim()); start = i + 1; }
    }
    return result.filter(b => !b.includes("spectra-date-picker"));
  };
  assert.deepEqual(blocks(readFileSync(installed + "dist/tokens.css", "utf8")), blocks(readOriginal("dist/tokens.css").toString()));
  const names = execFileSync("tar", ["-tzf", original], { encoding: "utf8" }).split("\n").filter(s => s.startsWith("package/dist/types/") && s.endsWith(".d.ts") && !s.includes("/DatePicker/"));
  for (const name of names) assert.equal(readFileSync(installed + name.slice(8), "utf8"), readOriginal(name.slice(8)).toString(), name);
});


test("definitive archive, lock and installation agree; every functional byte equals the human-approved artifact", () => {
  const archive = "vendor/ftomoda-spectra-design-system-0.1.1-datepicker-74b9fbc.tgz";
  const previous = "vendor/ftomoda-spectra-design-system-0.1.1-datepicker-56000b3-boundary-focus.tgz";
  const readArchive = (path: string, file: string) => execFileSync("tar", ["-xOf", path, file], { maxBuffer: 2_000_000 });
  const entries = (path: string) => execFileSync("tar", ["-tzf", path], { encoding: "utf8" }).split("\n").filter(name => name && !name.endsWith("/"));
  assert.deepEqual(entries(archive).sort(), entries(previous).sort());
  const provenance = JSON.parse(readFileSync(installed + "DATE_PICKER_PROVENANCE.json", "utf8"));
  assert.equal(provenance.approvedArtifact.sha256, createHash("sha256").update(readFileSync(previous)).digest("hex"));
  for (const entry of entries(archive)) {
    const data = readArchive(archive, entry), file = entry.slice(8);
    assert.deepEqual(readFileSync(installed + file), data, `installed ${file}`);
    if (file === "DATE_PICKER_PROVENANCE.json") continue;
    assert.deepEqual(readArchive(previous, entry), data, `approved ${file}`);
    assert.equal(createHash("sha256").update(data).digest("hex"), provenance.functionalFiles[file]);
  }
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  const reference = "file:" + archive;
  assert.equal(JSON.parse(readFileSync("package.json", "utf8")).dependencies["@ftomoda/spectra-design-system"], reference);
  assert.equal(lock.packages[""].dependencies["@ftomoda/spectra-design-system"], reference);
  assert.equal(lock.packages["node_modules/@ftomoda/spectra-design-system"].resolved, reference);
  assert.equal(lock.packages["node_modules/@ftomoda/spectra-design-system"].integrity, "sha512-" + createHash("sha512").update(readFileSync(archive)).digest("base64"));
});

const form = readFileSync("src/features/offers/components/OfferForm.tsx", "utf8");
const file = ts.createSourceFile("OfferForm.tsx", form, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const functions: string[] = [], callbacks: string[] = [];
function visit(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && ["pickerDate", "validDate"].includes(node.name?.text ?? "")) functions.push(node.getText(file));
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(file) === "DatePicker") {
    const prop = node.attributes.properties.find(p => ts.isJsxAttribute(p) && p.name.getText(file) === "onChange") as ts.JsxAttribute;
    callbacks.push((prop.initializer as ts.JsxExpression).expression!.getText(file));
  }
  ts.forEachChild(node, visit);
}
visit(file);
const creation = ts.createSourceFile("creation.ts", readFileSync("src/features/offers/creation.ts", "utf8"), ts.ScriptTarget.Latest, true);
const calendar = creation.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === "calendarDate")!;
const code = ts.transpileModule(functions.join("\n") + "\n" + calendar.getText(creation).replace("export ", ""), { compilerOptions: { module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2023 } }).outputText;

test("actual CMS civil-date adapters preserve historical/leap days without UTC shifts", () => {
  for (const value of ["2026-10-01", "2026-12-31", "2028-02-29"]) assert.equal(runInNewContext(code + "; calendarDate(pickerDate(value))", { value, Date }), value, `${value}; TZ=${process.env.TZ}`);
});

test("both actual DatePicker callbacks clear on null and serialize valid dates through the existing adapter", () => {
  assert.equal(callbacks.length, 2);
  for (const [i, callback] of callbacks.entries()) {
    const key = i === 0 ? "startsOn" : "expiresOn";
    for (const value of [null, new Date(2028, 1, 29)]) {
      let patch: unknown;
      runInNewContext(code + `; (${callback})(value)`, { Date, value, patch: (p: unknown) => { patch = p; } });
      assert.equal((patch as Record<string, unknown>)[key], value ? "2028-02-29" : undefined);
    }
  }
});
