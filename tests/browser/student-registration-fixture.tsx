import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@ftomoda/spectra-design-system";
import "@ftomoda/spectra-design-system/tokens.css";
import "../../src/index.css";
import { UserRegistrationForm } from "../../src/features/student-registration/StudentRegistrationForm";
import { createSyntheticRegistrationDriver, fictionalStudent } from "./student-registration-data";
import type { UserRegistrationDraft } from "../../src/features/student-registration/form.ts";
import "./student-registration-fixture.css";
export function Fixture() {
  const [sample, setSample] = useState(() => ({ key: 0, initial: { firstName: "", lastName: "", email: "", role: "student" } as UserRegistrationDraft, driver: createSyntheticRegistrationDriver() }));
  const [dark, setDark] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const reset = (initial: UserRegistrationDraft) => { setCancelled(false); setSample(current => ({ key: current.key + 1, initial, driver: createSyntheticRegistrationDriver() })); };
  return <div className="registration-fixture" data-theme={dark ? "dark" : "light"}>
    <aside aria-label="Controles da prévia sintética">
      <p><strong>PRÉVIA SINTÉTICA — SOMENTE DADOS FICTÍCIOS — SEM BACKEND</strong></p>
      <p>Após enviar o formulário, escolha abaixo o resultado da simulação. Reiniciar cria um cenário independente; não é retry de uma operação real.</p>
      <div>
        <Button type="button" variant="secondary" onClick={() => reset({ firstName: "", lastName: "", email: "", role: "student" })}>Reiniciar cenário</Button>
        <Button type="button" variant="secondary" onClick={() => reset({ firstName: "Aluno", lastName: "Fictício", email: "", role: "student" })}>Preenchimento parcial</Button>
        <Button type="button" variant="secondary" onClick={() => reset({ firstName: "Aluno", lastName: "Fictício", email: fictionalStudent.email, role: "student" })}>Dados fictícios completos</Button>
        <Button type="button" variant="secondary" onClick={() => sample.driver.complete("confirmed")}>Concluir com sucesso sintético</Button>
        <Button type="button" variant="secondary" onClick={() => sample.driver.complete("rejected")}>Concluir com rejeição</Button>
        <Button type="button" variant="secondary" onClick={() => sample.driver.complete("failed")}>Concluir com falha</Button>
        <Button type="button" variant="secondary" onClick={() => sample.driver.complete("uncertain")}>Concluir como incerto</Button>
        <Button type="button" variant="secondary" aria-pressed={dark} onClick={() => setDark(!dark)}>Tema escuro</Button>
      </div>
    </aside>
    <main>{cancelled ? <p role="status">Formulário abandonado na simulação. Nenhum dado foi salvo. Use Reiniciar cenário para voltar.</p> : <UserRegistrationForm key={sample.key} initialValues={sample.initial} submitSynthetic={sample.driver.submit} onCancel={() => setCancelled(true)} />}</main>
  </div>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
