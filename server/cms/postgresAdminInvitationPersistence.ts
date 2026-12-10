import type { PostgresConnector, PostgresResult, PostgresSession } from '../als/postgresRevocation.ts';
import { ADMINISTRATIVE_IDENTITY_SQL, isCmsReaderIdentity } from './administrativePgConnector.ts';
import type { InvitationWrite, InvitationPersistenceResult } from './adminInvitationOrchestration.ts';
import { parseInvitationReceipt } from './adminInvitationOrchestration.ts';
export const INVITATION_RUNTIME_ROLE='cms_invitation_runtime'; // proposed, NOT provisioned
const SQL='SELECT cms_private.coordinate_admin_invitation($1::jsonb) AS receipt';
function ack(r:PostgresResult,command:string,state:PostgresResult['transactionStatus']) {
 if(r.command!==command||r.transactionStatus!==state)throw Error('Unconfirmed protocol');
}
/** Inert adapter; caller must supply a separately qualified dedicated connector.
 * New owned transaction per invocation; no pooling/role switch/retry/fallback.
 * SQL recorded receipt is not success until COMMIT + idle ReadyForQuery.
 */
export function createPostgresAdminInvitationPersistence(deps:{readonly connector:PostgresConnector;readonly statementTimeoutMs:number}) {
 return Object.freeze({async persist(write:InvitationWrite,signal:AbortSignal):Promise<InvitationPersistenceResult>{
  let session:PostgresSession|undefined;let owned=false;let mutationAttempted=false;let stage:'setup'|'call'|'commit'='setup';
  try {
   if(signal.aborted||!Number.isSafeInteger(deps.statementTimeoutMs)||deps.statementTimeoutMs<1||deps.statementTimeoutMs>2_147_483_647)return {kind:'uncertain'};
   session=await deps.connector.connect(signal);
   if(session.initialTransactionStatus!=='idle')throw Error('Owned idle session required');
   owned=true;
   ack(await session.query('BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE',[],signal),'BEGIN','transaction');
   ack(await session.query("SELECT pg_catalog.set_config('search_path','pg_catalog',true), pg_catalog.set_config('statement_timeout',$1,true)",[String(deps.statementTimeoutMs)],signal),'SELECT','transaction');
   const identity=await session.query(ADMINISTRATIVE_IDENTITY_SQL,[],signal);ack(identity,'SELECT','transaction');
   const row=identity.rows[0];
   if(identity.rowCount!==1||identity.rows.length!==1||!isCmsReaderIdentity(row,INVITATION_RUNTIME_ROLE)
    ||row.read_only!==false||row.isolation!=='read committed'||row.search_path!=='pg_catalog'||row.statement_timeout_ms!==deps.statementTimeoutMs)throw Error('Unqualified transaction');
   mutationAttempted=true;stage='call';
   const response=await session.query(SQL,[JSON.stringify(write)],signal);
   ack(response,'SELECT','transaction');
   if(response.rowCount!==1||response.rows.length!==1||Object.keys(response.rows[0]).join()!=='receipt'
    ||!parseInvitationReceipt(response.rows[0].receipt,write))throw Error('Invalid receipt');
   stage='commit';ack(await session.query('COMMIT',[],signal),'COMMIT','idle');
   if(signal.aborted)return {kind:'uncertain'};
   return {kind:'committed',receipt:response.rows[0].receipt};
  } catch(error) {
   const code=error&&typeof error==='object'&&'code' in error?error.code:null;
   if(session&&owned&&!signal.aborted&&stage==='call'&&code==='22024') {
    try {ack(await session.query('ROLLBACK',[],signal),'ROLLBACK','idle');return {kind:'terminal-refusal',rollback:'confirmed',currentTransactionEffect:'none'};}catch {return {kind:'uncertain'};}
   }
   // Only known SQL refusals plus explicit ROLLBACK acknowledgement prove that
   // THIS attempt was rejected. Unique-operation conflicts require reconciliation.
   if(session&&owned&&!signal.aborted&&(!mutationAttempted||['42501','23514','22023','P0002','55P03','40P01','25000','55000'].includes(String(code)))) {
    try {ack(await session.query('ROLLBACK',[],signal),'ROLLBACK','idle');return {kind:'rejected',rollback:'confirmed',reason:!mutationAttempted||code==='55000'?'unavailable':code==='42501'?'unauthorized':code==='P0002'?'not-found':'conflict'};}catch {/* no rollback inference */}
   }
   return {kind:'uncertain'};
  } finally {try {session?.discard();}catch {/* disposal is not rollback evidence */}}
 }});
}
