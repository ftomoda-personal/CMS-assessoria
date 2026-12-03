import type { AccountRole } from "../accounts/domain.ts";
import { adaptUserRegistration } from "../student-registration/form.ts";

/** Synthetic presentation context only; never an authorization capability. */
export interface EditContext { readonly ownAccount: boolean; readonly lastActiveAdministrator: boolean }
export type LocalPhoto = File | string | null;
export interface EditUser {
  readonly id: string; readonly firstName: string; readonly lastName: string;
  readonly email: string; readonly role: AccountRole; readonly status: string; readonly photo: LocalPhoto;
}
export interface EditDraft { readonly firstName: string; readonly lastName: string; readonly role: AccountRole; readonly photo: LocalPhoto }
export type EditOperation = "save" | "disable" | "reactivate" | "delete";
export type EditOutcome = "confirmed" | "rejected" | "failed" | "uncertain";
export type EditDialog = EditOperation | "discard" | null;
/** Not an RPC contract. Photo stays local and email is deliberately absent. */
export interface SyntheticEditCallbacks {
  save: (changes: { readonly displayName: string; readonly role: AccountRole }) => Promise<EditOutcome>;
  disable: () => Promise<EditOutcome>;
  reactivate: () => Promise<EditOutcome>;
  delete: () => Promise<EditOutcome>;
  onReturn: () => void;
  onConfirmed: (operation: EditOperation, user: EditUser) => void;
}
export interface EditSnapshot {
  readonly user: EditUser; readonly draft: EditDraft; readonly dialog: EditDialog;
  readonly processing: EditOperation | null; readonly outcome: EditOutcome | null; readonly operation: EditOperation | null;
}
const toDraft = (user: EditUser): EditDraft => ({ firstName: user.firstName, lastName: user.lastName, role: user.role, photo: user.photo });
export function validateEdit(user: EditUser, draft: EditDraft) {
  return adaptUserRegistration({ ...draft, email: user.email });
}
export function editDirty(user: EditUser, draft: EditDraft): boolean {
  return user.firstName !== draft.firstName || user.lastName !== draft.lastName || user.role !== draft.role || user.photo !== draft.photo;
}
export function editBlocked(state: EditSnapshot): boolean { return !!state.processing || state.outcome === "uncertain"; }
export function roleBlock(user: EditUser, context: EditContext): string | null {
  return context.ownAccount ? "Você não pode alterar a própria função."
    : context.lastActiveAdministrator && user.role === "administrator" && user.status === "active" ? "A função do último administrador ativo deve ser preservada." : null;
}
export function lifecycleBlock(state: EditSnapshot, context: EditContext, operation: Exclude<EditOperation, "save">): string | null {
  if (editBlocked(state)) return "Há uma operação em processamento ou com resultado incerto. Aguarde reconciliação.";
  if (editDirty(state.user, state.draft)) return "Salve ou descarte as alterações cadastrais antes desta ação.";
  if (context.ownAccount) return "Você não pode desativar ou excluir a própria conta.";
  if (context.lastActiveAdministrator && state.user.role === "administrator" && state.user.status === "active") return "O último administrador ativo deve ser preservado.";
  if (state.user.status === "pending_invitation") return "Aguardando convite e criação de senha. Reativação manual e exclusão direta indisponíveis.";
  if (!["active", "disabled"].includes(state.user.status)) return "Estado desconhecido: ações de ciclo de vida indisponíveis.";
  if (operation === "disable" && state.user.status !== "active") return "Somente contas ativas podem ser desativadas.";
  if (operation === "reactivate" && state.user.status !== "disabled") return "Somente contas desativadas administrativamente podem ser reativadas.";
  if (operation === "delete" && state.user.status !== "disabled") return "Desative a conta antes de excluir. Contas ativas não podem ser excluídas.";
  return null;
}
export function createEditController(initial: EditUser, context: EditContext, callbacks: SyntheticEditCallbacks) {
  let state: EditSnapshot = { user: { ...initial }, draft: toDraft(initial), dialog: null, processing: null, outcome: null, operation: null };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<EditSnapshot>) => { state = { ...state, ...patch }; listeners.forEach(notify => notify()); };
  function saveEligible() {
    return !editBlocked(state) && editDirty(state.user, state.draft) && !Object.keys(validateEdit(state.user, state.draft).errors).length
      && !(state.draft.role !== state.user.role && roleBlock(state.user, context));
  }
  async function execute(operation: EditOperation) {
    if (operation === "save" ? !saveEligible() : lifecycleBlock(state, context, operation)) return;
    const draft = state.draft;
    set({ dialog: null, processing: operation, outcome: null, operation });
    let outcome: EditOutcome;
    try {
      const result = operation === "save" ? await callbacks.save(Object.freeze({ displayName: validateEdit(state.user, draft).fields.displayName, role: draft.role })) : await callbacks[operation]();
      outcome = ["confirmed", "rejected", "failed", "uncertain"].includes(result) ? result : "uncertain";
    } catch { outcome = "uncertain"; }
    if (outcome !== "confirmed") { set({ processing: null, outcome }); return; }
    const user = operation === "save" ? { ...state.user, ...draft }
      : operation === "disable" ? { ...state.user, status: "disabled" }
      : operation === "reactivate" ? { ...state.user, status: "active" } : state.user;
    set({ user, draft: toDraft(user), processing: null, outcome });
    callbacks.onConfirmed(operation, user);
  }
  return {
    getSnapshot: () => state,
    subscribe(notify: () => void) { listeners.add(notify); return () => { listeners.delete(notify); }; },
    change(patch: Partial<EditDraft>) {
      if (editBlocked(state) || state.dialog) return;
      if (patch.role && patch.role !== state.user.role && roleBlock(state.user, context)) return;
      set({ draft: { ...state.draft, ...patch }, outcome: null });
    },
    saveEligible,
    async request(operation: EditOperation) {
      if (state.dialog || editBlocked(state)) return;
      if (operation === "save") {
        if (!saveEligible()) return;
        if (state.draft.role === state.user.role) { await execute(operation); return; }
      } else if (lifecycleBlock(state, context, operation)) return;
      set({ dialog: operation });
    },
    cancel() {
      if (editBlocked(state) || state.dialog) return;
      if (editDirty(state.user, state.draft)) set({ dialog: "discard" }); else callbacks.onReturn();
    },
    closeDialog() { if (!editBlocked(state)) set({ dialog: null }); },
    async confirm() {
      const dialog = state.dialog;
      if (!dialog || editBlocked(state)) return;
      if (dialog === "discard") { set({ dialog: null, draft: toDraft(state.user), outcome: null }); callbacks.onReturn(); }
      else await execute(dialog);
    },
  };
}
