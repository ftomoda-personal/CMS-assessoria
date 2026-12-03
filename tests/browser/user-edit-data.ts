import type { EditContext, EditUser } from "../../src/features/user-edit/edit.ts";
// Embedded fictional portrait, generated locally as SVG; no external resource.
const portrait = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" fill="#707ea9"/><circle cx="32" cy="23" r="12" fill="#ebebeb"/><path d="M10 64a22 22 0 0 1 44 0" fill="#ebebeb"/></svg>');
const base: EditUser = { id: "edit-synthetic-1", firstName: "João Pedro", lastName: "da Conceição", email: "joao.pedro.sintetico@example.invalid", role: "student", status: "active", photo: portrait };
export const editScenarios: readonly { label: string; user: EditUser; context: EditContext }[] = [
  { label: "Aluno ativo", user: base, context: { ownAccount: false, lastActiveAdministrator: false } },
  { label: "Aluno desativado", user: { ...base, status: "disabled" }, context: { ownAccount: false, lastActiveAdministrator: false } },
  { label: "Aguardando ativação", user: { ...base, status: "pending_invitation" }, context: { ownAccount: false, lastActiveAdministrator: false } },
  { label: "Administrador elegível", user: { ...base, role: "administrator" }, context: { ownAccount: false, lastActiveAdministrator: false } },
  { label: "Própria conta administrativa", user: { ...base, role: "administrator" }, context: { ownAccount: true, lastActiveAdministrator: false } },
  { label: "Último administrador ativo", user: { ...base, role: "administrator" }, context: { ownAccount: false, lastActiveAdministrator: true } },
  { label: "Sem foto", user: { ...base, photo: null }, context: { ownAccount: false, lastActiveAdministrator: false } },
  { label: "Estado desconhecido", user: { ...base, status: "future_status" }, context: { ownAccount: false, lastActiveAdministrator: false } },
];
