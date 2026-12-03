import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@ftomoda/spectra-design-system";
import "@ftomoda/spectra-design-system/tokens.css";
import "../../src/index.css";
import { UserList } from "../../src/features/user-list/UserList";
import type { UserListState } from "../../src/features/user-list/list.ts";
import { userListFixtures, userListPageSize } from "./user-list-data";
import "./user-list-fixture.css";
export function Fixture() {
  const [state, setState] = useState<UserListState>({ kind: "ready", users: userListFixtures });
  const [dark, setDark] = useState(false), [intent, setIntent] = useState("");
  return <div className="user-list-fixture" data-theme={dark ? "dark" : "light"}>
    <aside aria-label="Controles da prévia sintética">
      <p><strong>PRÉVIA SINTÉTICA — SOMENTE DADOS FICTÍCIOS — SEM BACKEND</strong></p>
      <div>
        <Button type="button" variant="secondary" onClick={() => { setState({ kind: "ready", users: userListFixtures }); setIntent(""); }}>Listagem preenchida</Button>
        <Button type="button" variant="secondary" onClick={() => { setState({ kind: "loading" }); setIntent(""); }}>Carregamento</Button>
        <Button type="button" variant="secondary" onClick={() => { setState({ kind: "ready", users: [] }); setIntent(""); }}>Base vazia</Button>
        <Button type="button" variant="secondary" onClick={() => { setState({ kind: "error" }); setIntent(""); }}>Erro de carregamento</Button>
        <Button type="button" variant="secondary" aria-pressed={dark} onClick={() => setDark(!dark)}>Tema escuro</Button>
      </div>
      {intent && <p role="status">{intent}</p>}
    </aside>
    <main><UserList state={state} pageSize={userListPageSize} onAdd={() => setIntent("Intenção sintética: adicionar usuário. Nenhum formulário ou operação real foi aberto.")}
      onEdit={id => setIntent(`Intenção sintética: editar ${id}. Nenhum registro foi alterado.`)} /></main>
  </div>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
