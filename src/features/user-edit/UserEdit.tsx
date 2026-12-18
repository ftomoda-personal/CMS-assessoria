import {InvitationActions,InvitationFeedback} from './InvitationManagement';
import {invitationDescription,invitationFacts,invitationPending} from './invitation.ts';
import { actionApplicable, coherentFacts, managementAction, statusDescription, lifecycleDialog, lifecycleSuccess } from './lifecycle.ts';
import { SuccessToast } from '../user-feedback/SuccessToast';
import { ResultFeedback, SimpleError } from '../user-feedback/ResultFeedback';
import { needsDialog } from '../user-feedback/operations.ts';
import { LoaderCircle } from 'lucide-react';
import { useId, useState, useSyncExternalStore } from "react";
import { Button, Dialog, Input, Radio, StatusBadge, Toast } from "@ftomoda/spectra-design-system";
import { PageHeader } from "../../components/PageHeader";
import { userRole, userStatus } from "../user-list/list.ts";
import { createEditController, editBlocked, editDirty, lifecycleBlock, roleBlock, profileEditable, validateEdit } from "./edit.ts";
import type { EditContext, EditOperation, EditUser, SyntheticEditCallbacks } from "./edit.ts";
import { EditPhoto } from "./EditPhoto";
import "./user-edit.css";
const compactQuery = "(max-width: 600px)";
const subscribeCompact = (notify: () => void) => { const query = matchMedia(compactQuery); query.addEventListener("change", notify); return () => query.removeEventListener("change", notify); };
const compactSnapshot = () => matchMedia(compactQuery).matches;
const operationName: Record<EditOperation, string> = { save: "Salvar alterações", disable: "Desativar usuário", reactivate: "Reativar usuário", delete: "Excluir usuário", cancel: "Cancelar cadastro" };
const outcomeText = { conflict:"A situação do usuário mudou. Verifique os dados antes de continuar.", blocked:"Esta ação está indisponível para este usuário.", confirmed: "Simulação concluída. Nenhuma operação real foi executada.", rejected: "Simulação rejeitada. Seus dados foram preservados.", failed: "Falha recuperável na simulação. Seus dados foram preservados para nova tentativa.", uncertain: "Resultado incerto. Não repita a operação. Reconciliação sintética necessária; nenhuma conclusão pode ser afirmada." };
/** Isolated presentation; caller supplies synthetic context and explicit callbacks. */
export function UserEdit({ user, context, callbacks, initialChanges }: { user: EditUser; context: EditContext; callbacks: SyntheticEditCallbacks;initialChanges?:Partial<import("./edit.ts").EditDraft> }) {
  const [dismissed,setDismissed] = useState<string|null>(null);
  const [controller] = useState(() => {const next=createEditController(user,context,callbacks);if(initialChanges)next.change(initialChanges);return next;});
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const compact = useSyncExternalStore(subscribeCompact, compactSnapshot, () => false);
  const id = useId(), locked = editBlocked(state) || !profileEditable(state.user), dirty = editDirty(state.user, state.draft);
  const validation = validateEdit(state.user, state.draft), status = userStatus(coherentFacts(state.user)&&(!state.user.invitation||invitationFacts(state.user))?state.user.status:undefined);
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
  const statusOperation = actionApplicable(state.user,'disable')?'disable':actionApplicable(state.user,'reactivate')?'reactivate':null;
  const statusReason = statusOperation?lifecycleBlock(state, context, statusOperation):null;
  const management = managementAction(state.user);
  const managementReason = management?lifecycleBlock(state,context,management):null;
  const actionButton=(operation:'disable'|'reactivate'|'delete'|'cancel',reason:string|null)=><Button className="edit-lifecycle-button" type="button" size="sm" variant={operation==='delete'||operation==='cancel'?'destructive':'tertiary'} disabled={!!reason||!!state.processing}
    aria-busy={state.processing===operation} aria-label={state.processing===operation?{disable:'Desativando…',reactivate:'Reativando…',delete:'Excluindo…',cancel:'Cancelando…'}[operation]:undefined}
    leadingIcon={state.processing===operation?<LoaderCircle className="login-loader" aria-hidden="true"/>:undefined}
    aria-describedby={`${id}-${operation}-help`} onClick={()=>{setDismissed(null);void controller.request(operation);}}>
    {lifecycleDialog(operation,'').label}</Button>;
  const statusPanel = <section className="edit-status edit-panel" aria-label="Estado da conta" key="status">
    <div className="edit-status-heading">
      <div className="edit-status-line"><span>Status:</span><StatusBadge variant={status.variant}>{status.label}</StatusBadge></div>
      <p className="edit-status-description" id={`${id}-state-help`}>{state.user.invitation?invitationDescription(state.user):statusDescription(state.user)}</p>
      {statusOperation&&actionButton(statusOperation,statusReason)}
      {state.user.invitation&&<InvitationActions state={state} controller={controller}/>}
    </div>
    {statusOperation&&statusReason&&<p className="edit-help" id={`${id}-${statusOperation}-help`}>{statusReason}</p>}
  </section>;
  const managementPanel=management&&<section className="edit-management edit-panel" aria-labelledby={`${id}-management-title`}>
    <h2 id={`${id}-management-title`}>Gerenciamento do cadastro</h2>
    <p className="edit-help">{management==='cancel'?'Encerra definitivamente este cadastro pendente.':'Remove este usuário da gestão corrente, preservando seu histórico.'}</p>
    {actionButton(management,managementReason)}
    {managementReason&&<p className="edit-help" id={`${id}-${management}-help`}>{managementReason}</p>}
  </section>;
  const dialog = state.dialog;
  const managementDialog=dialog&&dialog!=="save"&&dialog!=="discard"?lifecycleDialog(dialog,[state.user.firstName,state.user.lastName].filter(Boolean).join(" ")):null;
  const dialogTitle = dialog === "discard" ? "Descartar alterações?" : dialog === "save" ? "Confirmar alteração de função?" : managementDialog?.title??"Confirmar";
  const dialogDescription = dialog === "discard" ? "As alterações não salvas serão descartadas. Nenhum dado será aplicado."
    : dialog === "save" ? `Função anterior: ${userRole(state.user.role)}. Nova função: ${userRole(state.draft.role)}. A confirmação salva também os dados cadastrais editados, somente nesta simulação.`
    : managementDialog?`${managementDialog.description}\n\n${managementDialog.complement}`:"";
  return <section className="user-edit edit-feedback-surface" aria-busy={!!state.processing}>
    <PageHeader title="EDITAR USUÁRIO" />
    <p className="edit-help">{context.ownAccount ? "Contexto sintético: sua própria conta administrativa." : context.lastActiveAdministrator ? "Contexto sintético: último administrador ativo." : "Contexto sintético: edição de outro usuário."}</p>
    {state.processing && <p role="status">Processando: {operationName[state.processing]}. Apenas simulação…</p>}
    {state.outcome==='confirmed'&&state.operation&&state.operation!=='save'&&dismissed!==`${state.operation}-${state.user.lifecycle?.version}`&&<SuccessToast key={`${state.operation}-${state.user.lifecycle?.version}`} title={lifecycleSuccess[state.operation].title} message={lifecycleSuccess[state.operation].description} onDismiss={()=>setDismissed(`${state.operation}-${state.user.lifecycle?.version}`)}/>}
    {state.outcome&&state.outcome!=='confirmed'&&state.outcome!=='uncertain'&&state.operation!=='save'&&dismissed!==state.outcome&&<Toast variant="error" title={state.outcome==='conflict'?'A situação do usuário mudou.':'Não foi possível concluir a operação.'} description={outcomeText[state.outcome]} onDismiss={()=>setDismissed(state.outcome)}/>}
    {state.user.invitation&&<InvitationFeedback state={state} controller={controller}/>}
    {state.user.pendingLifecycle&&<div role="alert"><p>O resultado desta operação precisa ser verificado antes de uma nova tentativa.</p><Button variant="tertiary" onClick={()=>controller.showLifecycleResult()}>Consultar operação pendente</Button></div>}
    {state.result && state.operation==='save' && !needsDialog(state.result) && state.outcome!=='confirmed' && <SimpleError result={state.result}/>}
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
      {managementPanel}
      <div className="edit-actions"><Button size={compact ? "sm" : "md"} type="button" variant="tertiary" disabled={!!state.processing || locked&&!state.user.pendingLifecycle&&!invitationPending(state.user)} onClick={() => controller.cancel()}>Cancelar</Button>
        <Button size={compact ? "sm" : "md"} type="submit" disabled={!controller.saveEligible()} leadingIcon={state.processing==='save'?<LoaderCircle className="login-loader" aria-hidden="true"/>:undefined}>{state.processing==='save'?"Salvando...":"Salvar"}</Button></div>
      <p className="edit-help">{dirty ? "Há alterações cadastrais pendentes. Salve ou use Cancelar para descartá-las antes de executar ações de gerenciamento." : "Nenhuma alteração cadastral pendente."}</p>
    </form>
    {state.result && <ResultFeedback result={state.result} open={state.resultOpen} onAcknowledge={()=>controller.acknowledgeResult()}/>}
    <Dialog className="edit-lifecycle-result" open={state.lifecycleResultOpen} onOpenChange={open=>{if(!open)controller.closeLifecycleResult();}} title="Não foi possível confirmar a operação." description="O resultado desta operação precisa ser verificado antes de uma nova tentativa." closeLabel="Fechar resultado indeterminado" footer={<Button variant="secondary" onClick={()=>controller.closeLifecycleResult()}>Voltar</Button>}/>
    <Dialog open={!!dialog} onOpenChange={open => { if (!open) controller.closeDialog(); }} title={dialogTitle} description={dialogDescription} className="edit-confirmation" closeLabel="Fechar confirmação"
      footer={<><Button type="button" variant="secondary" onClick={() => controller.closeDialog()}>{dialog === "discard" ? "Continuar editando" : "Voltar"}</Button>
        <Button type="button" variant={(dialog === "delete"||dialog === "cancel") ? "destructive" : "primary"} onClick={() => { void controller.confirm(); }}>{dialog === "discard" ? "Descartar e voltar" : managementDialog?.label??"Confirmar"}</Button></>} />
  </section>;
}
