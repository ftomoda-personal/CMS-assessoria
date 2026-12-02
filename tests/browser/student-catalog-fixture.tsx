/** Separate local entry. No production route, provider, login or backend. */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@ftomoda/spectra-design-system";
import "@ftomoda/spectra-design-system/tokens.css";
import "../../src/index.css";
import { StudentCatalog } from "../../src/features/student-catalog/StudentCatalog";
import { presentStudentCatalog } from "../../src/features/student-catalog/presentation";
import type { StudentCatalogState } from "../../src/features/student-catalog/presentation";
import { catalogOffers, studentA, studentB } from "./student-catalog-data";
import "./student-catalog-fixture.css";

export function Fixture() {
  const [state, setState] = useState<StudentCatalogState>(() => presentStudentCatalog(studentA.user_id, studentA, catalogOffers));
  const [dark, setDark] = useState(false);
  return <div data-theme={dark ? "dark" : "light"} className="catalog-fixture">
    <aside className="catalog-fixture-controls" aria-label="Controles da apresentação sintética">
      <p><strong>PRÉVIA LOCAL — DADOS FICTÍCIOS — SEM AUTENTICAÇÃO OU BACKEND</strong></p>
      <div>
        <Button type="button" variant="secondary" onClick={() => setState(presentStudentCatalog(studentA.user_id, studentA, catalogOffers))}>Aluno fictício A</Button>
        <Button type="button" variant="secondary" onClick={() => setState(presentStudentCatalog(studentB.user_id, studentB, catalogOffers))}>Aluno fictício B</Button>
        <Button type="button" variant="secondary" onClick={() => setState({ kind: "loading" })}>Carregando</Button>
        <Button type="button" variant="secondary" onClick={() => setState({ kind: "ready", offers: [] })}>Vazio</Button>
        <Button type="button" variant="secondary" onClick={() => setState({ kind: "error" })}>Erro</Button>
        <Button type="button" variant="secondary" onClick={() => setState(presentStudentCatalog(studentA.user_id, { ...studentA, status: "disabled" }, catalogOffers))}>Conta desabilitada</Button>
        <Button type="button" variant="secondary" aria-pressed={dark} onClick={() => setDark(!dark)}>Tema escuro</Button>
      </div>
    </aside>
    <main><StudentCatalog state={state} /></main>
  </div>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
