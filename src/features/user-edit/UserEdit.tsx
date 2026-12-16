import { ResultFeedback, SimpleError } from '../user-feedback/ResultFeedback';
import { needsDialog } from '../user-feedback/operations.ts';
import { LoaderCircle } from 'lucide-react';
import { useId, useState, useSyncExternalStore } from "react";
import { Button, Dialog, Input, Radio, StatusBadge, Toast } from "@ftomoda/spectra-design-system";
import { PageHeader } from "../../components/PageHeader";
import { userRole, userStatus } from "../user-list/list.ts";
import { createEditController, editBlocked, editDirty, lifecycleBlock, roleBlock, validateEdit } from "./edit.ts";
import type { EditContext, EditOperation, EditUser, SyntheticEditCallbacks } from "./edit.ts";
import { EditPhoto } from "./EditPhoto";
import { useEditFeedbackSpace } from "./feedback.ts";
import "./user-edit.css";
const compactQuery = "(max-width: 600px)";
const subscribeCompact = (notify: () => void) => { const query = matchMedia(compactQuery); query.addEventListener("change", notify); return () => query.removeEventListener("change", notify); };
const compactSnapshot = () => matchMedia(compactQuery).matches;
const operationName: Record<EditOperation, string> = { save: "Salvar alterações", disable: "Desativar usuário", reactivate: "Reativar usuário", delete: "Excluir usuário" };
const outcomeText = { confirmed: "Simulação concluída. Nenhuma operação real foi executada.", rejected: "Simulação rejeitada. Seus dados foram preservados.", failed: "Falha recuperável na simulação. Seus dados foram preservados para nova tentativa.", uncertain: "Resultado incerto. Não repita a operação. Reconciliação sintética necessária; nenhuma conclusão pode ser afirmada." };
/** Isolated presentation; caller supplies synthetic context and explicit callbacks. */
export function UserEdit({ user, context, callbacks, initialChanges }: { user: EditUser; context: EditContext; callbacks: SyntheticEditCallbacks;initialChanges?:Partial<import("./edit.ts").EditDraft> }) {
  const [controller] = useState(() => {const next=createEditController(user,context,callbacks);if(initialChanges)next.change(initialChanges);return next;});
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const compact = useSyncExternalStore(subscribeCompact, compactSnapshot, () => false);
  const feedbackRef = useEditFeedbackSpace(state.outcome === "confirmed");
  const id = useId(), locked = editBlocked(state), dirty = editDirty(state.user, state.draft);
  const validation = validateEdit(state.user, state.draft), status = userStatus(state.user.status);
  const roleReason = roleBlock(state.user, context);
  const fields = <div className="edit-fields" key="fields">
    <div><Input id={`${id}-name`} showLabel={compact} size={compact ? "md" : "lg"} label="Nome" name="firstName" required value={state.draft.firstName} disabled={locked} validationState={validation.errors.firstName ? "error" : "default"}
      aria-invalid={!!validation.errors.firstName} aria-describedby={`${id}-name-help`} onChange={event => controller.change({ firstName: event.target.value })} />
    <p id={`${id}-name-help`} className={validation.errors.firstName ? "edit-error" : "edit-help"}>{validation.errors.firstName ?? "Nome e sobrenome juntos: até 200 caracteres, sem controles."}</p></div>
    <Input size={compact ? "md" : "lg"} label="Sobrenome (opcional)" name="lastName" value={state.draft.lastName} disabled={locked} onChange={event => controller.change({ lastName: event.target.value })} />
    <div><Input size={compact ? "md" : "lg"} label="E-mail — somente leitura" name="email" type="email" value={state.user.email} readOnly aria-describedby={`${id}-email-help`} />
    <p id={`${id}-email-help`} className="edit-help">Este endereço não pode ser alterado aqui. Você pode selecioná-lo e copiá-lo.</p></div>
    {state.user.photoKnowledge==='unknown' && <p role="status">Associação ou disponibilidade da fotografia não confirmada. A prévia anterior não comprova preservação.</p>}
    <EditPhoto value={state.user.photoKnowledge==='unknown'&&state.draft.photo===state.user.photo?null:state.draft.photo} disabled={locked} onChange={photo => controller.change({ photo })} />
  </div>;
  const statusOperation = state.user.status === "active" ? "disable" : "reactivate";
  const statusReason = lifecycleBlock(state, context, statusOperation);
  const deleteReason = lifecycleBlock(state, context, "delete");
  const statusPanel = <section className="edit-status edit-panel" aria-label="Estado da conta" key="status">
    <div className="edit-status-heading">
      <div className="edit-status-line"><span>Status:</span><StatusBadge variant={status.variant}>{status.label}</StatusBadge></div>
      <Button className="edit-status-action" type="button" size="sm" variant="tertiary" disabled={!!statusReason}
        aria-describedby={`${id}-state-help ${id}-${statusOperation}-help`} onClick={() => { void controller.request(statusOperation); }}>{operationName[statusOperation]}</Button>
    </div>
    <div className="edit-status-details">
      <p id={`${id}-state-help`}>{state.user.status === "active" ? "Conta ativa." : state.user.status === "disabled" ? "Conta desativada administrativamente."
        : state.user.status === "pending_invitation" ? "O usuário ainda não concluiu o fluxo de convite e criação de senha. Reativação manual e exclusão direta indisponíveis."
        : "Estado desconhecido. Ações de ciclo de vida indisponíveis."}</p>
      <p className="edit-help" id={`${id}-${statusOperation}-help`}>{statusReason ?? "Ação independente de Salvar, com confirmação."}</p>
    </div>
    <div className="edit-delete-action">
      <p className="edit-help" id={`${id}-delete-help`}>{deleteReason ?? "Exclusão apenas na memória desta prévia."}</p>
      <Button type="button" size="sm" variant="destructive" disabled={!!deleteReason}
        aria-describedby={`${id}-delete-help`} onClick={() => { void controller.request("delete"); }}>Excluir usuário</Button>
    </div>
  </section>;
  const dialog = state.dialog;
  const dialogTitle = dialog === "discard" ? "Descartar alterações?" : dialog === "save" ? "Confirmar alteração de função?" : dialog ? `${operationName[dialog]}?` : "Confirmar";
  const dialogDescription = dialog === "discard" ? "As alterações não salvas serão descartadas. Nenhum dado será aplicado."
    : dialog === "save" ? `Função anterior: ${userRole(state.user.role)}. Nova função: ${userRole(state.draft.role)}. A confirmação salva também os dados cadastrais editados, somente nesta simulação.`
    : dialog === "delete" ? "Esta ação não poderá ser desfeita na simulação. Nenhuma conta real será excluída."
    : "Confirme esta ação sintética independente. Nenhuma conta real será alterada.";
  return <section className="user-edit edit-feedback-surface" aria-busy={!!state.processing}>
    <PageHeader title="EDITAR USUÁRIO" />
    <p className="edit-help">{context.ownAccount ? "Contexto sintético: sua própria conta administrativa." : context.lastActiveAdministrator ? "Contexto sintético: último administrador ativo." : "Contexto sintético: edição de outro usuário."}</p>
    {state.processing && <p role="status">Processando: {operationName[state.processing]}. Apenas simulação…</p>}
    {state.outcome && !state.result && <Toast ref={feedbackRef} className={state.outcome === "confirmed" ? "edit-feedback" : undefined} variant={state.outcome === "confirmed" ? "success" : state.outcome === "uncertain" ? "warning" : "error"}
      title={state.operation ? operationName[state.operation] : "Simulação"} description={outcomeText[state.outcome]} showCloseButton={false} />}
    {state.result && !needsDialog(state.result) && state.outcome!=='confirmed' && <SimpleError result={state.result}/>}
    {state.result && locked && !state.resultOpen && <p role="alert">Há resultado pendente de reconciliação. Não repita as alterações.</p>}
    {state.result && !state.resultOpen && <Button type="button" variant="tertiary" onClick={()=>controller.showResult()}>Consultar resultado por etapa</Button>}
    <form aria-label="Editar usuário — simulação" noValidate onSubmit={event => { event.preventDefault(); void controller.request("save"); }}>
      <div className="edit-grid">
        {!compact && <label className="edit-name-label" htmlFor={`${id}-name`}>Nome <span className="spectra-input__required" aria-hidden="true">*</span></label>}
        {compact ? [statusPanel, fields] : [fields, statusPanel]}
        <fieldset className="edit-role edit-panel" disabled={locked || !!roleReason} aria-describedby={`${id}-role-help`}>
          <legend>Função</legend>
          <p className="edit-role-label" aria-hidden="true">Função</p>
          <Radio name={`${id}-role`} value="student" label="Aluno" checked={state.draft.role === "student"} onChange={() => controller.change({ role: "student" })} />
          <Radio name={`${id}-role`} value="administrator" label="Administrador" checked={state.draft.role === "administrator"} onChange={() => controller.change({ role: "administrator" })} />
          <p id={`${id}-role-help`} className="edit-help">{roleReason ?? "Alterar função exige confirmação ao salvar. Nenhuma permissão real será concedida."}</p>
        </fieldset>
      </div>
      <div className="edit-actions"><Button size={compact ? "sm" : "md"} type="button" variant="tertiary" disabled={locked} onClick={() => controller.cancel()}>Cancelar</Button>
        <Button size={compact ? "sm" : "md"} type="submit" disabled={!controller.saveEligible()} leadingIcon={state.processing==='save'?<LoaderCircle className="login-loader" aria-hidden="true"/>:undefined}>{state.processing==='save'?"Salvando...":"Salvar"}</Button></div>
      <p className="edit-help">{dirty ? "Há alterações cadastrais pendentes. Salve ou use Cancelar para descartá-las antes de executar ações de status ou exclusão." : "Nenhuma alteração cadastral pendente."}</p>
    </form>
    {state.result && <ResultFeedback result={state.result} open={state.resultOpen} onAcknowledge={()=>controller.acknowledgeResult()}/>}
    <Dialog open={!!dialog} onOpenChange={open => { if (!open) controller.closeDialog(); }} title={dialogTitle} description={dialogDescription} closeLabel="Fechar confirmação"
      footer={<><Button type="button" variant="tertiary" onClick={() => controller.closeDialog()}>{dialog === "discard" ? "Continuar editando" : "Cancelar"}</Button>
        <Button type="button" variant={dialog === "delete" ? "destructive" : "primary"} onClick={() => { void controller.confirm(); }}>{dialog === "discard" ? "Descartar e voltar" : dialog === "delete" ? "Excluir usuário" : "Confirmar"}</Button></>} />
  </section>;
}
