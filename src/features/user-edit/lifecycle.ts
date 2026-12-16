import type { EditUser } from './edit.ts';
export type LifecycleAction = 'disable'|'reactivate'|'delete'|'cancel';
/** Presentation facts supplied by an isolated synthetic driver. Never a capability or RPC DTO. */
export interface LifecycleFacts {
 readonly source:'synthetic-contract'; readonly version:number;
 readonly target:'linked-account'|'unlinked-intent';
 readonly invitation:'pending'|'failed'|'expired'|'uncertain';
 readonly reactivation:'none'|'pending';
 readonly profileEditable:boolean; readonly roleEditable:boolean;
 readonly actions:Readonly<Partial<Record<LifecycleAction, 'allowed'|string>>>;
}
export type LifecycleOutcome='confirmed'|'failed'|'rejected'|'uncertain'|'conflict'|'blocked';
export type LifecycleReply=Exclude<LifecycleOutcome,'confirmed'>|{readonly kind:'confirmed';readonly user:EditUser};
export const unsavedManagement='Salve ou descarte as alterações antes de realizar ações de gerenciamento.';
export function coherentFacts(user:EditUser):LifecycleFacts|null {
 if(!user||typeof user!=='object')return null;
 const f=user.lifecycle;
 if(!f||f.source!=='synthetic-contract'||!Number.isSafeInteger(f.version)||f.version<1||!['linked-account','unlinked-intent'].includes(f.target)
 ||!['pending','failed','expired','uncertain'].includes(f.invitation)||!['none','pending'].includes(f.reactivation)
 ||typeof f.profileEditable!=='boolean'||typeof f.roleEditable!=='boolean'||!f.actions||typeof f.actions!=='object')return null;
 if(!['active','disabled','pending_invitation','deleted','cancelled'].includes(user.status))return null;
 if(f.target==='unlinked-intent'&&user.status!=='pending_invitation'&&user.status!=='cancelled')return null;
 if(f.reactivation==='pending'&&user.status!=='disabled')return null;
 return f;
}
export function statusDescription(user:EditUser):string {
 const f=coherentFacts(user);
 if(!f)return 'Não foi possível confirmar a situação deste usuário. As ações administrativas estão indisponíveis.';
 if(f.reactivation==='pending')return 'Reativação autorizada. Aguardando nova autenticação.';
 if(user.status==='active')return 'O usuário está com o acesso habilitado.';
 if(user.status==='disabled')return 'O acesso foi desativado administrativamente.';
 if(user.status==='pending_invitation')return {pending:'Aguardando a conclusão do cadastro pelo usuário.',failed:'Não foi possível enviar o convite.',expired:'O prazo de validade do convite terminou.',uncertain:'O resultado do envio do convite precisa ser verificado.'}[f.invitation];
 return 'Este cadastro foi encerrado definitivamente.';
}
export function actionApplicable(user:EditUser, action:LifecycleAction):boolean {
 const f=coherentFacts(user);if(!f)return false;
 if(f.reactivation==='pending')return action==='disable'&&Object.hasOwn(f.actions,action);
 return action==='disable'?user.status==='active':action==='cancel'?user.status==='pending_invitation':user.status==='disabled';
}
export function contractBlock(user:EditUser,action:LifecycleAction):string|null {
 const f=coherentFacts(user);if(!f||!actionApplicable(user,action))return 'Ação incompatível ou situação não confirmada.';
 const decision=f.actions[action];return decision==='allowed'?null:typeof decision==='string'&&decision.trim()?decision:'Esta ação está indisponível para este usuário.';
}
/** A confirmation must carry a coherent newer snapshot for the same target; a bare success is insufficient. */
export function confirmedLifecycle(before:EditUser,action:LifecycleAction,next:EditUser):boolean {
 const a=coherentFacts(before),b=coherentFacts(next);
 if(!a||!b||next.id!==before.id||next.email!==before.email||next.role!==before.role||next.firstName!==before.firstName||next.lastName!==before.lastName||next.photo!==before.photo||b.version<=a.version||b.target!==a.target)return false;
 return action==='reactivate'?next.status==='disabled'&&b.reactivation==='pending'
 :action==='disable'?next.status==='disabled'&&b.reactivation==='none'
 :action==='cancel'?next.status==='cancelled':next.status==='deleted';
}
export function managementAction(user:EditUser):'cancel'|'delete'|null {return actionApplicable(user,'cancel')?'cancel':actionApplicable(user,'delete')?'delete':null;}
export function lifecycleDialog(action:LifecycleAction,name:string){
 return action==='cancel'?{title:'Cancelar cadastro?',description:`O cadastro de ${name} será encerrado definitivamente. A ativação não poderá ser concluída por meio deste cadastro.`,complement:'Esta ação não poderá ser desfeita.',label:'Cancelar cadastro'}
 :action==='delete'?{title:'Excluir usuário?',description:`${name} será removido da listagem. Seu histórico será preservado, mas este cadastro não poderá ser reativado.`,complement:'Esta ação não poderá ser desfeita.',label:'Excluir usuário'}
 :action==='reactivate'?{title:'Reativar usuário?',description:`Após a confirmação, ${name} precisará entrar novamente no sistema para recuperar o acesso.`,complement:'A função atual do usuário será mantida.',label:'Reativar'}
 :{title:'Desativar usuário?',description:`O acesso de ${name} será desativado administrativamente.`,complement:'Seu histórico será preservado.',label:'Desativar'};
}
export const lifecycleSuccess={cancel:{title:'Cadastro cancelado.',description:'O cadastro foi encerrado definitivamente.'},delete:{title:'Usuário excluído.',description:'O histórico foi preservado.'},disable:{title:'Acesso desativado.',description:'O acesso foi desativado administrativamente.'},reactivate:{title:'Reativação autorizada.',description:'O usuário precisa entrar novamente para recuperar o acesso.'}};
