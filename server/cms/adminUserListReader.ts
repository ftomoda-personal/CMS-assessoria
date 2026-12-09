import type { HeaderFields } from '../als/bearer.ts';
import type { createCurrentAccountService } from './currentAccount.ts';
import { parseCurrentAccount } from '../../src/features/accounts/currentAccount.ts';
import type { UserFilter, UserListItem, UserListState } from '../../src/features/user-list/list.ts';
import { invitationUuid } from './adminInvitationOrchestration.ts';
export const ADMIN_USER_LIST_SQL='SELECT cms_private.read_admin_user_list($1::uuid,$2::text,$3::text,$4::integer) AS result';
export interface AdminUserListRequest {readonly query:string;readonly filter:UserFilter;readonly page:number}
export interface AdminUserListStatement {readonly text:typeof ADMIN_USER_LIST_SQL;readonly values:readonly [string,string,UserFilter,number]}
export interface AdminUserListRow {
 readonly presentation:UserListItem;
 readonly entity:Readonly<{kind:'intent'|'account';id:string}>;readonly profileId:string;
 readonly roleNature:'intended'|'effective';readonly invitationState:'awaiting'|'processing'|'confirmed'|'failed'|'partial'|'uncertain'|'expired'|'blocked'|'not-applicable';
 readonly namesComplete:boolean;
 readonly photo:Readonly<{state:'not-requested'|'requested'|'associated'|'failed'|'indeterminate'|'reconciliation-required';availability:'not-checked'|'unavailable';storedUnassociated:'possible'|'not-evidenced';fallback:true}>;
}
export interface AdminUserListPage {
 readonly items:readonly AdminUserListRow[];readonly counts:Readonly<{all:number;active:number;disabled:number}>;
 readonly total:number;readonly totalPages:number;readonly currentPage:number;readonly pageSize:10;readonly start:number;readonly end:number;
}
export type AdminUserListRead={readonly kind:'read';readonly value:unknown}|{readonly kind:'failed'|'indeterminate'|'unavailable'};
export interface AdminUserListDependencies {
 readonly currentAccount:Pick<ReturnType<typeof createCurrentAccountService>,'query'>;
 readonly readSnapshot:(statement:AdminUserListStatement,signal:AbortSignal)=>Promise<AdminUserListRead>;
 readonly deadlineMs:number;
}
export type AdminUserListResult={readonly kind:'ready';readonly page:AdminUserListPage}
 |{readonly kind:'invalid-data'|'unauthenticated'|'forbidden'|'inconsistent'|'failed'|'indeterminate'|'unavailable'};
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null;
const keys=(x:Record<string,unknown>,s:string)=>Object.keys(x).sort().join()===s;
const count=(x:unknown):x is number=>Number.isSafeInteger(x)&&(x as number)>=0;
/** Exact mirror of the approved presentation normalization; SQL uses qualified
 * UTF8 NFD + ICU pt-BR, whose equivalence/version must be dynamically qualified.
 * Preserve internal whitespace, dots/aliases; '%'/'_' are literal substrings.
 */
