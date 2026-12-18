import {useState} from 'react';
import {Button,Dialog,Toast} from '@ftomoda/spectra-design-system';
import {LoaderCircle} from 'lucide-react';
import {SuccessToast} from '../user-feedback/SuccessToast';
import {invitationFacts,invitationLabels,invitationPending,invitationState,lastAttemptLabel} from './invitation.ts';
import type {EditSnapshot,createEditController} from './edit.ts';
type Controller=ReturnType<typeof createEditController>;
export function InvitationActions({state,controller}:{state:EditSnapshot;controller:Controller}){
 const f=invitationFacts(state.user),status=invitationState(state.user),date=lastAttemptLabel(state.user);
 if(!f||!status)return null;
 const action=invitationPending(state.user)?'verify':['failed','expired'].includes(status)?'resend':null;
 return <><p className="edit-invitation-meta edit-help">Situação do convite: {invitationLabels[status]}.</p>{date&&<p className="edit-invitation-meta edit-help">Última tentativa: {date} (São Paulo).</p>}
 {action&&<><Button type="button" size="sm" variant="tertiary" className="edit-lifecycle-button edit-invitation-action" disabled={!!controller.invitationReason(action)} aria-busy={state.invitationProcessing===action} aria-label={state.invitationProcessing===action?(action==='resend'?'Reenviando convite…':'Verificando envio…'):undefined} leadingIcon={state.invitationProcessing===action?<LoaderCircle className="login-loader" aria-hidden="true"/>:undefined} onClick={()=>void controller.requestInvitation(action)}>{action==='resend'?'Reenviar convite':'Verificar envio'}</Button>
 {controller.invitationReason(action)&&<p className="edit-invitation-meta edit-help">{controller.invitationReason(action)}</p>}</>}
 </>;
}
export function InvitationFeedback({state,controller}:{state:EditSnapshot;controller:Controller}){
 const [dismissed,setDismissed]=useState(-1);const name=[state.user.firstName,state.user.lastName].filter(Boolean).join(' ');const feedback=state.invitationFeedback;
 const title=state.invitationConfirm?'Reenviar convite?':state.invitationDialog==='recurring'?'Não foi possível reenviar o convite':'Não foi possível confirmar o envio';
 const description=state.invitationConfirm?`Um novo convite será solicitado para o e-mail cadastrado de ${name}.\n\n${state.user.email}`:state.invitationDialog==='recurring'?`O cadastro de ${name} foi preservado. Você pode tentar novamente mais tarde ou cancelar o cadastro.`:'O resultado deste envio precisa ser verificado antes de uma nova tentativa.';
 const message=feedback==='query-failed'?'Não foi possível verificar o envio. O resultado anterior ainda precisa ser verificado.':feedback==='inconclusive'?'A verificação não confirmou o resultado. O reenvio permanece bloqueado.':feedback==='partial'?'Parte da operação foi confirmada. O envio ainda precisa ser verificado.':feedback==='conflict'?'A situação do cadastro mudou. Verifique as informações antes de continuar.':feedback==='blocked'?'Esta operação está indisponível para este cadastro.':'Não foi possível enviar o convite.';
 return <>
 {feedback==='accepted'&&dismissed!==state.invitationSerial&&<SuccessToast key={state.invitationSerial} title="Solicitação de envio aceita" message="Aguardando a conclusão do cadastro pelo usuário." onDismiss={()=>setDismissed(state.invitationSerial)}/>}
 {feedback&&!['accepted','uncertain','recurring'].includes(feedback)&&dismissed!==state.invitationSerial&&<Toast key={state.invitationSerial} variant="error" title={feedback==='conflict'?'A situação do cadastro mudou':'Não foi possível concluir a operação'} description={message} closeLabel="Fechar mensagem" onDismiss={()=>setDismissed(state.invitationSerial)}/>}
 {invitationPending(state.user)&&<div role="status"><p>O resultado deste envio precisa ser verificado antes de uma nova tentativa.</p><Button variant="tertiary" onClick={()=>controller.showInvitationResult()}>Consultar envio pendente</Button></div>}
 <Dialog className="edit-confirmation edit-lifecycle-result" open={state.invitationConfirm||!!state.invitationDialog} onOpenChange={open=>{if(!open)controller.closeInvitation();}} title={title} description={description} closeLabel="Fechar mensagem de convite" footer={<>{state.invitationConfirm&&<Button variant="secondary" onClick={()=>controller.closeInvitation()}>Voltar</Button>}<Button onClick={()=>{if(state.invitationConfirm)void controller.confirmInvitation();else controller.closeInvitation();}}>{state.invitationConfirm?'Reenviar':'Entendi'}</Button></>}/>
 </>;
}
