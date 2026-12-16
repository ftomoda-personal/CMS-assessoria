import { adaptUserRegistration } from '../student-registration/form.ts';
import { canReturn, needsDialog, requiresReconciliation, runForm, simpleSuccess } from './operations.ts';
import type { FormResult, RegistrationRequest, SyntheticGateway } from './operations.ts';
export function createFormRegistration(gateway:SyntheticGateway,onComplete:(result:FormResult,request:RegistrationRequest)=>void){
 let state:{pending:boolean;result:FormResult|null;dialog:boolean;locked:boolean}={pending:false,result:null,dialog:false,locked:false};
 let submitted:RegistrationRequest|null=null;const listeners=new Set<()=>void>();
 const set=(patch:Partial<typeof state>)=>{state={...state,...patch};listeners.forEach(f=>f());};
 return {getSnapshot:()=>state,subscribe(f:()=>void){listeners.add(f);return ()=>{listeners.delete(f);};},
 async run(request:RegistrationRequest){
  if(state.pending||state.locked||state.dialog)return;
  if(Object.keys(adaptUserRegistration(request).errors).length)return;
  submitted=Object.freeze({...request,firstName:request.firstName.trim(),lastName:request.lastName.trim(),email:request.email.trim(),photo:Object.freeze({...request.photo})});
  set({pending:true,result:null});const result=await runForm('registration',submitted,gateway);
  set({pending:false,result,dialog:needsDialog(result),locked:canReturn(result)||requiresReconciliation(result)});
  if(simpleSuccess(result))onComplete(result,submitted);
 },acknowledge(){if(!state.dialog||!state.result)return;const result=state.result;set({dialog:false});if(canReturn(result)&&submitted)onComplete(result,submitted);},
 };
}
