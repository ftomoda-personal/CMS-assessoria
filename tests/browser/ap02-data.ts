import type { EditUser } from '../../src/features/user-edit/edit.ts';
import type { LifecycleAction, LifecycleFacts, LifecycleReply } from '../../src/features/user-edit/lifecycle.ts';
/** Fictional, explicit contract observations. This is not an operational adapter. */
export function syntheticUser(status='active',patch:Partial<LifecycleFacts>={}):EditUser {
 const facts:LifecycleFacts={source:'synthetic-contract',version:1,target:'linked-account',invitation:'pending',reactivation:'none',profileEditable:true,roleEditable:status==='active',actions:status==='active'?{disable:'allowed'}:status==='disabled'?{reactivate:'allowed',delete:'allowed'}:status==='pending_invitation'?{cancel:'allowed'}:{},...patch};
 return {id:'ap02-synthetic-user',firstName:'Mariana',lastName:'Oliveira',email:'mariana@example.invalid',role:'student',status,photo:null,lifecycle:facts};
}
export function syntheticTransition(user:EditUser,operation:LifecycleAction):LifecycleReply {
 if(!user.lifecycle)return 'blocked';
 const status=operation==='reactivate'||operation==='disable'?'disabled':operation==='delete'?'deleted':'cancelled';
 return {kind:'confirmed',user:{...user,status,lifecycle:{...user.lifecycle,version:user.lifecycle.version+1,reactivation:operation==='reactivate'?'pending':'none',roleEditable:false,profileEditable:operation==='reactivate'||operation==='disable',actions:operation==='disable'?{reactivate:'allowed',delete:'allowed'}:{}}}};
}
export const ap02Scenarios=[
 {id:'active',label:'Ativo',user:syntheticUser()},
 {id:'pending',label:'Cadastro pendente vinculado',user:syntheticUser('pending_invitation')},
 {id:'unlinked',label:'Cadastro pendente sem conta vinculada',user:syntheticUser('pending_invitation',{target:'unlinked-intent'})},
 {id:'failed-invite',label:'Falha confirmada no convite',user:syntheticUser('pending_invitation',{invitation:'failed'})},
 {id:'expired',label:'Convite expirado',user:syntheticUser('pending_invitation',{invitation:'expired'})},
 {id:'uncertain-invite',label:'Convite indeterminado',user:syntheticUser('pending_invitation',{invitation:'uncertain',actions:{cancel:'Há uma tentativa de convite que precisa ser verificada.'}})},
 {id:'disabled',label:'Conta desativada',user:syntheticUser('disabled')},
 {id:'reactivation-pending',label:'Reativação pendente',user:syntheticUser('disabled',{reactivation:'pending',actions:{}})},
 {id:'unknown',label:'Estado desconhecido ou inconsistente',user:{...syntheticUser(),status:'future-state'}},
 {id:'own',label:'Própria conta',user:{...syntheticUser(),role:'administrator' as const}},
 {id:'last-admin',label:'Último administrador ativo',user:{...syntheticUser(),role:'administrator' as const}},
 {id:'contract-blocked',label:'Bloqueio contratual',user:syntheticUser('disabled',{actions:{reactivate:'Esta ação está indisponível para este usuário.',delete:'Esta ação está indisponível para este usuário.'}})},
 {id:'unsaved',label:'Alterações não salvas',user:syntheticUser('disabled')},
] as const;
/** Memory-only fixture retention, not reconciliation. Resetting an independent fixture is separate. */
export function retainSyntheticUser(current:EditUser,next:EditUser):EditUser {
 if(current.id!==next.id||current.email!==next.email)return current;
 if(['deleted','cancelled'].includes(current.status))return current;
 if(current.pendingLifecycle&&!next.pendingLifecycle)return current;
 if(current.lifecycle&&next.lifecycle&&next.lifecycle.version<current.lifecycle.version)return current;
 return next;
}
