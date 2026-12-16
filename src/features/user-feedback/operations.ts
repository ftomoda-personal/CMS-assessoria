import type { AccountRole } from '../accounts/domain.ts';
/** Synthetic presentation only. Never imported by operational routes. */
export type Step = 'confirmed'|'failed'|'uncertain'|'blocked'|'conflict'|'not-started'|'unchanged';
export type PhotoIntent = {kind:'keep'}|{kind:'remove'}|{kind:'replace';file:File};
export interface FormRequest { firstName:string;lastName:string;role:AccountRole;photo:PhotoIntent }
export interface RegistrationRequest extends FormRequest { email:string }
export interface EditRequest extends FormRequest { dataChanged:boolean }
export interface PhotoResult { state:Step;storage:Step;association:Step;availability:'available'|'unavailable'|'unknown';previous:'preserved'|'unknown' }
export interface FormResult { kind:'registration'|'edit';data:Step;photo:PhotoResult;invitation:Step;photoRequested:boolean;photoRemoved?:boolean }
export interface SyntheticGateway {
 data:(request:RegistrationRequest|EditRequest)=>Promise<Step>;
 photo:(intent:Exclude<PhotoIntent,{kind:'keep'}>)=>Promise<PhotoResult>;
 invitation:()=>Promise<Step>;
 canInvite:()=>boolean;
}
export const untouchedPhoto=():PhotoResult=>({state:'not-started',storage:'not-started',association:'not-started',availability:'unknown',previous:'unknown'});
export const uncertainPhoto=():PhotoResult=>({state:'uncertain',storage:'uncertain',association:'uncertain',availability:'unknown',previous:'unknown'});
const steps:readonly string[]=['confirmed','failed','uncertain','blocked','conflict','not-started','unchanged'];
async function observe(action:()=>Promise<Step>):Promise<Step>{try{const result=await action();return steps.includes(result)?result:'uncertain';}catch{return 'uncertain';}}
export function normalizePhoto(value:PhotoResult):PhotoResult {
 if(!value||!steps.includes(value.state)||!steps.includes(value.storage)||!steps.includes(value.association)||!['available','unavailable','unknown'].includes(value.availability)||!['preserved','unknown'].includes(value.previous))return uncertainPhoto();
 // A confirmed association is distinct from delivery, but cannot be a failed/unknown photo mutation.
 if(value.state==='confirmed'&&value.association!=='confirmed')return {...value,state:'uncertain'};
 if(value.association==='confirmed'&&value.state!=='confirmed')return {...value,state:'uncertain',association:'uncertain'};
 return {...value};
}
export async function runForm(kind:FormResult['kind'],request:RegistrationRequest|EditRequest,gateway:SyntheticGateway):Promise<FormResult>{
 const data=kind==='edit'&&'dataChanged' in request&&!request.dataChanged?'unchanged':await observe(()=>gateway.data(request));
 let photo=untouchedPhoto(),invitation:Step='not-started';
 if(data==='confirmed'||data==='unchanged'){
  if(request.photo.kind!=='keep'){try{photo=normalizePhoto(await gateway.photo(request.photo));}catch{photo=uncertainPhoto();}}
  if(kind==='registration'){
   // RN-09: photo failure/uncertainty does not cancel an otherwise eligible invitation.
   try{invitation=gateway.canInvite()?await observe(()=>gateway.invitation()):'blocked';}catch{invitation='blocked';}
  }
 }
 return {kind,data,photo,invitation,photoRequested:request.photo.kind!=='keep',photoRemoved:request.photo.kind==='remove'};
}
export function hasUncertainty(r:FormResult){return r.data==='uncertain'||r.photo.state==='uncertain'||r.photo.storage==='uncertain'||r.photo.association==='uncertain'||r.invitation==='uncertain';}
export function canReturn(r:FormResult){return r.data==='confirmed'||r.kind==='edit'&&r.photo.association==='confirmed';}
export function requiresReconciliation(r:FormResult){return hasUncertainty(r)||r.photo.storage==='confirmed'&&r.photo.association!=='confirmed';}
export function simpleSuccess(r:FormResult){return canReturn(r)&&!requiresReconciliation(r)&&(!r.photoRequested||r.photo.state==='confirmed'&&r.photo.availability==='available'||r.photoRemoved&&r.photo.state==='confirmed'&&r.photo.association==='confirmed'&&r.photo.availability==='unavailable')&&(r.kind==='edit'||r.invitation==='confirmed');}
export function needsDialog(r:FormResult){return hasUncertainty(r)||canReturn(r)&&!simpleSuccess(r)||r.photo.storage==='confirmed'&&r.photo.association!=='confirmed';}
export function resultTitle(r:FormResult){return canReturn(r)?r.kind==='registration'?'Usuário cadastrado com ressalvas':'Alterações salvas com ressalvas':r.kind==='registration'?'Não foi possível confirmar o cadastro':'Não foi possível confirmar as alterações';}
const labels:Record<Step,string>={confirmed:'Concluído',failed:'Falha confirmada',uncertain:'Resultado não confirmado',blocked:'Bloqueado',conflict:'Conflito — alterações não aplicadas', 'not-started':'Não iniciado',unchanged:'Sem alteração — nenhuma escrita cadastral'};
export function resultLines(r:FormResult):{label:string;text:string}[]{
 const lines=[{label:r.kind==='registration'?'Cadastro':'Dados cadastrais',text:labels[r.data]}];
 lines.push({label:'Fotografia',text:!r.photoRequested?r.kind==='registration'?'Fotografia não informada':'Sem alteração solicitada':r.photo.state==='confirmed'?r.photo.association==='confirmed'?'Associação confirmada':labels[r.photo.state]:labels[r.photo.state]});
 if(r.photoRequested){lines.push({label:'Armazenamento',text:labels[r.photo.storage]},{label:'Associação',text:labels[r.photo.association]},{label:'Disponibilidade',text:r.photo.availability==='available'?'Disponível':r.photo.availability==='unavailable'?'Não disponível':'Não confirmada'});if(r.photo.previous==='preserved')lines.push({label:'Fotografia anterior',text:'Preservação confirmada'});}
 if(r.kind==='registration')lines.push({label:'Convite',text:r.invitation==='confirmed'?'Envio aceito — entrega não comprovada':r.invitation==='failed'?'Falha no envio':labels[r.invitation]});
 return lines;
}
export function simpleMessage(r:FormResult){return r.kind==='registration'?'O cadastro foi concluído e o envio do convite foi aceito. Isso não confirma entrega, ativação ou acesso.':r.data==='unchanged'?'Alteração fotográfica confirmada.':'Alterações salvas com sucesso.';}
