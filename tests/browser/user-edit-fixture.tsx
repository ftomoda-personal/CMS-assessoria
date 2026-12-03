import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button, Toast } from "@ftomoda/spectra-design-system";
import "@ftomoda/spectra-design-system/tokens.css";
import "../../src/index.css";
import { useEditFeedbackSpace } from "../../src/features/user-edit/feedback.ts";
import { UserEdit } from "../../src/features/user-edit/UserEdit";
import { UserList } from "../../src/features/user-list/UserList";
import type { EditOperation, EditOutcome, EditUser } from "../../src/features/user-edit/edit.ts";
import type { UserListItem } from "../../src/features/user-list/list.ts";
import { editScenarios } from "./user-edit-data";
import "./user-edit-fixture.css";
export function Fixture() {
  const [scenario, setScenario] = useState(0), [generation, setGeneration] = useState(0), [dark, setDark] = useState(false);
  const [outcome, setOutcome] = useState<EditOutcome>("confirmed"), [delay, setDelay] = useState(false), [listing, setListing] = useState(false);
  const [users, setUsers] = useState<EditUser[]>([{ ...editScenarios[0].user }]);
  const [notice, setNotice] = useState(""); const pending = useRef<((value: EditOutcome) => void) | null>(null);
  const simulation = useRef({ outcome, delay }); simulation.current = { outcome, delay };
  function reset(index: number) { pending.current?.("uncertain"); pending.current = null; setScenario(index); setUsers([{ ...editScenarios[index].user }]); setListing(false); setNotice(""); setGeneration(value => value + 1); }
  async function simulate(): Promise<EditOutcome> { return new Promise(resolve => { pending.current = resolve; if (!simulation.current.delay) setTimeout(() => { if (pending.current === resolve) { pending.current = null; resolve(simulation.current.outcome); } }, 450); }); }
  function confirmed(operation: EditOperation, user: EditUser) {
    setUsers(previous => operation === "delete" ? previous.filter(item => item.id !== user.id) : previous.map(item => item.id === user.id ? user : item));
    setNotice(`${operation === "save" ? "Usuário modificado" : operation === "delete" ? "Usuário excluído" : operation === "disable" ? "Usuário desativado" : "Usuário reativado"} — somente em memória.`);
    if (operation === "save" || operation === "delete") setListing(true);
  }
  const feedbackRef = useEditFeedbackSpace(listing && !!notice);
  const records: UserListItem[] = users.map(user => ({ ...user, status: user.status as UserListItem["status"], displayName: [user.firstName.trim(), user.lastName.trim()].filter(Boolean).join(" ") }));
  return <div className="user-edit-fixture" data-theme={dark ? "dark" : "light"}>
    <aside aria-label="Controles da prévia de edição"><strong>PRÉVIA SINTÉTICA — DADOS FICTÍCIOS — SEM BACKEND</strong>
      <div><label>Cenário <select aria-label="Cenário" value={scenario} onChange={event => reset(Number(event.target.value))}>{editScenarios.map((item, index) => <option key={item.label} value={index}>{item.label}</option>)}</select></label>
      <label>Resultado <select aria-label="Resultado" value={outcome} onChange={event => setOutcome(event.target.value as EditOutcome)}>{["confirmed", "rejected", "failed", "uncertain"].map(item => <option key={item}>{item}</option>)}</select></label>
      <label><input type="checkbox" checked={delay} onChange={event => setDelay(event.target.checked)} />Manter processamento</label>
      <Button size="sm" onClick={() => { const resolve = pending.current; pending.current = null; resolve?.(outcome); }}>Concluir processamento</Button>
      <Button size="sm" onClick={() => reset(scenario)}>Reiniciar cenário</Button>
      <Button size="sm" aria-pressed={dark} onClick={() => setDark(!dark)}>Tema escuro</Button></div>
      <p>Contexto local explícito; IDs e contadores não comprovam autorização. Reiniciar cria uma simulação independente, sem reconciliar operações reais.</p>
    </aside>
    <div className="edit-return-surface edit-feedback-surface">
    {listing && notice && <Toast ref={feedbackRef} className="edit-feedback" title="Retorno sintético" description={notice} variant="success" onDismiss={() => setNotice("")} />}
    <main>{listing ? <UserList state={{ kind: "ready", users: records }} pageSize={5} onAdd={() => setNotice("Cadastro fora desta prévia.")} onEdit={() => { setListing(false); setGeneration(value => value + 1); }} />
      : <UserEdit key={generation} user={users[0]} context={editScenarios[scenario].context} callbacks={{ save: simulate, disable: simulate, reactivate: simulate, delete: simulate,
        onReturn: () => { setListing(true); setNotice("Retorno sem aplicar alterações descartadas."); }, onConfirmed: confirmed }} />}</main>
    </div>
  </div>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
