import type { AccountRole } from "../accounts/domain.ts";
/** Presentation mirror of studentProvisioning.inputSnapshot's existing contract.
 * The server validator is private; importing its orchestrator into a browser is
 * deliberately avoided. These checks never replace backend validation. */
export interface StudentRegistrationFields { readonly displayName: string; readonly email: string }
export type RegistrationErrors = Partial<Record<keyof StudentRegistrationFields, string>>;
export function validateStudentRegistration(fields: StudentRegistrationFields): {
  fields: StudentRegistrationFields; errors: RegistrationErrors;
} {
  const displayName = fields.displayName.trim(), email = fields.email.trim();
  const errors: RegistrationErrors = {};
  if (!displayName) errors.displayName = "Informe o nome.";
  else if (displayName.length > 200) errors.displayName = "Use até 200 caracteres no nome.";
  // eslint-disable-next-line no-control-regex -- Preserve the existing server rejection of control characters.
  else if (/[\u0000-\u001f\u007f]/.test(displayName)) errors.displayName = "Remova os caracteres de controle do nome.";
  if (!email) errors.email = "Informe o e-mail.";
  else if (email.length > 254) errors.email = "Use até 254 caracteres no e-mail.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Informe um e-mail válido, como aluno@example.invalid.";
  return { fields: { displayName, email }, errors };
}
export type SyntheticRegistrationOutcome = "confirmed" | "rejected" | "failed" | "uncertain";
export type SyntheticRegistrationStatus = "idle" | "pending" | SyntheticRegistrationOutcome;
export type SyntheticRegistrationSubmit = (fields: StudentRegistrationFields, role: AccountRole) => Promise<SyntheticRegistrationOutcome>;
export const registrationFeedback: Record<SyntheticRegistrationStatus, string> = {
  idle: "",
  pending: "Processando simulação… Nenhum convite será enviado.",
  confirmed: "Simulação concluída. Nenhuma conta real foi criada e nenhum convite foi enviado.",
  rejected: "Simulação rejeitada. Revise os dados e tente novamente na prévia.",
  failed: "A simulação falhou sem concluir. Os dados foram preservados para nova tentativa na prévia.",
  uncertain: "Resultado sintético incerto. Não repita o envio. Este estado não confirma cadastro ou convite.",
};

/** Local presentation lifecycle only: no identity, Auth, transport or persistence.
 * Pending/confirmed/uncertain are locked. Throws/unknown results stay uncertain.
 * Recovery is allowed only for explicitly failed/rejected synthetic outcomes. */
export function createRegistrationController(submit: SyntheticRegistrationSubmit) {
  let status: SyntheticRegistrationStatus = "idle";
  const listeners = new Set<() => void>();
  const set = (next: SyntheticRegistrationStatus) => { status = next; listeners.forEach(notify => notify()); };
  return {
    getSnapshot: () => status,
    subscribe(notify: () => void) { listeners.add(notify); return () => { listeners.delete(notify); }; },
    async run(fields: StudentRegistrationFields, role: AccountRole = "student"): Promise<void> {
      if (!["idle", "failed", "rejected"].includes(status)) return;
      const validated = validateStudentRegistration(fields);
      if (Object.keys(validated.errors).length || !["student", "administrator"].includes(role)) return;
      set("pending");
      try {
        const result = await submit(Object.freeze({ ...validated.fields }), role);
        set(["confirmed", "rejected", "failed", "uncertain"].includes(result) ? result : "uncertain");
      } catch { set("uncertain"); }
    },
  };
}


export interface UserRegistrationDraft {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly role: AccountRole;
}
/** Presentation-only composition. Never decompose an existing full name. No new
 * persisted surname or operational administrator creation contract is defined. */
export function adaptUserRegistration(draft: UserRegistrationDraft) {
  const displayName = [draft.firstName.trim(), draft.lastName.trim()].filter(Boolean).join(" ");
  const result = validateStudentRegistration({ displayName, email: draft.email });
  const errors: Partial<Record<"firstName" | "lastName" | "email" | "role", string>> = {};
  if (!draft.firstName.trim()) errors.firstName = "Informe o nome.";
  else if (result.errors.displayName) errors.firstName = result.errors.displayName;
  if (result.errors.email) errors.email = result.errors.email;
  if (!["student", "administrator"].includes(draft.role)) errors.role = "Selecione uma função válida.";
  return { fields: result.fields, errors, role: draft.role };
}
