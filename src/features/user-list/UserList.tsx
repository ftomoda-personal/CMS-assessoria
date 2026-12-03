import { useReducer } from "react";
import { Button, FilterGroup, IconButton, Input, Pagination, StatusBadge,
  Table, TableHeader, TableHeaderRow, TableHeaderCell, TableBody, TableRow, TableCell } from "@ftomoda/spectra-design-system";
import { Pencil, Plus, Search } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { deriveUserList, initialUserListControls, userFilters, userListReducer, userRole, userStatus } from "./list.ts";
import type { UserListState } from "./list.ts";
import "../../components/listings.css";
import "./user-list.css";

/** Read-only local presentation; actions are intentions supplied by the caller.
 * No providers, session, transport, route or mutation is created here. */
export function UserList({ state, pageSize, onAdd, onEdit }: {
  readonly state: UserListState;
  readonly pageSize: number;
  readonly onAdd: () => void;
  readonly onEdit: (userId: string) => void;
}) {
  const [controls, dispatch] = useReducer(userListReducer, initialUserListControls);
  const ready = state.kind === "ready";
  const users = ready ? state.users : [];
  const result = deriveUserList(users, controls, pageSize);
  const summary = `Mostrando ${result.start}-${result.end} de ${result.total} usuários`;
  const emptyMessage = users.length === 0 ? "Nenhum usuário cadastrado nesta base sintética."
    : controls.query.trim() ? "Nenhum usuário encontrado para esta pesquisa e status." : "Nenhum usuário neste status.";
  return <div className="cms-list user-list" aria-busy={state.kind === "loading"}>
    <PageHeader title="USUÁRIOS" description="Gerencie os usuários e suas permissões"
      actions={<Button type="button" leadingIcon={<Plus size={16} aria-hidden="true" />} disabled={!ready} onClick={onAdd}>Adicionar usuário</Button>} />
    <div className="user-list-search"><Input showLabel={false} aria-label="Procure um usuário" placeholder="Procure um usuário" trailingIcon={<Search aria-hidden="true" />} value={controls.query} disabled={!ready}
      onChange={event => dispatch({ type: "query", value: event.target.value })} /></div>
    <div className="cms-list-filters" role="region" aria-label="Filtros de usuários" tabIndex={0}
      onFocusCapture={event => { if (event.target instanceof HTMLButtonElement) event.target.scrollIntoView({ block: "nearest", inline: "nearest" }); }}>
      <FilterGroup aria-label="Filtrar usuários por status" options={userFilters.map(option => ({ ...option, count: result.counts[option.value], disabled: !ready }))}
        value={controls.filter} onValueChange={value => { const filter = userFilters.find(option => option.value === value); if (filter) dispatch({ type: "filter", value: filter.value }); }} />
    </div>
    {state.kind === "loading" ? <p role="status">Carregando usuários…</p>
      : state.kind === "error" ? <p role="alert">Não foi possível carregar os usuários. Nenhum dado está sendo exibido.</p>
      : <div className="user-list-table-scroll" role="region" aria-label="Tabela de usuários" tabIndex={0}>
        <Table className="user-list-table" aria-label="Usuários — dados sintéticos">
          <colgroup><col className="user-col-email" /><col className="user-col-name" /><col className="user-col-name" /><col className="user-col-status" /><col className="user-col-role" /><col className="user-col-actions" /></colgroup>
          <TableHeader><TableHeaderRow>
            <TableHeaderCell scope="col"><span className="user-desktop">E-mail</span><span className="user-compact">Usuário</span></TableHeaderCell>
            <TableHeaderCell className="user-desktop" scope="col">Nome</TableHeaderCell>
            <TableHeaderCell className="user-desktop" scope="col">Sobrenome</TableHeaderCell>
            <TableHeaderCell scope="col">Status</TableHeaderCell>
            <TableHeaderCell className="user-role" scope="col">Função</TableHeaderCell>
            <TableHeaderCell scope="col">Ações</TableHeaderCell>
          </TableHeaderRow></TableHeader>
          <TableBody>
            {result.visible.map(user => { const status = userStatus(user.status); return <TableRow key={user.id}>
              <TableCell><span className="user-desktop">{user.email}</span>
                <div className="user-compact user-identity"><span>{user.displayName}</span>
                  <span className="user-email" tabIndex={0} aria-label={`E-mail: ${user.email}`} title={user.email}>{user.email}</span>
                </div></TableCell>
              <TableCell className="user-desktop">{user.firstName || "—"}</TableCell><TableCell className="user-desktop">{user.lastName || "—"}</TableCell>
              <TableCell><StatusBadge variant={status.variant}>{status.label}</StatusBadge></TableCell>
              <TableCell className="user-role">{userRole(user.role)}</TableCell>
              <TableCell><IconButton type="button" icon={Pencil} variant="tertiary" size="small" aria-label={`Editar usuário: ${user.displayName} (${user.email})`} onClick={() => onEdit(user.id)} /></TableCell>
            </TableRow>; })}
            {result.total === 0 && <TableRow><TableCell colSpan={6}><span role="status">{emptyMessage}</span></TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>}
    <footer>
      {ready && result.totalPages > 0 ? <Pagination aria-label="Paginação de usuários" currentPage={result.currentPage} totalPages={result.totalPages}
        onPageChange={value => dispatch({ type: "page", value })} summary={summary} previousLabel="Página anterior" nextLabel="Próxima página" getPageLabel={page => `Página ${page}`} />
        : ready ? <span>{summary}</span> : <span>Registros indisponíveis.</span>}
    </footer>
  </div>;
}
