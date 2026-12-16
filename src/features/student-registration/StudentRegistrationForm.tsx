import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Button, Input, Radio } from "@ftomoda/spectra-design-system";
import { PageHeader } from "../../components/PageHeader";
import { ProfilePhotoPreview } from "./ProfilePhotoPreview";
import { adaptUserRegistration } from "./form.ts";
import type { UserRegistrationDraft } from "./form.ts";

import { createFormRegistration } from '../user-feedback/registration.ts';
import { ResultFeedback, SimpleError } from '../user-feedback/ResultFeedback';
import { needsDialog } from '../user-feedback/operations.ts';
import type { FormResult, RegistrationRequest, SyntheticGateway } from '../user-feedback/operations.ts';
import { LoaderCircle } from 'lucide-react';
import "./student-registration.css";

/** Shared presentation only. Role is intent, never permission or a real grant.
 * Driver captured on mount. Administrator has no operational composition here. */
export function UserRegistrationForm({ gateway, onComplete, onCancel, initialPhoto=null, initialValues = { firstName: "", lastName: "", email: "", role: "student" } }: {
  readonly gateway: SyntheticGateway;
  readonly initialPhoto?:File|null;
  readonly onComplete: (result:FormResult,request:RegistrationRequest)=>void;
  readonly onCancel: () => void;
  readonly initialValues?: UserRegistrationDraft;
}) {
  const [controller] = useState(() => createFormRegistration(gateway,onComplete));
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [draft, setDraft] = useState(initialValues);
  const [photo,setPhoto]=useState<File|null>(initialPhoto);
  const [touched, setTouched] = useState({ firstName: false, lastName: false, email: false });
  const nameRef = useRef<HTMLInputElement>(null), emailRef = useRef<HTMLInputElement>(null);
  const prefix = useId(), roleName = useId();
  const adapted = adaptUserRegistration(draft), errors = adapted.errors;
  const invalid = Object.keys(errors).length > 0;
  const locked = state.pending || state.locked || state.dialog;
  return <section className="student-registration">
    <PageHeader title="ADICIONAR USUÁRIO" />
    <p className="student-registration-context">Prévia sintética. Apenas dados fictícios; sem cadastro real, concessão de privilégios ou envio de convite.</p>
    <form aria-label="Adicionar usuário — simulação" aria-busy={state.pending} noValidate onSubmit={event => {
      event.preventDefault(); if (locked) return;
      setTouched({ firstName: true, lastName: true, email: true });
      if (invalid) { (errors.firstName ? nameRef : emailRef).current?.focus(); return; }
      void controller.run({...draft,photo:photo?{kind:'replace',file:photo}:{kind:'keep'}});
    }}>
      {state.pending && <p role="status">Cadastrando...</p>}
      {state.result && !needsDialog(state.result) && !state.locked && <SimpleError result={state.result}/>}
      {state.locked && !state.dialog && <p role="status">Resultado preservado. Não repita o cadastro; aguarde reconciliação.</p>}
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
          <ProfilePhotoPreview disabled={locked} onChange={setPhoto} initialFile={initialPhoto} />
        </div>
        <fieldset className="user-registration-role" disabled={locked}>
          <legend>Função</legend>
          <Radio name={roleName} value="student" label="Aluno" checked={draft.role === "student"} onChange={() => setDraft(value => ({ ...value, role: "student" }))} />
          <Radio name={roleName} value="administrator" label="Administrador" checked={draft.role === "administrator"} onChange={() => setDraft(value => ({ ...value, role: "administrator" }))} />
          <p>Escolha apenas para a simulação. Nenhuma permissão será concedida.</p>
        </fieldset>
      </div>
      <div className="student-registration-actions">
        <Button type="button" variant="tertiary" disabled={locked} onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={locked || invalid} leadingIcon={state.pending?<LoaderCircle className="login-loader" aria-hidden="true"/>:undefined}>{state.pending ? "Cadastrando..." : "Salvar"}</Button>
      </div>
    </form>
    {state.result && <ResultFeedback result={state.result} open={state.dialog} onAcknowledge={()=>controller.acknowledge()}/>}
  </section>;
}