export const normalizeAdminUserListSearch=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
export function adminUserListStatement(actor:string,request:AdminUserListRequest):AdminUserListStatement {
 return Object.freeze({text:ADMIN_USER_LIST_SQL,values:Object.freeze([actor,normalizeAdminUserListSearch(request.query),request.filter,request.page] as const)});
}
export function parseAdminUserListSnapshot(raw:unknown,statement:AdminUserListStatement):{kind:'page';page:AdminUserListPage}|{kind:'denied'|'inconsistent'}|null {
 const r=obj(raw);if(!r)return null;
 if((r.kind==='denied'||r.kind==='inconsistent')&&keys(r,'kind'))return {kind:r.kind};
 const a=obj(r.actor),echo=obj(r.request),p=obj(r.page),c=obj(p?.counts);
 if(r.kind!=='page'||!keys(r,'actor,kind,page,request')||!a||!keys(a,'membership,role,status,userId')||a.userId!==statement.values[0]||a.role!=='administrator'||a.status!=='active'||a.membership!==true
  ||!echo||!keys(echo,'filter,normalizedQuery,requestedPage')||echo.normalizedQuery!==statement.values[1]||echo.filter!==statement.values[2]||echo.requestedPage!==statement.values[3]
  ||!p||!keys(p,'counts,currentPage,end,items,pageSize,start,total,totalPages')||!c||!keys(c,'active,all,disabled')||!count(c.all)||!count(c.active)||!count(c.disabled)||c.all!==c.active+c.disabled
  ||!count(p.total)||p.total!==(statement.values[2]==='all'?c.all:c[statement.values[2]])||!count(p.totalPages)||p.totalPages!==Math.ceil(p.total/10)
  ||p.currentPage!==Math.min(statement.values[3],Math.max(1,p.totalPages))||p.pageSize!==10||!Array.isArray(p.items)
  ||p.start!==(p.total?((p.currentPage as number)-1)*10+1:0)||p.end!==Math.min((p.currentPage as number)*10,p.total)
  ||p.items.length!==(p.total?(p.end as number)-(p.start as number)+1:0))return null;
 const seen=new Set<string>();const items:AdminUserListRow[]=[];
 for(const value of p.items){const row=obj(value),v=obj(row?.presentation),e=obj(row?.entity),photo=obj(row?.photo);
  if(!row||!keys(row,'entity,invitationState,namesComplete,photo,presentation,profileId,roleNature')||!v||!e||!keys(e,'id,kind')||!invitationUuid(e.id)||(e.kind!=='intent'&&e.kind!=='account')
   ||!invitationUuid(row.profileId)||typeof row.namesComplete!=='boolean'||!['intended','effective'].includes(row.roleNature as string)
   ||!['awaiting','processing','confirmed','failed','partial','uncertain','expired','blocked','not-applicable'].includes(row.invitationState as string)
   ||!keys(v,row.namesComplete?'displayName,email,firstName,id,lastName,role,status':'displayName,email,id,role,status')
   ||v.id!==e.kind+':'+e.id||typeof v.displayName!=='string'||!v.displayName.trim()||typeof v.email!=='string'||v.email.length>254||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/).test(v.email)
   ||!['student','administrator'].includes(v.role as string)||!['active','pending_invitation','disabled'].includes(v.status as string)
   ||(row.namesComplete&&(typeof v.firstName!=='string'||!v.firstName.trim()||typeof v.lastName!=='string'||v.displayName!==[v.firstName,v.lastName].filter(Boolean).join(' ')))
   ||row.roleNature!==((e.kind==='intent'||v.status==='pending_invitation')?'intended':'effective')
   ||(e.kind==='intent'&&(v.status!=='pending_invitation'||row.invitationState==='not-applicable'))
   ||!photo||!keys(photo,'availability,fallback,state,storedUnassociated')||!['not-requested','requested','associated','failed','indeterminate','reconciliation-required'].includes(photo.state as string)
   ||photo.availability!==(photo.state==='associated'?'not-checked':'unavailable')||photo.fallback!==true
   ||photo.storedUnassociated!==(photo.state==='indeterminate'?'possible':'not-evidenced')||seen.has(v.id as string))return null;
  if(items.length&&items.at(-1)!.presentation.id>=(v.id as string))return null;seen.add(v.id as string);
  // Explicit allowlist; source extras/Storage keys/attempt IDs never reach clients.
  const presentation:UserListItem=Object.freeze({id:v.id,email:v.email,displayName:v.displayName,role:v.role,status:v.status,
   ...(row.namesComplete?{firstName:v.firstName,lastName:v.lastName}:{})}) as UserListItem;
  items.push(Object.freeze({presentation,entity:Object.freeze({kind:e.kind,id:e.id}),profileId:row.profileId,namesComplete:row.namesComplete,roleNature:row.roleNature,invitationState:row.invitationState,photo:Object.freeze({...photo})}) as AdminUserListRow);
 }
 return {kind:'page',page:Object.freeze({items:Object.freeze(items),counts:Object.freeze({all:c.all,active:c.active,disabled:c.disabled}),total:p.total,totalPages:p.totalPages,currentPage:p.currentPage,pageSize:10,start:p.start,end:p.end}) as AdminUserListPage};
}
export function createAdminUserListReader(deps?:AdminUserListDependencies){
 return Object.freeze({async query(headers:HeaderFields,input:unknown,signal?:AbortSignal):Promise<AdminUserListResult>{
  const q=obj(input);if(!q||!keys(q,'filter,page,query')||typeof q.query!=='string'||q.query.length>512||normalizeAdminUserListSearch(q.query).length>2048
   ||!['all','active','disabled'].includes(q.filter as string)||!Number.isSafeInteger(q.page)||(q.page as number)<1||(q.page as number)>2147483647)return {kind:'invalid-data'};
  if(!deps||signal?.aborted||!Number.isSafeInteger(deps.deadlineMs)||deps.deadlineMs<1||deps.deadlineMs>2147483647)return {kind:'unavailable'};
  const request=Object.freeze({query:q.query,filter:q.filter,page:q.page}) as AdminUserListRequest;
  let fields:readonly (readonly [string,string])[];
  try{fields=Object.freeze([...headers].map(([k,v])=>Object.freeze([k,v] as const)));}catch{return {kind:'unavailable'};}
  const c=new AbortController(),start=performance.now();let timer:ReturnType<typeof setTimeout>|undefined;let dispatched=false;
  const cancel=()=>c.abort(),stopped=():AdminUserListResult=>({kind:dispatched?'indeterminate':'unavailable'});
  const current=()=>{if(c.signal.aborted||performance.now()-start>=deps.deadlineMs)throw Error('Stopped');};
  signal?.addEventListener('abort',cancel,{once:true});
  try{
   const timeout=new Promise<AdminUserListResult>(resolve=>{c.signal.addEventListener('abort',()=>resolve(stopped()),{once:true});timer=setTimeout(cancel,deps.deadlineMs);});
   const work=async():Promise<AdminUserListResult>=>{
    const auth=await deps.currentAccount.query(fields,c.signal);current();
    if(auth.kind!=='current')return {kind:auth.kind==='unauthenticated'?'unauthenticated':auth.kind==='forbidden'?'forbidden':'unavailable'};
    const actor=parseCurrentAccount({account:auth.account},auth.account?.userId);if(!actor)return {kind:'unavailable'};if(actor.role!=='administrator')return {kind:'forbidden'};
    const statement=adminUserListStatement(actor.userId,request);dispatched=true;
    const read=await deps.readSnapshot(statement,c.signal);current();if(read.kind!=='read')return {kind:read.kind};
    const snapshot=parseAdminUserListSnapshot(read.value,statement);if(!snapshot)return {kind:'unavailable'};
    if(snapshot.kind!=='page')return {kind:snapshot.kind==='denied'?'forbidden':'inconsistent'};
    // Fresh bearer + DB eligibility observation before delivery. Still point-in-time,
    // NOT ALS equivalence, linearizable revocation or authority after this return.
    const final=await deps.currentAccount.query(fields,c.signal);current();
    if(final.kind!=='current')return {kind:final.kind==='unauthenticated'?'unauthenticated':final.kind==='forbidden'?'forbidden':'unavailable'};
    const now=parseCurrentAccount({account:final.account},actor.userId);if(!now||now.role!=='administrator')return {kind:'forbidden'};
    return {kind:'ready',page:snapshot.page};
   };return await Promise.race([work(),timeout]);
  }catch{return stopped();}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);c.abort();}
 }});
}
/** No binding or mutator authority. Existing reducer resets page on query/filter.
 * Counts/page metadata remain in the read contract; errors discard old rows. */
export function adminUserListPresentation(r:AdminUserListResult):UserListState {
 return r.kind==='ready'?{kind:'ready',users:r.page.items.map(x=>x.presentation)}:{kind:'error'};
}
