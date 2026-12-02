import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Button, Input, Radio } from "@ftomoda/spectra-design-system";
import { PageHeader } from "../../components/PageHeader";
import { ProfilePhotoPreview } from "./ProfilePhotoPreview";
import { adaptUserRegistration, createRegistrationController, registrationFeedback } from "./form.ts";
import type { UserRegistrationDraft, SyntheticRegistrationSubmit } from "./form.ts";

import "./student-registration.css";

/** Shared presentation only. Role is intent, never permission or a real grant.
 * Driver captured on mount. Administrator has no operational composition here. */
export function UserRegistrationForm({ submitSynthetic, onCancel, initialValues = { firstName: "", lastName: "", email: "", role: "student" } }: {
  readonly submitSynthetic: SyntheticRegistrationSubmit;
  readonly onCancel: () => void;
  readonly initialValues?: UserRegistrationDraft;
}) {
  const [controller] = useState(() => createRegistrationController(submitSynthetic));
  const status = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [draft, setDraft] = useState(initialValues);
  const [touched, setTouched] = useState({ firstName: false, lastName: false, email: false });
  const nameRef = useRef<HTMLInputElement>(null), emailRef = useRef<HTMLInputElement>(null);
  const prefix = useId(), roleName = useId();
  const adapted = adaptUserRegistration(draft), errors = adapted.errors;
  const invalid = Object.keys(errors).length > 0;
  const locked = status === "pending" || status === "confirmed" || status === "uncertain";
  const alert = status === "failed" || status === "rejected" || status === "uncertain";
  return <section className="student-registration">
    <PageHeader title="ADICIONAR USUÁRIO" />
    <p className="student-registration-context">Prévia sintética. Apenas dados fictícios; sem cadastro real, concessão de privilégios ou envio de convite.</p>
    <form aria-label="Adicionar usuário — simulação" aria-busy={status === "pending"} noValidate onSubmit={event => {
      event.preventDefault(); if (locked) return;
      setTouched({ firstName: true, lastName: true, email: true });
      if (invalid) { (errors.firstName ? nameRef : emailRef).current?.focus(); return; }
      void controller.run(adapted.fields, adapted.role);
    }}>
      {status !== "idle" && <p className="student-registration-feedback" role={alert ? "alert" : "status"}>{registrationFeedback[status]}</p>}
      <div className="user-registration-grid">
        <div className="student-registration-fields">
          <p>Nome e e-mail são obrigatórios. Sobrenome e foto são opcionais.</p>
          {([ ["firstName", "Nome", nameRef], ["lastName", "Sobrenome (opcional)", undefined], ["email", "E-mail", emailRef] ] as const).map(([key, label, ref]) => <div key={key}>
            <Input ref={ref} label={label} name={key} type={key === "email" ? "email" : "text"} required={key !== "lastName"} autoComplete="off" value={draft[key]} disabled={locked}
              aria-describedby={`${prefix}-${key}-help`} aria-invalid={Boolean(touched[key] && errors[key])}
              validationState={touched[key] && errors[key] ? "error" : "default"}
              onBlur={() => setTouched(value => ({ ...value, [key]: true }))}
              onChange={event => setDraft(value => ({ ...value, [key]: event.target.value }))} />
            <p id={`${prefix}-${key}-help`} className={touched[key] && errors[key] ? "student-registration-error" : "student-registration-help"} role={touched[key] && errors[key] ? "alert" : undefined}>
              {touched[key] && errors[key] ? errors[key] : key === "email" ? "Informe um e-mail válido de até 254 caracteres." : key === "firstName" ? "Nome e sobrenome juntos: até 200 caracteres, sem caracteres de controle." : "Mantemos nomes compostos; não dividimos nomes completos automaticamente."}
            </p>
          </div>)}
          <ProfilePhotoPreview disabled={locked} />
        </div>
        <fieldset className="user-registration-role" disabled={locked}>
          <legend>Função</legend>
          <Radio name={roleName} value="student" label="Aluno" checked={draft.role === "student"} onChange={() => setDraft(value => ({ ...value, role: "student" }))} />
          <Radio name={roleName} value="administrator" label="Administrador" checked={draft.role === "administrator"} onChange={() => setDraft(value => ({ ...value, role: "administrator" }))} />
          <p>Escolha apenas para a simulação. Nenhuma permissão será concedida.</p>
        </fieldset>
      </div>
      <div className="student-registration-actions">
        <Button type="button" variant="tertiary" disabled={status === "pending" || status === "uncertain"} onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={locked || invalid}>{status === "pending" ? "Salvando simulação…" : "Salvar"}</Button>
      </div>
    </form>
  </section>;
}
