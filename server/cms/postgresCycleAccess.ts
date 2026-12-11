import type { PostgresConnector,PostgresSession,PostgresResult } from '../als/postgresRevocation.ts';
import { ADMINISTRATIVE_IDENTITY_SQL,isCmsReaderIdentity } from './administrativePgConnector.ts';
import { parseCycleAccessReceipt,validCycleAccessCommand,CYCLE_ACCESS_ROLE,CYCLE_ACCESS_SQL } from './cycleAccess.ts';
import type { CycleAccessCommand,CycleAccessPersistence } from './cycleAccess.ts';
const ack=(r:PostgresResult,command:string,state:PostgresResult['transactionStatus'])=>{if(r.command!==command||r.transactionStatus!==state)throw Error('Unconfirmed protocol');};
export function createPostgresCycleAccess(deps:{readonly connector:PostgresConnector;readonly statementTimeoutMs:number}){return Object.freeze({async persist(command:CycleAccessCommand,signal:AbortSignal):Promise<CycleAccessPersistence>{
 let session:PostgresSession|undefined,owned=false,called=false,stage:'setup'|'call'|'commit'='setup';const abort=()=>{try{session?.discard();}catch{/* no payload logging */}};
 try{
  if(signal.aborted||!validCycleAccessCommand(command)
   ||!Number.isSafeInteger(deps.statementTimeoutMs)||deps.statementTimeoutMs<1||deps.statementTimeoutMs>2147483647)return {kind:'indeterminate'};
  session=await deps.connector.connect(signal);signal.addEventListener('abort',abort,{once:true});if(signal.aborted||session.initialTransactionStatus!=='idle')throw Error('Owned fresh session required');owned=true;
  ack(await session.query('BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE',[],signal),'BEGIN','transaction');
  ack(await session.query("SELECT pg_catalog.set_config('search_path','pg_catalog',true),pg_catalog.set_config('statement_timeout',$1,true)",[String(deps.statementTimeoutMs)],signal),'SELECT','transaction');
  const identity=await session.query(ADMINISTRATIVE_IDENTITY_SQL,[],signal);ack(identity,'SELECT','transaction');const r=identity.rows[0];
  if(identity.rowCount!==1||identity.rows.length!==1||!isCmsReaderIdentity(r,CYCLE_ACCESS_ROLE)||r.read_only!==false||r.isolation!=='read committed'||r.search_path!=='pg_catalog'||r.statement_timeout_ms!==deps.statementTimeoutMs)throw Error('Unqualified identity');
  called=true;stage='call';const result=await session.query(CYCLE_ACCESS_SQL,[JSON.stringify(command)],signal);ack(result,'SELECT','transaction');
  if(result.rowCount!==1||result.rows.length!==1||Object.keys(result.rows[0]).join()!=='result'||!parseCycleAccessReceipt(result.rows[0].result,command))throw Error('Malformed snapshot');
  stage='commit';ack(await session.query('COMMIT',[],signal),'COMMIT','idle');if(signal.aborted)return {kind:'indeterminate'};
  return {kind:'committed',value:result.rows[0].result};
 }catch(error){const code=error&&typeof error==='object'&&'code'in error?String(error.code):'';
  const known:Record<string,'unauthorized'|'conflict'|'terminal'|'not-found'|'unavailable'>={'42501':'unauthorized','23514':'conflict','40001':'conflict','55P03':'conflict','40P01':'conflict','22023':'conflict','22P02':'conflict','P0002':'not-found','55000':'unavailable','0A000':'unavailable'};
  const detail=error&&typeof error==='object'&&'detail'in error?error.detail:null;
  const reason=stage==='call'?(code==='22024'?(detail==='cycle-terminal'?'terminal':'conflict'):known[code]):undefined;
  if(session&&owned&&!signal.aborted&&(!called||reason))try{ack(await session.query('ROLLBACK',[],signal),'ROLLBACK','idle');return {kind:'refused',reason:called?reason!:'unavailable',rollback:'confirmed'};}catch{/* no rollback inference */}
  return {kind:'indeterminate'};
 }finally{signal.removeEventListener('abort',abort);try{session?.discard();}catch{/* no inference */}}
}});}
