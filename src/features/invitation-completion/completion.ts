import {passwordRequirements} from '../auth/passwordRequirements.ts';
export interface InvitationSubject {readonly id:string;readonly cycleId:string;readonly version:number;readonly firstName:string;readonly email:string}
export type Verification={readonly kind:'eligible';readonly source:'synthetic-only';readonly subject:InvitationSubject}|{readonly kind:'expired';readonly safeToDisclose:boolean}|{readonly kind:'unavailable'|'failed'|'uncertain'};
export interface CompletionEvidence {readonly kind:'completed';readonly source:'synthetic-only';readonly activation:{readonly subjectId:string;readonly cycleId:string;readonly version:number};readonly admission:{readonly kind:'qualified';readonly subjectId:string;readonly cycleId:string;readonly activationVersion:number;readonly role:'student'|'administrator'}|{readonly kind:'unproven'}}
export type CompletionReply=CompletionEvidence|{readonly kind:'failed'|'partial'|'uncertain'|'ineligible'};
export interface CompletionDriver {verify():Promise<Verification>;complete(subject:InvitationSubject,password:string):Promise<CompletionReply>}
export type CompletionView='verifying'|'form'|'expired'|'unavailable'|'verification-failed'|'uncertain'|'partial'|'activated'|'destination';
export interface CompletionSnapshot {readonly view:CompletionView;readonly subject:InvitationSubject|null;readonly processing:boolean;readonly error:string|null;readonly dialog:boolean;readonly destination:'student'|'administrator'|null}
function subjectValid(s:InvitationSubject){return !!s&&[s.id,s.cycleId,s.firstName,s.email].every(x=>typeof x==='string'&&!!x.trim())&&Number.isSafeInteger(s.version)&&s.version>0;}
/** Initial invitation presentation, not password recovery. Driver is explicitly synthetic;
 * snapshots never contain passwords, tokens or operational authorization capabilities. */
export function createInvitationCompletion(driver:CompletionDriver){
 let state:CompletionSnapshot={view:'verifying',subject:null,processing:false,error:null,dialog:false,destination:null};let verifying:Promise<void>|undefined;
 const listeners=new Set<()=>void>();const set=(patch:Partial<CompletionSnapshot>)=>{state={...state,...patch};listeners.forEach(f=>f());};
 async function verify(){if(verifying)return verifying;verifying=(async()=>{let r:Verification;try{r=await driver.verify();}catch{r={kind:'failed'};}
 if(r?.kind==='eligible'&&r.source==='synthetic-only'&&subjectValid(r.subject))set({view:'form',subject:Object.freeze({...r.subject})});
 else set({view:r?.kind==='expired'&&r.safeToDisclose?'expired':r?.kind==='failed'?'verification-failed':r?.kind==='uncertain'?'uncertain':'unavailable',subject:null,dialog:r?.kind==='uncertain'});
 })();return verifying;}
 async function submit(password:string,confirmation:string){
 if(state.view!=='form'||state.processing||!state.subject)return;
 if(!passwordRequirements(password).every(c=>c.met)||!confirmation||password!==confirmation){set({error:password!==confirmation?'As senhas não coincidem. Confira a confirmação da senha.':'Revise os requisitos ilustrativos de senha.'});return;}
 const subject=state.subject;set({processing:true,error:null});let r:CompletionReply;
 try{r=await driver.complete(subject,password);}catch{r={kind:'uncertain'};}
 if(r?.kind==='completed'&&r.source==='synthetic-only'&&r.activation?.subjectId===subject.id&&r.activation.cycleId===subject.cycleId&&Number.isSafeInteger(r.activation.version)&&r.activation.version>subject.version){
 const a=r.admission;if(a?.kind==='qualified'&&a.subjectId===subject.id&&a.cycleId===subject.cycleId&&a.activationVersion===r.activation.version&&['student','administrator'].includes(a.role))set({processing:false,view:'destination',destination:a.role});
 else set({processing:false,view:'activated',destination:null});
 }else if(r?.kind==='failed')set({processing:false,error:'Não foi possível concluir esta etapa. Nenhuma alteração foi confirmada.'});
 else if(r?.kind==='ineligible')set({view:'unavailable',subject:null,processing:false});
 else if(r?.kind==='partial')set({view:'partial',processing:false,error:null});
 else set({view:'uncertain',processing:false,dialog:true});
 }
 return {snapshot:()=>state,subscribe(f:()=>void){listeners.add(f);return()=>{listeners.delete(f);};},verify,submit,dismiss(){set({dialog:false});},showResult(){if(state.view==='uncertain')set({dialog:true});}};
}
