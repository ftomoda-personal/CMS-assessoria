import type { PostgresConnector,PostgresSession,PostgresResult } from '../als/postgresRevocation.ts';
import { ADMINISTRATIVE_IDENTITY_SQL,isCmsReaderIdentity } from './administrativePgConnector.ts';
import { ADMIN_USER_EDIT_SQL,parseAdminUserEditProof,validEditWriteContext } from './adminUserEdit.ts';
import type { EditWrite,EditPersistence,EditFailure } from './adminUserEdit.ts';
export const USER_EDIT_RUNTIME_ROLE='cms_user_edit_runtime'; // proposed only
const ack=(r:PostgresResult,cmd:string,state:PostgresResult['transactionStatus'])=>{if(r.command!==cmd||r.transactionStatus!==state)throw Error('Unconfirmed protocol');};
/** Fresh owned transaction only; no DSN, role switch, implicit retry or binding. */
export function createPostgresAdminUserEdit(deps:{readonly connector:PostgresConnector;readonly statementTimeoutMs:number}){return Object.freeze({async persist(w:EditWrite,signal:AbortSignal):Promise<EditPersistence>{
 let session:PostgresSession|undefined,owned=false,dispatched=false;const abort=()=>{try{session?.discard();}catch{/* no payload logging */}};
 try{
  if(signal.aborted||!validEditWriteContext(w)||!Number.isSafeInteger(deps.statementTimeoutMs)||deps.statementTimeoutMs<1||deps.statementTimeoutMs>2147483647)return {kind:'unavailable'};
  session=await deps.connector.connect(signal);signal.addEventListener('abort',abort,{once:true});if(signal.aborted||session.initialTransactionStatus!=='idle')throw Error('Fresh session required');owned=true;
  const ro=w.action==='read';ack(await session.query(`BEGIN ISOLATION LEVEL READ COMMITTED READ ${ro?'ONLY':'WRITE'}`,[],signal),'BEGIN','transaction');
  ack(await session.query("SELECT pg_catalog.set_config('search_path','pg_catalog',true),pg_catalog.set_config('statement_timeout',$1,true)",[String(deps.statementTimeoutMs)],signal),'SELECT','transaction');
  const identity=await session.query(ADMINISTRATIVE_IDENTITY_SQL,[],signal);ack(identity,'SELECT','transaction');const r=identity.rows[0];
  if(identity.rowCount!==1||identity.rows.length!==1||!isCmsReaderIdentity(r,USER_EDIT_RUNTIME_ROLE)||r.read_only!==ro||r.isolation!=='read committed'||r.search_path!=='pg_catalog'||r.statement_timeout_ms!==deps.statementTimeoutMs)throw Error('Unqualified identity');
  dispatched=true;const result=await session.query(ADMIN_USER_EDIT_SQL,[JSON.stringify(w)],signal);ack(result,'SELECT','transaction');
  if(result.rowCount!==1||result.rows.length!==1||Object.keys(result.rows[0]).join()!=='result'||!parseAdminUserEditProof(result.rows[0].result,w))throw Error('Invalid proof');
  ack(await session.query('COMMIT',[],signal),'COMMIT','idle');if(signal.aborted)return {kind:'indeterminate'};
  return {kind:'committed',value:result.rows[0].result};
 }catch(error){const code=error&&typeof error==='object'&&'code'in error?String(error.code):'';
  const reasons:Record<string,EditFailure>={'42501':'unauthorized','P0002':'not-found','22023':'invalid-data','22P02':'invalid-data','22003':'invalid-data','22024':'not-eligible','23514':'inconsistent','40001':'conflict','55P03':'conflict','40P01':'conflict','55000':'unavailable','57014':'failed'};
  if(session&&owned&&!signal.aborted&&(!dispatched||reasons[code]))try{ack(await session.query('ROLLBACK',[],signal),'ROLLBACK','idle');return {kind:'rejected',reason:dispatched?reasons[code]:'unavailable',rollback:'confirmed'};}catch{/* no inference */}
  return {kind:dispatched?'indeterminate':'unavailable'};
 }finally{signal.removeEventListener('abort',abort);try{session?.discard();}catch{/* no inference */}}
}});}
