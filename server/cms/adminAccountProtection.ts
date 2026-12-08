import type { HeaderFields } from '../als/bearer.ts';
import type { createCurrentAccountService } from './currentAccount.ts';
import { parseCurrentAccount } from '../../src/features/accounts/currentAccount.ts';
import type { AccountRole } from '../../src/features/accounts/domain.ts';
import type { EditOutcome } from '../../src/features/user-edit/edit.ts';
export type ManagementIntent =
 | {readonly command:'change-role';readonly targetUserId:string;readonly role:AccountRole}
 | {readonly command:'disable';readonly targetUserId:string};
export interface ManagementWrite {
 readonly operationId:string;readonly actorUserId:string;readonly targetUserId:string;
 readonly command:'change-role'|'disable';readonly role:AccountRole|null;
}
export type ManagementPersistenceResult =
 | {readonly kind:'committed';readonly receipt:unknown}
 | {readonly kind:'rejected';readonly rollback:'confirmed'}
 | {readonly kind:'uncertain'};
export interface ManagementDependencies {
 readonly currentAccount:Pick<ReturnType<typeof createCurrentAccountService>,'query'>;
 readonly newOperationId:()=>string;
 readonly execute:(write:Readonly<ManagementWrite>,signal:AbortSignal)=>Promise<ManagementPersistenceResult>;
 readonly deadlineMs:number;
}
export type ManagementResult =
 | {readonly kind:'confirmed';readonly operationId:string;readonly changed:boolean;
    readonly target:{readonly userId:string;readonly role:AccountRole;readonly status:'active'|'disabled'}}
 | {readonly kind:'rejected'|'unavailable'}
 | {readonly kind:'uncertain';readonly operationId:string};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const record=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
function intent(v:unknown):ManagementIntent|null {
 const r=record(v);if(!r||!uuid(r.targetUserId))return null;
 if(r.command==='disable'&&Object.keys(r).sort().join()==='command,targetUserId')return Object.freeze({command:'disable',targetUserId:r.targetUserId});
 if(r.command==='change-role'&&Object.keys(r).sort().join()==='command,role,targetUserId'&&(r.role==='student'||r.role==='administrator'))return Object.freeze({command:'change-role',targetUserId:r.targetUserId,role:r.role});
 return null;
}
export function parseManagementReceipt(value:unknown,write:ManagementWrite) {
 const r=record(value);
 if(!r||Object.keys(r).sort().join()!=='actor_user_id,changed,command,operation_id,requested_role,role,status,target_user_id'
  ||r.operation_id!==write.operationId||r.actor_user_id!==write.actorUserId||r.target_user_id!==write.targetUserId
  ||r.command!==write.command||r.requested_role!==write.role||typeof r.changed!=='boolean'
  ||(r.role!=='student'&&r.role!=='administrator')||(r.status!=='active'&&r.status!=='disabled')
  ||(write.command==='change-role'&&(r.role!==write.role||r.status!=='active'))
  ||(write.command==='disable'&&(r.status!=='disabled'||r.changed!==true)))return null;
 return Object.freeze({userId:write.targetUserId,role:r.role,status:r.status,changed:r.changed});
}
/** Disabled server-side command boundary. No actor input, HTTP, grants, Auth
 * mutation or default connector. Auth is point-in-time; persistence must recheck
 * actor/target eligibility under the SQL coordination locks. No ALS equivalence.
 */
export function createAdminAccountProtection(deps?:ManagementDependencies) {
 return Object.freeze({async execute(headers:HeaderFields,value:unknown,signal?:AbortSignal):Promise<ManagementResult>{
  const input=intent(value);if(!input)return {kind:'rejected'};
  if(!deps||!Number.isSafeInteger(deps.deadlineMs)||deps.deadlineMs<1||deps.deadlineMs>2_147_483_647||signal?.aborted)return {kind:'unavailable'};
  const controller=new AbortController();const started=performance.now();
  let dispatched=false;let operationId='';let timer:ReturnType<typeof setTimeout>|undefined;
  const uncertain=():ManagementResult=>dispatched?{kind:'uncertain',operationId}:{kind:'unavailable'};
  const cancel=()=>controller.abort();
  signal?.addEventListener('abort',cancel,{once:true});
  const current=()=>{if(controller.signal.aborted||performance.now()-started>=deps.deadlineMs)throw Error('Unavailable');};
  try {
   const stop=new Promise<ManagementResult>(resolve=>{
    controller.signal.addEventListener('abort',()=>resolve(uncertain()),{once:true});timer=setTimeout(cancel,deps.deadlineMs);
   });
   const work=async():Promise<ManagementResult>=>{
    current();const auth=await deps.currentAccount.query(headers,controller.signal);current();
    if(auth.kind!=='current')return {kind:auth.kind==='unavailable'?'unavailable':'rejected'};
    const actor=parseCurrentAccount({account:auth.account},auth.account?.userId);
    if(!actor)return {kind:'unavailable'};
    if(actor.role!=='administrator'||actor.userId===input.targetUserId)return {kind:'rejected'};
    operationId=deps.newOperationId();if(!uuid(operationId))return {kind:'unavailable'};
    const write=Object.freeze({operationId,actorUserId:actor.userId,targetUserId:input.targetUserId,command:input.command,role:input.command==='change-role'?input.role:null});
    current();dispatched=true;const result=await deps.execute(write,controller.signal);
    // A confirmed COMMIT is an observed effect, not fresh authorization. Never
    // perform external actions or convert an unconfirmed result into success.
    current();
    if(result.kind==='rejected'&&result.rollback==='confirmed')return {kind:'rejected'};
    if(result.kind!=='committed')return uncertain();
    const receipt=parseManagementReceipt(result.receipt,write);
    if(!receipt)return uncertain();
    return Object.freeze({kind:'confirmed',operationId,changed:receipt.changed,
     target:Object.freeze({userId:receipt.userId,role:receipt.role,status:receipt.status})});
   };
   return await Promise.race([work(),stop]);
  } catch {return uncertain();}
  finally {clearTimeout(timer);signal?.removeEventListener('abort',cancel);controller.abort();}
 }});
}
/** Future editor adaptation only; no callback binding or layout change. */
export function managementEditOutcome(result:ManagementResult):EditOutcome {
 return result.kind==='confirmed'?'confirmed':result.kind==='rejected'?'rejected':result.kind==='uncertain'?'uncertain':'failed';
}
