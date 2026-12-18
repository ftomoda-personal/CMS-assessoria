import {invitationBlock,invitationPending,validInvitationObservation} from './invitation.ts';
import type {InvitationAction,InvitationFacts,InvitationReply,InvitationFeedback} from './invitation.ts';
import { coherentFacts, contractBlock, confirmedLifecycle, unsavedManagement } from './lifecycle.ts';
import type { LifecycleFacts, LifecycleAction, LifecycleOutcome, LifecycleReply } from './lifecycle.ts';
import { canReturn, needsDialog, requiresReconciliation, simpleSuccess, untouchedPhoto } from '../user-feedback/operations.ts';
import type { EditRequest, FormResult } from '../user-feedback/operations.ts';
import type { AccountRole } from "../accounts/domain.ts";
import { adaptUserRegistration } from "../student-registration/form.ts";

/** Synthetic presentation context only; never an authorization capability. */
export interface EditContext { readonly ownAccount: boolean; readonly lastActiveAdministrator: boolean }
export type LocalPhoto = File | string | null;
export interface EditUser {
  readonly id: string; readonly firstName: string; readonly lastName: string;
  readonly email: string; readonly role: AccountRole; readonly status: string; readonly photo: LocalPhoto;
  readonly invitation?:InvitationFacts; readonly pendingInvitation?:boolean; readonly lifecycle?: LifecycleFacts; readonly pendingLifecycle?: {readonly operation:LifecycleAction;readonly outcome:'uncertain'}; readonly pendingResult?: FormResult; readonly photoKnowledge?: "unknown";
}
export interface EditDraft { readonly firstName: string; readonly lastName: string; readonly role: AccountRole; readonly photo: LocalPhoto }
export type EditOperation = "save" | "disable" | "reactivate" | "delete" | "cancel";
export type EditOutcome = LifecycleOutcome;
export type EditDialog = EditOperation | "discard" | null;
/** Not an RPC contract. Photo stays local and email is deliberately absent. */
export interface SyntheticEditCallbacks {
  invitation?:Readonly<Record<InvitationAction,()=>Promise<InvitationReply>>>;
  save: (changes: EditRequest) => Promise<FormResult>;
  disable: () => Promise<LifecycleReply | "confirmed">;
  reactivate: () => Promise<LifecycleReply | "confirmed">;
  delete: () => Promise<LifecycleReply | "confirmed">;
  cancel?: () => Promise<LifecycleReply>;
  rememberUser?: (user:EditUser) => void;
  onReturn: () => void;
  onConfirmed: (operation: EditOperation, user: EditUser) => void;
}
export interface EditSnapshot {
  readonly invitationProcessing:InvitationAction|null;readonly invitationConfirm:boolean;readonly invitationDialog:'recurring'|'uncertain'|null;readonly invitationFeedback:InvitationFeedback|null;readonly invitationSerial:number;
  readonly user: EditUser; readonly draft: EditDraft; readonly dialog: EditDialog;
  readonly lifecycleResultOpen:boolean; readonly result:FormResult|null; readonly resultOpen:boolean;
  readonly processing: EditOperation | null; readonly outcome: EditOutcome | null; readonly operation: EditOperation | null;
}
const toDraft = (user: EditUser): EditDraft => ({ firstName: user.firstName, lastName: user.lastName, role: user.role, photo: user.photo });
export function validateEdit(user: EditUser, draft: EditDraft) {
  return adaptUserRegistration({ ...draft, email: user.email });
}
export function editDirty(user: EditUser, draft: EditDraft): boolean {
  return user.firstName !== draft.firstName || user.lastName !== draft.lastName || user.role !== draft.role || user.photo !== draft.photo;
}
export function editBlocked(state: EditSnapshot): boolean { return !!state.invitationProcessing || state.invitationConfirm || !!state.invitationDialog || invitationPending(state.user) || !!state.processing || state.resultOpen || state.operation === "save" && state.outcome === "confirmed" || state.outcome === "uncertain" || !!state.result && requiresReconciliation(state.result); }
export function roleBlock(user: EditUser, context: EditContext): string | null {
  if(user.status!=="active"||coherentFacts(user)?.roleEditable!==true)return "A função não pode ser alterada nesta situação.";
  return context.ownAccount ? "Você não pode alterar a própria função."
    : context.lastActiveAdministrator && user.role === "administrator" && user.status === "active" ? "A função do último administrador ativo deve ser preservada." : null;
}
export function lifecycleBlock(state: EditSnapshot, context: EditContext, operation: Exclude<EditOperation, "save">): string | null {
  if (editBlocked(state)) return "Há uma operação em processamento ou com resultado incerto. Aguarde reconciliação.";
  if (editDirty(state.user, state.draft)) return unsavedManagement;
  if (context.ownAccount) return "Você não pode gerenciar o acesso ou encerrar a própria conta.";
  if (context.lastActiveAdministrator && state.user.role === "administrator" && state.user.status === "active") return "O último administrador ativo deve ser preservado.";
  return contractBlock(state.user,operation);
}
export function createEditController(initial: EditUser, context: EditContext, callbacks: SyntheticEditCallbacks) {
  let state: EditSnapshot = { invitationProcessing:null,invitationConfirm:false,invitationDialog:null,invitationFeedback:null,invitationSerial:0,user: { ...initial }, draft: toDraft(initial), dialog: null, processing: null, outcome: initial.pendingLifecycle?"uncertain":null, operation:initial.pendingLifecycle?.operation??null, lifecycleResultOpen:false, result:initial.pendingResult??null, resultOpen:false };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<EditSnapshot>) => { state = { ...state, ...patch }; listeners.forEach(notify => notify()); };
  function saveEligible() {
    return profileEditable(state.user) && !editBlocked(state) && editDirty(state.user, state.draft) && !Object.keys(validateEdit(state.user, state.draft).errors).length
      && !(state.draft.role !== state.user.role && roleBlock(state.user, context));
  }
  async function execute(operation: EditOperation) {
    if (operation === "save" ? !saveEligible() : lifecycleBlock(state, context, operation)) return;
    const draft = state.draft;
    set({ dialog: null, processing: operation, outcome: null, operation, result:operation==='save'?null:state.result, lifecycleResultOpen:false });
    if(operation==='save'){
      const dataChanged=state.user.firstName.trim()!==draft.firstName.trim()||state.user.lastName.trim()!==draft.lastName.trim()||state.user.role!==draft.role;
      const photo=draft.photo===state.user.photo?{kind:'keep' as const}:draft.photo===null?{kind:'remove' as const}:draft.photo instanceof File?{kind:'replace' as const,file:draft.photo}:null;
      if(!photo){set({processing:null,outcome:'rejected'});return;}
      let result:FormResult;
      try{result=await callbacks.save(Object.freeze({firstName:draft.firstName.trim(),lastName:draft.lastName.trim(),role:draft.role,photo:Object.freeze(photo),dataChanged}));}
      catch{result={kind:'edit',data:dataChanged?'uncertain':'unchanged',photo:dataChanged?untouchedPhoto():{...untouchedPhoto(),state:'uncertain'},invitation:'not-started',photoRequested:photo.kind!=='keep'};}
      if(!result||result.kind!=='edit'||!result.photo||typeof result.data!=='string')result={kind:'edit',data:'uncertain',photo:untouchedPhoto(),invitation:'not-started',photoRequested:photo.kind!=='keep'};
      const nextUser:EditUser={...state.user,...(result.data==='confirmed'?{firstName:draft.firstName.trim(),lastName:draft.lastName.trim(),role:draft.role}:{}),
        ...(result.photo.association==='confirmed'?{photo:draft.photo,photoKnowledge:result.photo.availability==='available'||photo.kind==='remove'?undefined:'unknown' as const}:result.photoRequested&&result.photo.previous!=='preserved'&&result.photo.state!=='not-started'?{photoKnowledge:'unknown' as const}:{}),pendingResult:result};
      set({user:nextUser,processing:null,outcome:canReturn(result)?'confirmed':requiresReconciliation(result)?'uncertain':'failed',result,resultOpen:needsDialog(result)});
      if(simpleSuccess(result)){set({draft:toDraft(nextUser)});callbacks.onConfirmed(operation,nextUser);}
      return;
    }
    let reply:LifecycleReply|"confirmed";
    try {const call=callbacks[operation];reply=call?await call():"blocked";}catch {reply="uncertain";}
    const confirmed=typeof reply==='object'&&reply!==null&&reply.kind==='confirmed'&&confirmedLifecycle(state.user,operation,reply.user);
    const outcome:EditOutcome=confirmed?'confirmed':typeof reply==='string'&&['failed','rejected','conflict','blocked'].includes(reply)?reply as EditOutcome:'uncertain';
    const user:EditUser=confirmed&&typeof reply==='object'?{...reply.user,pendingLifecycle:undefined}:outcome==='uncertain'?{...state.user,pendingLifecycle:{operation,outcome:'uncertain'}}:state.user;
    // Parent-owned memory survives editor unmounts. No storage or operational evidence is manufactured.
    callbacks.rememberUser?.(user);
    set({user,draft:toDraft(user),processing:null,outcome,lifecycleResultOpen:outcome==='uncertain'});
    if(confirmed)callbacks.onConfirmed(operation,user);
  }
  async function executeInvitation(action:InvitationAction){
    if(invitationBlock(state,context,action,!!callbacks.invitation)||state.invitationConfirm)return;
    const before=state.user;set({invitationProcessing:action,invitationFeedback:null});
    let reply:InvitationReply;try{reply=await callbacks.invitation![action]();}catch{reply={kind:action==='verify'?'query-failed':'uncertain'};}
    let user=before,feedback:InvitationFeedback='uncertain';
    if(reply?.kind==='observed'&&validInvitationObservation(before,reply.user,action)){
      user={...reply.user,pendingInvitation:undefined};const f=user.invitation!;
      feedback=f.state==='accepted'?'accepted':f.state==='failed'?(f.confirmedFailures>=2&&action==='resend'?'recurring':'failed'):f.state==='partial'?'partial':'uncertain';
    }else if(reply&&['blocked','conflict','query-failed','inconclusive'].includes(reply.kind)){feedback=reply.kind as InvitationFeedback;}
    if(action==='resend'&&['query-failed','inconclusive'].includes(feedback))feedback='uncertain';
    if(['uncertain','partial'].includes(feedback))user={...user,pendingInvitation:true};
    callbacks.rememberUser?.(user);
    set({user,invitationProcessing:null,invitationFeedback:feedback,invitationSerial:state.invitationSerial+1,invitationDialog:feedback==='recurring'?'recurring':feedback==='uncertain'?'uncertain':null});
  }
  return {
    invitationReason(action:InvitationAction){return invitationBlock(state,context,action,!!callbacks.invitation);},
    async requestInvitation(action:InvitationAction){if(state.invitationConfirm||invitationBlock(state,context,action,!!callbacks.invitation))return;if(action==='resend')set({invitationConfirm:true});else await executeInvitation(action);},
    closeInvitation(){if(!state.invitationProcessing)set({invitationConfirm:false,invitationDialog:null});},
    async confirmInvitation(){if(!state.invitationConfirm||state.invitationProcessing)return;set({invitationConfirm:false});await executeInvitation('resend');},
    showInvitationResult(){if(invitationPending(state.user)&&!state.invitationProcessing)set({invitationDialog:'uncertain'});},
    closeLifecycleResult(){if(!state.processing)set({lifecycleResultOpen:false});},
    showLifecycleResult(){if(state.user.pendingLifecycle)set({lifecycleResultOpen:true});},
    showResult(){if(state.result&&!state.processing)set({resultOpen:true});},
    acknowledgeResult(){if(!state.resultOpen||!state.result)return;const result=state.result;set({resultOpen:false});if(canReturn(result))callbacks.onConfirmed('save',state.user);},
    getSnapshot: () => state,
    subscribe(notify: () => void) { listeners.add(notify); return () => { listeners.delete(notify); }; },
    change(patch: Partial<EditDraft>) {
      if (editBlocked(state) || state.dialog || !profileEditable(state.user)) return;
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
      if (state.processing || state.dialog || state.invitationProcessing || state.invitationConfirm || state.invitationDialog) return;
      if(state.user.pendingLifecycle||invitationPending(state.user)){callbacks.onReturn();return;}
      if(editBlocked(state))return;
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

export function profileEditable(user:EditUser):boolean {return ["active","disabled","pending_invitation"].includes(user.status)&&(!user.lifecycle||coherentFacts(user)?.profileEditable===true);}
