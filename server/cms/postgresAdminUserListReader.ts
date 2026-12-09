import type { PostgresConnector,PostgresSession,PostgresResult } from '../als/postgresRevocation.ts';
import { ADMINISTRATIVE_IDENTITY_SQL,isCmsReaderIdentity } from './administrativePgConnector.ts';
import { ADMIN_USER_LIST_SQL,parseAdminUserListSnapshot } from './adminUserListReader.ts';
import type { AdminUserListStatement,AdminUserListRead } from './adminUserListReader.ts';
export const USER_LIST_RUNTIME_ROLE='cms_user_list_runtime'; // proposed, not provisioned
const ack=(r:PostgresResult,cmd:string,state:PostgresResult['transactionStatus'])=>{if(r.command!==cmd||r.transactionStatus!==state)throw Error('Unconfirmed protocol');};
/** Inert private read adapter. No DSN, environment, client, grant, role switch,
 * synthetic fallback or retry. Connector must enforce TLS/identity/deadlines.
 * One STABLE SELECT is the sole business snapshot, not a revocation reservation. */
export function createPostgresAdminUserListReader(deps:{readonly connector:PostgresConnector;readonly statementTimeoutMs:number}){
 return Object.freeze({async readSnapshot(s:AdminUserListStatement,signal:AbortSignal):Promise<AdminUserListRead>{
  let session:PostgresSession|undefined,owned=false,queried=false;const abort=()=>{try{session?.discard();}catch{/* no data logged */}};
  try{
   if(signal.aborted||s.text!==ADMIN_USER_LIST_SQL||!Number.isSafeInteger(deps.statementTimeoutMs)||deps.statementTimeoutMs<1||deps.statementTimeoutMs>2147483647)return {kind:'unavailable'};
   session=await deps.connector.connect(signal);signal.addEventListener('abort',abort,{once:true});if(signal.aborted)throw Error('Aborted');
   if(session.initialTransactionStatus!=='idle')throw Error('Owned idle session required');owned=true;
   ack(await session.query('BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY',[],signal),'BEGIN','transaction');
   ack(await session.query("SELECT pg_catalog.set_config('search_path','pg_catalog',true),pg_catalog.set_config('statement_timeout',$1,true)",[String(deps.statementTimeoutMs)],signal),'SELECT','transaction');
   const identity=await session.query(ADMINISTRATIVE_IDENTITY_SQL,[],signal);ack(identity,'SELECT','transaction');const r=identity.rows[0];
   if(identity.rowCount!==1||identity.rows.length!==1||!isCmsReaderIdentity(r,USER_LIST_RUNTIME_ROLE)||r.read_only!==true||r.isolation!=='read committed'||r.search_path!=='pg_catalog'||r.statement_timeout_ms!==deps.statementTimeoutMs)throw Error('Unqualified read identity');
   queried=true;const result=await session.query(s.text,s.values,signal);ack(result,'SELECT','transaction');
   if(result.rowCount!==1||result.rows.length!==1||Object.keys(result.rows[0]).join()!=='result'||!parseAdminUserListSnapshot(result.rows[0].result,s))throw Error('Invalid complete snapshot');
   ack(await session.query('COMMIT',[],signal),'COMMIT','idle');if(signal.aborted)return {kind:'indeterminate'};
   return {kind:'read',value:result.rows[0].result};
  }catch(error){
   const code=error&&typeof error==='object'&&'code'in error?String(error.code):null;
   if(session&&owned&&!signal.aborted&&(!queried||code&&/^[0-9A-Z]{5}$/.test(code)&&!code.startsWith('08'))){
    try{ack(await session.query('ROLLBACK',[],signal),'ROLLBACK','idle');return {kind:queried?'failed':'unavailable'};}catch{/* no implicit rollback/empty page */}
   }
   return {kind:queried?'indeterminate':'unavailable'};
  }finally{signal.removeEventListener('abort',abort);try{session?.discard();}catch{/* disposal not evidence */}}
 }});
}
