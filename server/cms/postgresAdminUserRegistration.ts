import type { PostgresConnector, PostgresResult, PostgresSession } from '../als/postgresRevocation.ts';
import { ADMINISTRATIVE_IDENTITY_SQL, isCmsReaderIdentity } from './administrativePgConnector.ts';
import type { RegistrationWrite, RegistrationDependencies } from './adminUserRegistration.ts';
type PersistenceResult = Awaited<ReturnType<RegistrationDependencies['persist']>>;
import { parseRegistrationReceipt } from './adminUserRegistration.ts';
export const REGISTRATION_RUNTIME_ROLE='cms_user_registration_runtime'; // proposed, NOT provisioned
const SQL='SELECT cms_private.reserve_user_registration($1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::boolean,$7::text,$8::text) AS receipt';
function ack(r:PostgresResult,command:string,state:PostgresResult['transactionStatus']) {
 if(r.command!==command||r.transactionStatus!==state)throw Error('Unconfirmed protocol');
}
/** Inert adapter; caller must supply a separately qualified dedicated connector.
 * New owned transaction per invocation; no pooling/role switch/retry/fallback.
 * SQL recorded receipt is not success until COMMIT + idle ReadyForQuery.
 */
export function createPostgresAdminUserRegistration(deps:{readonly connector:PostgresConnector;readonly statementTimeoutMs:number}) {
 return Object.freeze({async persist(write:RegistrationWrite,signal:AbortSignal):Promise<PersistenceResult>{
  let session:PostgresSession|undefined;let mutationAttempted=false;
  try {
   if(signal.aborted||!Number.isSafeInteger(deps.statementTimeoutMs)||deps.statementTimeoutMs<1||deps.statementTimeoutMs>2_147_483_647)return {kind:'uncertain'};
   session=await deps.connector.connect(signal);
   if(session.initialTransactionStatus!=='idle')throw Error('Owned idle session required');
   ack(await session.query('BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE',[],signal),'BEGIN','transaction');
   ack(await session.query("SELECT pg_catalog.set_config('search_path','pg_catalog',true), pg_catalog.set_config('statement_timeout',$1,true)",[String(deps.statementTimeoutMs)],signal),'SELECT','transaction');
   const identity=await session.query(ADMINISTRATIVE_IDENTITY_SQL,[],signal);ack(identity,'SELECT','transaction');
   const row=identity.rows[0];
   if(identity.rowCount!==1||identity.rows.length!==1||!isCmsReaderIdentity(row,REGISTRATION_RUNTIME_ROLE)
    ||row.read_only!==false||row.isolation!=='read committed'||row.search_path!=='pg_catalog'||row.statement_timeout_ms!==deps.statementTimeoutMs)throw Error('Unqualified transaction');
   mutationAttempted=true;
   const response=await session.query(SQL,[write.registrationId,write.actorUserId,write.email,write.displayName,write.role,write.photoRequested,write.firstName,write.lastName],signal);
   ack(response,'SELECT','transaction');
   if(response.rowCount!==1||response.rows.length!==1||Object.keys(response.rows[0]).join()!=='receipt'
    ||!parseRegistrationReceipt(response.rows[0].receipt,write))throw Error('Invalid receipt');
   ack(await session.query('COMMIT',[],signal),'COMMIT','idle');
   if(signal.aborted)return {kind:'uncertain'};
   return {kind:'committed',receipt:response.rows[0].receipt};
  } catch(error) {
   const code=error&&typeof error==='object'&&'code' in error?error.code:null;
   // Only known SQL refusals plus explicit ROLLBACK acknowledgement prove that
   // THIS attempt was rejected. Unique-operation conflicts require reconciliation.
   if(session&&!signal.aborted&&(!mutationAttempted||['42501','23514','22023','P0002','55P03','40P01','25000','55000'].includes(String(code)))) {
    try {ack(await session.query('ROLLBACK',[],signal),'ROLLBACK','idle');return {kind:'rejected',rollback:'confirmed',reason:!mutationAttempted||code==='55000'?'unavailable':code==='42501'?'unauthorized':code==='22023'||code==='23514'?'invalid-data':'conflict'};}catch {/* no rollback inference */}
   }
   return {kind:'uncertain'};
  } finally {try {session?.discard();}catch {/* disposal is not rollback evidence */}}
 }});
}
