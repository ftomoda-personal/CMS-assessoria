import type { AccountRole, AccountStatus } from "../accounts/domain.ts";

/** Explicit presentation projection, not a backend read or authority contract.
 * Separate name parts are optional: never split a server displayName to fill them. */
export interface UserListItem {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly firstName?: string;
  readonly lastName?: string;
  readonly role: AccountRole;
  readonly status: AccountStatus;
}
export type UserListState = { readonly kind: "loading" } | { readonly kind: "error" }
  | { readonly kind: "ready"; readonly users: readonly UserListItem[] };
export const userFilters = [
  { value: "all", label: "Todos" },
  { value: "active", label: "Ativos" },
  { value: "disabled", label: "Inativos" },
] as const;
export type UserFilter = typeof userFilters[number]["value"];
export interface UserListControls { readonly query: string; readonly filter: UserFilter; readonly page: number }
export const initialUserListControls: UserListControls = { query: "", filter: "all", page: 1 };
export type UserListAction = { type: "query"; value: string } | { type: "filter"; value: UserFilter } | { type: "page"; value: number };
export function userListReducer(state: UserListControls, action: UserListAction): UserListControls {
  if (action.type === "query") return { ...state, query: action.value, page: 1 };
  if (action.type === "filter") return { ...state, filter: action.value, page: 1 };
  return Number.isSafeInteger(action.value) && action.value > 0 ? { ...state, page: action.value } : state;
}
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
export function deriveUserList(users: readonly UserListItem[], controls: UserListControls, pageSize: number) {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) throw new RangeError("Invalid local page size");
  const term = normalize(controls.query);
  const searched = users.filter(user => [user.firstName ?? "", user.lastName ?? "", user.displayName,
    `${user.firstName ?? ""} ${user.lastName ?? ""}`, user.email].some(value => normalize(value).includes(term)));
  const counts = { all: searched.length, active: searched.filter(user => userStatusFilter(user.status) === "active").length,
    disabled: searched.filter(user => userStatusFilter(user.status) === "disabled").length };
  const filtered = controls.filter === "all" ? searched : searched.filter(user => userStatusFilter(user.status) === controls.filter);
  const total = filtered.length, totalPages = Math.ceil(total / pageSize);
  const currentPage = Math.min(controls.page, Math.max(1, totalPages));
  const offset = (currentPage - 1) * pageSize;
  const visible = filtered.slice(offset, offset + pageSize);
  return { counts, visible, total, totalPages, currentPage, start: total ? offset + 1 : 0, end: offset + visible.length };
}
export function userStatus(status: unknown): { label: string; variant: "success" | "error" | "warning" } {
  switch (status) {
    case "active": return { label: "Ativo", variant: "success" };
    case "disabled": return { label: "Inativo", variant: "error" };
    case "pending_invitation": return { label: "Inativo", variant: "error" };
    default: return { label: "Estado desconhecido", variant: "warning" };
  }
}
export function userRole(role: unknown): string {
  return role === "student" ? "Aluno" : role === "administrator" ? "Administrador" : "Função não reconhecida";
}

/** Visual grouping only: pending accounts are ineligible in the existing domain. */
export function userStatusFilter(status: unknown): Exclude<UserFilter, "all"> | null {
  return status === "active" ? "active" : status === "disabled" || status === "pending_invitation" ? "disabled" : null;
}
