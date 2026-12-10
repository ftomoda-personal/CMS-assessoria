import type { PostgresConnector,PostgresSession,PostgresResult } from '../als/postgresRevocation.ts';
import { ADMINISTRATIVE_IDENTITY_SQL,isCmsReaderIdentity } from './administrativePgConnector.ts';
import { invitationUuid } from './adminInvitationOrchestration.ts';
import { parseProvenanceReceipt } from './authIdentityProvenance.ts';
import type { ProvenanceCommand,ProvenancePersistence } from './authIdentityProvenance.ts';
export const IDENTITY_PROVENANCE_SQL='SELECT cms_private.coordinate_cycle_identity_invitation($1::jsonb) AS receipt';
export const IDENTITY_PROVENANCE_ROLE='cms_identity_invitation_runtime'; // proposed only, no role/grant
const ack=(r:PostgresResult,command:string,state:PostgresResult['transactionStatus'])=>{if(r.command!==command||r.transactionStatus!==state)throw Error('Unconfirmed protocol');};
export function createPostgresIdentityProvenance(deps:{readonly connector:PostgresConnector;readonly statementTimeoutMs:number}){return Object.freeze({async persist(command:ProvenanceCommand,signal:AbortSignal):Promise<ProvenancePersistence>{
 let session:PostgresSession|undefined,owned=false,called=false,stage:'setup'|'call'|'commit'='setup';const abort=()=>{try{session?.discard();}catch{/* no payload logging */}};
 try{
  if(signal.aborted||!invitationUuid(command.actorUserId)||!invitationUuid(command.cycleId)||!invitationUuid(command.operationId)||command.mode!=='synthetic-only'
   ||!Number.isSafeInteger(deps.statementTimeoutMs)||deps.statementTimeoutMs<1||deps.statementTimeoutMs>2147483647)return {kind:'indeterminate'};
  session=await deps.connector.connect(signal);signal.addEventListener('abort',abort,{once:true});if(signal.aborted||session.initialTransactionStatus!=='idle')throw Error('Owned fresh session required');owned=true;
  ack(await session.query('BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE',[],signal),'BEGIN','transaction');
  ack(await session.query("SELECT pg_catalog.set_config('search_path','pg_catalog',true),pg_catalog.set_config('statement_timeout',$1,true)",[String(deps.statementTimeoutMs)],signal),'SELECT','transaction');
  const identity=await session.query(ADMINISTRATIVE_IDENTITY_SQL,[],signal);ack(identity,'SELECT','transaction');const r=identity.rows[0];
  if(identity.rowCount!==1||identity.rows.length!==1||!isCmsReaderIdentity(r,IDENTITY_PROVENANCE_ROLE)||r.read_only!==false||r.isolation!=='read committed'||r.search_path!=='pg_catalog'||r.statement_timeout_ms!==deps.statementTimeoutMs)throw Error('Unqualified identity');
  called=true;stage='call';const result=await session.query(IDENTITY_PROVENANCE_SQL,[JSON.stringify(command)],signal);ack(result,'SELECT','transaction');
  if(result.rowCount!==1||result.rows.length!==1||Object.keys(result.rows[0]).join()!=='receipt'||!parseProvenanceReceipt(result.rows[0].receipt,command))throw Error('Malformed snapshot');
  stage='commit';ack(await session.query('COMMIT',[],signal),'COMMIT','idle');if(signal.aborted)return {kind:'indeterminate'};
  return {kind:'committed',receipt:result.rows[0].receipt};
 }catch(error){const code=error&&typeof error==='object'&&'code'in error?String(error.code):'';
  const known:Record<string,'unauthorized'|'conflict'|'terminal'|'not-found'|'unavailable'>={'42501':'unauthorized','23514':'conflict','40001':'conflict','55P03':'conflict','40P01':'conflict','22023':'conflict','22P02':'conflict','P0002':'not-found','55000':'unavailable','0A000':'unavailable'};
  const detail=error&&typeof error==='object'&&'detail'in error?error.detail:null;
  const reason=stage==='call'&&code==='22024'?(detail==='cycle-terminal'?'terminal':'conflict'):known[code];
  if(session&&owned&&!signal.aborted&&(!called||reason))try{ack(await session.query('ROLLBACK',[],signal),'ROLLBACK','idle');return {kind:'refused',reason:called?reason:'unavailable',rollback:'confirmed'};}catch{/* no rollback inference */}
  return {kind:'indeterminate'};
 }finally{signal.removeEventListener('abort',abort);try{session?.discard();}catch{/* no inference */}}
}});}
