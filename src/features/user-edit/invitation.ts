import type { EditContext, EditSnapshot, EditUser } from './edit.ts';
import {requiresReconciliation} from '../user-feedback/operations.ts';
import {coherentFacts,unsavedManagement} from './lifecycle.ts';
export type InvitationAction='resend'|'verify';
/** Minimized synthetic presentation observation; not a dispatch capability or provider proof. */
export interface InvitationFacts {
 readonly source:'synthetic-contract';readonly attemptId:string;readonly version:number;
 readonly state:'accepted'|'failed'|'expired'|'uncertain'|'partial';
 readonly confirmedFailures:number;readonly resendAllowed:boolean;readonly verifyAllowed:boolean;
 readonly qualifiedVerification:boolean;readonly authority:boolean;readonly lastAttemptAt?:string;
}
export type InvitationReply={readonly kind:'observed';readonly user:EditUser}|{readonly kind:'uncertain'|'query-failed'|'inconclusive'|'conflict'|'blocked'};
export type InvitationFeedback='accepted'|'failed'|'recurring'|'uncertain'|'partial'|'query-failed'|'inconclusive'|'conflict'|'blocked';
export function invitationFacts(user:EditUser):InvitationFacts|null {
 const f=user?.invitation;
 return coherentFacts(user)&&user.status==='pending_invitation'&&f?.source==='synthetic-contract'&&typeof f.attemptId==='string'&&!!f.attemptId&&Number.isSafeInteger(f.version)&&f.version>0&&Number.isSafeInteger(f.confirmedFailures)&&f.confirmedFailures>=0&&['accepted','failed','expired','uncertain','partial'].includes(f.state)&&[f.resendAllowed,f.verifyAllowed,f.qualifiedVerification,f.authority].every(x=>typeof x==='boolean')?f:null;
}
export function invitationState(user:EditUser){return invitationFacts(user)?user.pendingInvitation&&user.invitation!.state!=='partial'?'uncertain':user.invitation!.state:null;}
export function invitationPending(user:EditUser){return !!user.pendingInvitation||['uncertain','partial'].includes(invitationState(user)??'');}
export function invitationBlock(state:EditSnapshot,context:EditContext,action:InvitationAction,available=true):string|null {
 const f=invitationFacts(state.user);if(!f)return 'Não foi possível confirmar a situação do convite. As ações estão indisponíveis.';
 if(state.processing||state.invitationProcessing||state.dialog||state.resultOpen||state.invitationDialog)return 'Há uma operação ou confirmação em andamento.';
 if(state.user.pendingLifecycle||state.result&&requiresReconciliation(state.result)||state.operation==='save'&&state.outcome==='uncertain')return 'Há uma operação pendente de reconciliação.';
 if(state.user.firstName!==state.draft.firstName||state.user.lastName!==state.draft.lastName||state.user.photo!==state.draft.photo||state.user.role!==state.draft.role)return unsavedManagement;
 if(context.ownAccount||context.lastActiveAdministrator||!f.authority)return 'Você não tem autorização para realizar esta ação.';
 if(!available)return 'Esta operação não está disponível neste contexto sintético.';
 if(action==='verify')return !f.qualifiedVerification?'A verificação do envio não está disponível neste momento.':!invitationPending(state.user)||!f.verifyAllowed?'A verificação não está disponível para esta situação.':null;
 if(invitationPending(state.user))return 'O resultado deste envio precisa ser verificado antes de uma nova tentativa.';
 return !['failed','expired'].includes(f.state)||!f.resendAllowed?'O reenvio não está disponível para esta situação.':null;
}
export function validInvitationObservation(before:EditUser,next:EditUser,action:InvitationAction):boolean {
 const a=invitationFacts(before),b=invitationFacts(next);if(!a||!b||before.id!==next.id||before.email!==next.email||before.role!==next.role||before.firstName!==next.firstName||before.lastName!==next.lastName||before.photo!==next.photo||b.version<=a.version)return false;
 if(action==='verify'&&b.attemptId!==a.attemptId)return false;
 if(action==='resend'&&b.attemptId===a.attemptId)return false;
 return action==='verify'||['accepted','failed','partial','uncertain'].includes(b.state);
}
export const invitationLabels={accepted:'Envio aceito',failed:'Falha no envio',expired:'Expirado',uncertain:'Indeterminado',partial:'Efeito parcial conhecido'};
export function invitationDescription(user:EditUser){const s=invitationState(user);return s==='accepted'?'Aguardando a conclusão do cadastro pelo usuário.':s==='failed'?'Não foi possível enviar o convite.':s==='expired'?'O prazo de validade do convite terminou.':s?'O resultado do envio do convite precisa ser verificado.':'Não foi possível confirmar a situação deste usuário. As ações administrativas estão indisponíveis.';}
export function lastAttemptLabel(user:EditUser){const date=invitationFacts(user)?.lastAttemptAt;return date&&Number.isFinite(Date.parse(date))?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(date)):null;}
