import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync,sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createVerificationBoundary } from '../server/als/liveness.ts';
import { rsaKeySnapshot } from '../server/als/bearer.ts';
import { createSyntheticCycleAuthentication,consumeCycleAuthentication } from '../server/cms/observedCycleAuthentication.ts';
import type { CycleGrantCapture,ObservedCycleAuthentication } from '../server/cms/observedCycleAuthentication.ts';
import { createContainedCycleAccess,parseCycleAccessReceipt,cycleSessionAccountReader,cycleCounter } from '../server/cms/cycleAccess.ts';
import type { CycleAccessCommand,CycleAccessDependencies,CycleAccessSnapshot,CycleAccessPersistence,CycleAccessReceipt } from '../server/cms/cycleAccess.ts';
import { createSyntheticIdentityAuthority } from '../server/cms/authIdentityProvenance.ts';
import { createInvitationChallenge,takeSyntheticChallenge } from '../server/cms/invitationChallenge.ts';
import { createCurrentAccountService } from '../server/cms/currentAccount.ts';
import type { ExplicitTokenAuth } from '../server/cms/supabaseAccountAuthority.ts';
import { createPostgresCycleAccess } from '../server/cms/postgresCycleAccess.ts';
import { CYCLE_ACCESS_ROLE,CYCLE_ACCESS_SQL } from '../server/cms/cycleAccess.ts';
import type { PostgresSession,PostgresResult } from '../server/als/postgresRevocation.ts';
const id=(n:number)=>`eeeeeeee-eeee-4eee-8eee-${String(n).padStart(12,'0')}`;
const admin=id(1),adminCycle=id(2),adminSid=id(3),user=id(4),cycle=id(5),oldCycle=id(6),rid=id(7),aid=id(8),now=1900000000000;
const keys=generateKeyPairSync('rsa',{modulusLength:2048});
function headers(subject=admin,sid=adminSid,expiry=now+120000){const encode=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString('base64url');const text=encode({alg:'RS256',kid:'synthetic'})+'.'+encode({sub:subject,session_id:sid,iss:'https://auth.synthetic.invalid/auth/v1',aud:'authenticated',role:'authenticated',iat:Math.floor(now/1000)-1,exp:Math.floor(expiry/1000)});return [['Authorization','Bearer '+text+'.'+sign('RSA-SHA256',Buffer.from(text),keys.privateKey).toString('base64url')]] as const;}
interface ModelCycle {s:CycleAccessSnapshot;bound:boolean;terminal:boolean;challenge:'issued'|'revoked'|'expired'|'consumed';authority:null|{cycle:string;generation:string;epoch:string};reactivation:null|{cycle:string;generation:string;epoch:string};opened:number}
function model(role:'student'|'administrator'='student'){
 let clock=now,sequence=100,legacyGeneration:string|null=null;
 const challenge=createInvitationChallenge({cycleId:cycle,registrationId:rid,attemptId:aid,version:1},now,60000),secret=takeSyntheticChallenge(challenge.secret)!;
 const base:CycleAccessSnapshot={cycleId:cycle,subjectId:user,profileVersion:1,role,status:'pending_invitation',membership:false,generation:'1',epoch:'1',phase:'initial',attempt:{registrationId:rid,attemptId:aid,version:1,digest:challenge.digest,issuedAtMs:now,expiresAtMs:now+60000}};
 const adminState:CycleAccessSnapshot={cycleId:adminCycle,subjectId:admin,profileVersion:1,role:'administrator',status:'active',membership:true,generation:'1',epoch:'1',phase:'eligible',attempt:null};
 const oldHistory=Object.freeze({profileId:oldCycle,subjectId:user,role:'administrator',status:'disabled',name:'Historical',photo:'historical-reference',terminal:true});
 let cycles=new Map<string,ModelCycle>([[cycle,{s:base,bound:false,terminal:false,challenge:'issued',authority:null,reactivation:null,opened:now}],[adminCycle,{s:adminState,bound:true,terminal:false,challenge:'issued',authority:null,reactivation:null,opened:now}]]);
 let admissions=new Map<string,{cycleId:string;subjectId:string;epoch:string;generation:string;legacyGeneration:string|null}>(),used=new Set<string>(),receipts=new Map<string,CycleAccessReceipt>(),captures=new Map<string,CycleGrantCapture>();
 const revoked=new Set<string>(),writes:CycleAccessCommand[]=[];let fault:string|null=null;
 const valid=(uid:string|undefined,sid:string|undefined)=>{if(!sid||!uid||revoked.has(sid))return false;const r=admissions.get(sid),c=r&&cycles.get(r.cycleId);return !!r&&!!c&&!c.terminal&&r.subjectId===uid&&c.s.subjectId===uid&&c.s.status==='active'&&c.s.phase==='eligible'&&r.generation===c.s.generation&&r.epoch===c.s.epoch&&r.legacyGeneration===legacyGeneration;};
 const activeAuthority=(a:ModelCycle['authority'])=>{const c=a&&cycles.get(a.cycle);return !!a&&!!c&&!c.terminal&&c.s.role==='administrator'&&c.s.status==='active'&&c.s.membership&&c.s.generation===a.generation&&c.s.epoch===a.epoch;};
 let completionScope:{profileVersion:number;attemptId:string;attemptVersion:number}|null=null;
 const eligibleCompletion=(c:ModelCycle)=>activeAuthority(c.authority)&&completionScope?.profileVersion===c.s.profileVersion&&completionScope?.attemptId===c.s.attempt?.attemptId&&completionScope?.attemptVersion===c.s.attempt?.version;
 const persist:CycleAccessDependencies['persist']=async w=>{
  writes.push(structuredClone(w));const before={cycles:structuredClone(cycles),admissions:structuredClone(admissions),used:new Set(used),receipts:structuredClone(receipts)};
  const fail=(reason:'unauthorized'|'conflict'|'terminal'|'not-found'|'unavailable'):CycleAccessPersistence=>({kind:'refused',reason,rollback:'confirmed'});
  const envelope=(c:ModelCycle|null,kind:CycleAccessReceipt['kind'],cap:CycleGrantCapture|null=null,sid:string|null=null,admitted=false):CycleAccessReceipt=>({action:w.action,operationId:w.operationId,kind,snapshot:c?structuredClone(c.s):null,capture:cap,sessionId:sid,admission:admitted});
  if(w.action==='read'){if(!valid(w.subjectId,w.sessionId))return {kind:'committed',value:envelope(null,'denied')};return {kind:'committed',value:envelope(cycles.get(admissions.get(w.sessionId!)!.cycleId)!,'snapshot',null,w.sessionId!,true)};}
  const c=cycles.get(w.cycleId!);if(!c)return fail('not-found');if(c.terminal)return fail('terminal');if(w.action!=='logout'&&c.s.profileVersion!==w.expectedVersion)return fail('conflict');
  if(['inspect','bind','disable','reactivate','change-role'].includes(w.action)){
   const actorAdmission=w.actorSessionId?admissions.get(w.actorSessionId):undefined,actorCycle=actorAdmission?cycles.get(actorAdmission.cycleId):undefined;
   if(!valid(w.actorUserId,w.actorSessionId)||actorCycle?.s.role!=='administrator')return fail('unauthorized');
   if(['disable','reactivate','change-role'].includes(w.action)&&actorCycle.s.cycleId===c.s.cycleId)return fail('unauthorized');
  }
  if(w.action==='inspect')return {kind:'committed',value:envelope(c,'snapshot')};
  if(w.action==='capture'){
   if(w.mode==='initial'&&(!c.bound||!eligibleCompletion(c)||c.s.status!=='pending_invitation'||c.challenge!=='issued'||clock>=c.s.attempt!.expiresAtMs))return fail('conflict');
   if(w.mode==='admit'&&!(c.s.status==='active'||c.s.status==='disabled'&&c.s.phase==='reactivation-pending'))return fail('conflict');
   const cap:CycleGrantCapture={id:w.operationId,cycleId:c.s.cycleId,subjectId:c.s.subjectId,profileVersion:c.s.profileVersion,generation:c.s.generation,epoch:c.s.epoch,mode:w.mode!,capturedAtMs:clock,validUntilMs:clock+w.validityMs!,legacyGeneration,attempt:structuredClone(c.s.attempt)};
   captures.set(cap.id,cap);return {kind:'committed',value:envelope(c,'capture',cap)};
  }
  if(receipts.has(w.operationId))return {kind:'indeterminate'};
  let result:CycleAccessReceipt;
  if(w.action==='bind'){
   if(c.s.status!=='pending_invitation'||c.challenge!=='issued')return fail('conflict');
   completionScope={profileVersion:c.s.profileVersion,attemptId:c.s.attempt!.attemptId,attemptVersion:c.s.attempt!.version};c.bound=true;const actorCycle=cycles.get(admissions.get(w.actorSessionId!)!.cycleId)!;
   c.authority={cycle:actorCycle.s.cycleId,generation:actorCycle.s.generation,epoch:actorCycle.s.epoch};result=envelope(c,'bound-pending');
  }else if(w.action==='complete'||w.action==='admit'){
   const cap=captures.get(w.captureId!),p=w.proof;if(!cap||!p||cap.cycleId!==c.s.cycleId||cap.profileVersion!==c.s.profileVersion||cap.epoch!==c.s.epoch||cap.generation!==c.s.generation||cap.legacyGeneration!==legacyGeneration||clock>=cap.validUntilMs)return fail('conflict');
   if(used.has(p.reference)||used.has(cap.id)||p.sessionId&&admissions.has(p.sessionId))return fail('conflict');
   if(w.action==='complete'&&(c.s.status!=='pending_invitation'||c.challenge!=='issued'||clock>=c.s.attempt!.expiresAtMs||!eligibleCompletion(c)||w.digest!==c.s.attempt!.digest||!p.initialInvitationCompleted||!p.initialPasswordCompleted))return fail('conflict');
   if(w.action==='admit'&&(p.kind!=='password-grant'||c.s.phase==='reactivation-pending'&&!activeAuthority(c.reactivation)))return fail('unauthorized');
   c.s={...c.s,profileVersion:c.s.profileVersion+(w.action==='complete'||c.s.status!=='active'?1:0),status:'active',membership:c.s.role==='administrator',phase:p.kind==='password-grant'?'eligible':'awaiting-auth'};
   if(fault==='state'||fault==='membership'){
    cycles=before.cycles;admissions=before.admissions;return fail('conflict');
   }
   used.add(cap.id);used.add(p.reference);if(w.action==='complete')c.challenge='consumed';
   if(p.kind==='password-grant')admissions.set(p.sessionId!,{cycleId:c.s.cycleId,subjectId:c.s.subjectId,epoch:c.s.epoch,generation:c.s.generation,legacyGeneration});
   if(fault==='consume'||fault==='receipt'){cycles=before.cycles;admissions=before.admissions;used=before.used;receipts=before.receipts;return fail('conflict');}
   result=envelope(c,w.action==='complete'?'activated':'admitted',null,p.sessionId,p.kind==='password-grant');
  }else if(w.action==='logout'){
   if(w.actorUserId!==c.s.subjectId||!valid(w.actorUserId,w.actorSessionId))return fail('unauthorized');revoked.add(w.actorSessionId!);result=envelope(c,'logged-out');
  }else{
   if(w.confirmed!==true)return fail('conflict');
   if(w.action==='reactivate'&&c.s.status!=='disabled'||w.action==='change-role'&&c.s.status!=='active'||w.action==='disable'&&c.s.status!=='active'&&c.s.phase!=='reactivation-pending')return fail('conflict');
   const nextGeneration=String(BigInt(c.s.generation)+1n),nextEpoch=String(BigInt(c.s.epoch)+1n);
   if(w.action==='disable')c.s={...c.s,generation:nextGeneration,profileVersion:c.s.profileVersion+1,status:'disabled',membership:false,phase:'closed'};
   if(w.action==='reactivate'){
    const ac=cycles.get(admissions.get(w.actorSessionId!)!.cycleId)!;c.reactivation={cycle:ac.s.cycleId,generation:ac.s.generation,epoch:ac.s.epoch};c.opened=clock;
    c.s={...c.s,generation:nextGeneration,epoch:nextEpoch,profileVersion:c.s.profileVersion+1,phase:'reactivation-pending'};
   }
   if(w.action==='change-role')c.s={...c.s,generation:nextGeneration,epoch:nextEpoch,profileVersion:c.s.profileVersion+1,role:w.role!,membership:w.role==='administrator',phase:'awaiting-auth'};
   result=envelope(c,w.action==='disable'?'disabled':w.action==='reactivate'?'reactivation-pending':'role-changed');
  }
  receipts.set(w.operationId,result);return {kind:'committed',value:result};
 };
 let observationPatch:Partial<ObservedCycleAuthentication>={},afterCapture:((c:CycleGrantCapture)=>Promise<void>)|null=null;
 const authentication=createSyntheticCycleAuthentication(async cap=>{
  if(afterCapture)await afterCapture(cap);
  return {kind:'password-grant',reference:id(++sequence),subjectId:cap.subjectId,sessionId:cap.subjectId===admin?adminSid:id(++sequence),startedAtMs:clock,completedAtMs:clock,sessionCreatedAtMs:clock,expiresAtMs:clock+60000,initialInvitationCompleted:cap.mode==='initial',initialPasswordCompleted:cap.mode==='initial',live:true,...observationPatch};
 });
 const verification=createVerificationBoundary({policy:{issuer:'https://auth.synthetic.invalid/auth/v1',audience:'authenticated',algorithms:['RS256'],nowSeconds:()=>clock/1000},signature:rsaKeySnapshot(new Map([['synthetic',keys.publicKey]])),authority:{evaluate:async request=>({kind:'live',binding:request,userId:request.identity.userId,sessionId:request.identity.sessionId})},deadlineMs:1000});
 const identity=createSyntheticIdentityAuthority(async()=>({case:'created-by-attempt',subjectId:user,reference:id(++sequence),observedAtMs:clock,validUntilMs:clock+60000,effect:'confirmed'}));
 const deps:CycleAccessDependencies={persist,authentication,identity,verification,nowMs:()=>clock,validityMs:60000,deadlineMs:1000};const service=createContainedCycleAccess(deps);
 return {service,deps,writes,secret,oldHistory,now:()=>clock,clock:(n:number)=>{clock=n;},patch:(p:Partial<ObservedCycleAuthentication>)=>{observationPatch=p;},onObserve:(fn:(c:CycleGrantCapture)=>Promise<void>)=>{afterCapture=fn;},fault:(at:string|null)=>{fault=at;},get:(pid=cycle)=>structuredClone(cycles.get(pid)!),set:(p:Partial<ModelCycle>,pid=cycle)=>{cycles.set(pid,{...cycles.get(pid)!,...p});},valid,admissions:()=>structuredClone(admissions),used:()=>new Set(used),coreGeneration:(g:string|null)=>{legacyGeneration=g;},
  async ready(){assert.equal((await service.execute([],{action:'admit',cycleId:adminCycle,expectedVersion:1})).kind,'admitted');assert.equal((await service.execute(headers(),{action:'bind',cycleId:cycle,expectedVersion:1})).kind,'bound-pending');},
  activate(){return service.execute([],{action:'activate',cycleId:cycle,expectedVersion:1,secret});},
  manage(action:'disable'|'reactivate'|'change-role',role?:'student'|'administrator'){return service.execute(headers(),{action,cycleId:cycle,expectedVersion:cycles.get(cycle)!.s.profileVersion,confirmed:true,...(role?{role}:{})});},
  current(subject:string,sid:string){return createCurrentAccountService({issuer:'https://auth.synthetic.invalid/auth/v1',audience:'authenticated',deadlineMs:1000,nowSeconds:()=>clock/1000,createAuth:()=>({getClaims:async()=>({error:null,data:{claims:{sub:subject,session_id:sid,iss:'https://auth.synthetic.invalid/auth/v1',aud:'authenticated',exp:Math.floor(clock/1000)+100}}}),getUser:async()=>({error:null,data:{user:{id:subject}}})}) as unknown as ExplicitTokenAuth,readCurrentAccount:cycleSessionAccountReader(persist)}).query(headers(subject,sid));}
 };
}

test('default unavailable; client cannot supply proof, actor, session or epoch',async()=>{
 assert.equal((await createContainedCycleAccess().execute([],{action:'admit',cycleId:cycle,expectedVersion:1})).kind,'unavailable');
 for(const extra of [{proof:{}},{actorUserId:admin},{sessionId:adminSid},{epoch:'1'},{password:'synthetic forbidden field'}])assert.equal((await model().service.execute([],{action:'admit',cycleId:cycle,expectedVersion:1,...extra})).kind,'invalid-data');
});
for(const role of ['student','administrator'] as const)test(`initial ${role}: binding pending, automatic activation/consumption/admission`,async()=>{
 const m=model(role);await m.ready();assert.equal(m.get().s.status,'pending_invitation');assert.equal(m.get().s.membership,false);
 const before=JSON.stringify(m.oldHistory),result=await m.activate();assert.equal(result.kind,'activated');assert.ok('admission'in result&&result.admission);
 assert.equal(m.get().challenge,'consumed');assert.equal(m.get().s.membership,role==='administrator');assert.equal(JSON.stringify(m.oldHistory),before);
 const sid=[...m.admissions()].find(([,r])=>r.cycleId===cycle)![0];assert.equal((await m.current(user,sid)).kind,'current');
 assert.ok(!JSON.stringify(m.writes).includes(m.secret));assert.ok(!JSON.stringify(result).includes(m.secret));
 assert.equal((await m.activate()).kind,'conflict');assert.equal(m.used().size,4); // admin capture/evidence + initial capture/evidence
});
test('initial completion/password may activate without admitting an unqualified session',async()=>{
 const m=model();await m.ready();m.patch({kind:'initial-completion',sessionId:null,sessionCreatedAtMs:null});const r=await m.activate();assert.equal(r.kind,'activated');assert.ok('admission'in r&&!r.admission);assert.equal(m.get().s.phase,'awaiting-auth');assert.equal((await m.current(user,id(500))).kind,'forbidden');
});
for(const kind of ['refresh','reset','otp','preexisting-session','indeterminate'] as const)test(`not a new authentication: ${kind}`,async()=>{
 const m=model();await m.ready();m.patch({kind});assert.equal((await m.activate()).kind,kind==='indeterminate'?'indeterminate':'conflict');assert.equal(m.get().s.status,'pending_invitation');assert.equal(m.get().challenge,'issued');
});
for(const patch of [{initialInvitationCompleted:false},{initialPasswordCompleted:false},{live:false},{subjectId:id(99)},{startedAtMs:now-1},{sessionCreatedAtMs:now-1},{completedAtMs:now+1},{expiresAtMs:now}])test('incomplete/divergent authentication '+JSON.stringify(patch),async()=>{
 const m=model();await m.ready();m.patch(patch);assert.equal((await m.activate()).kind,'conflict');assert.equal(m.get().s.status,'pending_invitation');
});
for(const state of ['expired','revoked'] as const)test('challenge remains ineligible '+state,async()=>{
 const m=model();await m.ready();m.set({challenge:state});assert.equal((await m.activate()).kind,'conflict');assert.equal(m.get().challenge,state);assert.equal(m.get().s.membership,false);
});
for(const stage of ['state','membership','consume','receipt'])test('synthetic transaction rollback has no partial activation at '+stage,async()=>{
 const m=model('administrator');await m.ready();const before=m.get();m.fault(stage);assert.equal((await m.activate()).kind,'conflict');assert.deepEqual(m.get(),before);assert.equal([...m.admissions()].filter(([,r])=>r.cycleId===cycle).length,0);
});
test('one synthetic activation winner, no claim of PostgreSQL concurrency',async()=>{
 const m=model();await m.ready();const r=await Promise.all([m.activate(),m.activate()]);assert.equal(r.filter(x=>x.kind==='activated').length,1);assert.equal(m.get().challenge,'consumed');assert.equal([...m.admissions()].filter(([,r])=>r.cycleId===cycle).length,1);
});
test('S1 in A, disable, reactivation B: S1/refresh denied, fresh S2 admitted',async()=>{
 const m=model();await m.ready();await m.activate();const sid1=[...m.admissions()].find(([,r])=>r.cycleId===cycle)![0],role=m.get().s.role;
 assert.equal((await m.current(user,sid1)).kind,'current');assert.equal((await m.manage('disable')).kind,'disabled');assert.equal((await m.current(user,sid1)).kind,'forbidden');
 m.clock(now+1000);assert.equal((await m.manage('reactivate')).kind,'reactivation-pending');assert.equal(m.get().s.status,'disabled');assert.equal(m.get().s.role,role);assert.equal((await m.current(user,sid1)).kind,'forbidden');
 m.patch({kind:'refresh',sessionId:sid1});assert.equal((await m.service.execute([],{action:'admit',cycleId:cycle,expectedVersion:m.get().s.profileVersion})).kind,'conflict');
 m.patch({});const result=await m.service.execute([],{action:'admit',cycleId:cycle,expectedVersion:m.get().s.profileVersion});assert.equal(result.kind,'admitted');
 const sid2=[...m.admissions()].filter(([,r])=>r.cycleId===cycle).at(-1)![0];assert.notEqual(sid1,sid2);assert.equal((await m.current(user,sid2)).kind,'current');assert.equal((await m.current(user,sid1)).kind,'forbidden');
});
test('multiple admitted sessions are permitted; logout revokes only the exact session',async()=>{
 const m=model();await m.ready();await m.activate();await m.service.execute([],{action:'admit',cycleId:cycle,expectedVersion:m.get().s.profileVersion});const sids=[...m.admissions()].filter(([,r])=>r.cycleId===cycle).map(([sid])=>sid);assert.equal(sids.length,2);
 assert.equal((await m.service.execute(headers(user,sids[0]),{action:'logout',cycleId:cycle})).kind,'logged-out');assert.equal((await m.current(user,sids[0])).kind,'forbidden');assert.equal((await m.current(user,sids[1])).kind,'current');assert.equal(m.get().s.status,'active');
});
test('capture cannot survive disable/reactivate during the external observation',async()=>{
 const m=model();await m.ready();await m.activate();m.onObserve(async cap=>{if(cap.cycleId===cycle){await m.manage('disable');await m.manage('reactivate');}});
 const result=await m.service.execute([],{action:'admit',cycleId:cycle,expectedVersion:m.get().s.profileVersion});assert.equal(result.kind,'conflict');assert.equal(m.get().s.phase,'reactivation-pending');assert.equal(m.get().s.status,'disabled');
});
test('role change invalidates old generation without changing subject or profile identity',async()=>{
 const m=model();await m.ready();await m.activate();const sid=[...m.admissions()].find(([,r])=>r.cycleId===cycle)![0];assert.equal((await m.manage('change-role','administrator')).kind,'role-changed');assert.equal(m.get().s.subjectId,user);assert.equal(m.get().s.membership,true);assert.equal((await m.current(user,sid)).kind,'forbidden');
});
test('terminal, pending reactivation and own administrative account remain protected',async()=>{
 const m=model();await m.ready();assert.equal((await m.manage('reactivate')).kind,'conflict');
 assert.equal((await m.service.execute(headers(),{action:'disable',cycleId:adminCycle,expectedVersion:1,confirmed:true})).kind,'unauthorized');
 m.set({terminal:true});assert.equal((await m.manage('reactivate')).kind,'terminal');assert.equal((await m.activate()).kind,'terminal');
});
test('existing core generation changes deny admissions; no fallback to active status',async()=>{
 const m=model();await m.ready();await m.activate();const sid=[...m.admissions()].find(([,r])=>r.cycleId===cycle)![0];m.coreGeneration('2');assert.equal((await m.current(user,sid)).kind,'forbidden');assert.equal(m.get().s.status,'active');
});
test('historical session ID cannot be readmitted into the new epoch',async()=>{
 const m=model();await m.ready();await m.activate();const sid=[...m.admissions()].find(([,r])=>r.cycleId===cycle)![0];await m.manage('disable');await m.manage('reactivate');m.patch({sessionId:sid});assert.equal((await m.service.execute([],{action:'admit',cycleId:cycle,expectedVersion:m.get().s.profileVersion})).kind,'conflict');assert.equal(m.get().s.status,'disabled');
});

const sampleCapture:CycleGrantCapture={id:id(700),cycleId:cycle,subjectId:user,profileVersion:1,generation:'9007199254740993',epoch:'2',mode:'admit',capturedAtMs:now,validUntilMs:now+60000,legacyGeneration:null,attempt:null};
const sampleObservation:ObservedCycleAuthentication={kind:'password-grant',reference:id(701),subjectId:user,sessionId:id(702),startedAtMs:now,completedAtMs:now,sessionCreatedAtMs:now,expiresAtMs:now+60000,initialInvitationCompleted:false,initialPasswordCompleted:false,live:true};
test('opaque observed grant cannot be manufactured, serialized as credential or consumed twice',async()=>{
 const a=createSyntheticCycleAuthentication(async()=>sampleObservation),signal=new AbortController().signal,p=await a.observe(sampleCapture,signal);
 assert.deepEqual(JSON.parse(JSON.stringify(p)),{});assert.equal(consumeCycleAuthentication({...sampleObservation},sampleCapture,signal,now),null);
 assert.deepEqual(consumeCycleAuthentication(p,sampleCapture,signal,now),sampleObservation);assert.equal(consumeCycleAuthentication(p,sampleCapture,signal,now),null);
});
for(const patch of [{cycleId:oldCycle},{subjectId:admin},{epoch:'1'},{generation:'9007199254740994'},{id:id(703)}])test('grant cannot cross capture scope '+JSON.stringify(patch),async()=>{
 const a=createSyntheticCycleAuthentication(async()=>sampleObservation),signal=new AbortController().signal,p=await a.observe(sampleCapture,signal);assert.equal(consumeCycleAuthentication(p,{...sampleCapture,...patch},signal,now),null);
});
for(const change of ['other-signal','abort','expired'] as const)test('grant request lifetime '+change,async()=>{
 const a=createSyntheticCycleAuthentication(async()=>sampleObservation),c=new AbortController(),p=await a.observe(sampleCapture,c.signal);if(change==='abort')c.abort();assert.equal(consumeCycleAuthentication(p,sampleCapture,change==='other-signal'?new AbortController().signal:c.signal,change==='expired'?now+60000:now),null);
});
test('synthetic factory reference replay is rejected before another proof is issued',async()=>{const a=createSyntheticCycleAuthentication(async()=>sampleObservation),s=new AbortController().signal;await a.observe(sampleCapture,s);await assert.rejects(a.observe(sampleCapture,s));});
for(const n of ['1','9007199254740993','9223372036854775807'])test('lossless epoch/generation '+n,()=>assert.equal(cycleCounter(n),true));
for(const n of [1,'0','-1','01','9223372036854775808','1e2',null])test('invalid counter '+n,()=>assert.equal(cycleCounter(n),false));

const readCommand:CycleAccessCommand={action:'read',operationId:id(750),subjectId:user,sessionId:id(751)};
const denied:CycleAccessReceipt={action:'read',operationId:id(750),kind:'denied',snapshot:null,capture:null,sessionId:null,admission:false};
function wire(fault?:{at:string;code?:string;state?:PostgresResult['transactionStatus'];detail?:string},inherited=false){const calls:string[]=[];let discarded=0;
 const session:PostgresSession={initialTransactionStatus:inherited?'transaction':'idle',discard:()=>{discarded++;},query:async(sql)=>{
  calls.push(sql);if(fault?.code&&sql.startsWith(fault.at))throw Object.assign(Error('synthetic'),{code:fault.code,detail:fault.detail});
  const control=sql.startsWith('BEGIN')?'BEGIN':sql==='COMMIT'?'COMMIT':sql==='ROLLBACK'?'ROLLBACK':'SELECT';
  const rows:Record<string,unknown>[]=sql.includes('AS role, session_user')?[{role:CYCLE_ACCESS_ROLE,login:CYCLE_ACCESS_ROLE,database:'postgres',rolcanlogin:true,rolsuper:false,rolbypassrls:false,rolcreaterole:false,rolcreatedb:false,rolreplication:false,rolinherit:false,memberships:false,read_only:false,isolation:'read committed',search_path:'pg_catalog',statement_timeout_ms:100}]:sql===CYCLE_ACCESS_SQL?[{result:denied}]:[];
  return {command:control,rowCount:rows.length,rows,transactionStatus:fault?.state&&sql.startsWith(fault.at)?fault.state:['COMMIT','ROLLBACK'].includes(sql)?'idle':'transaction'};
 }};return {session,calls,discarded:()=>discarded};
}
test('adapter requires exact receipt then COMMIT/idle, not SELECT alone',async()=>{const w=wire();const r=await createPostgresCycleAccess({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(readCommand,new AbortController().signal);assert.equal(r.kind,'committed');assert.equal(w.calls.at(-1),'COMMIT');assert.equal(w.discarded(),1);});
for(const code of ['42501','23514','40001','22024','55000'])test('adapter acknowledged statement refusal '+code,async()=>{const w=wire({at:CYCLE_ACCESS_SQL,code});assert.equal((await createPostgresCycleAccess({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(readCommand,new AbortController().signal)).kind,'refused');assert.equal(w.calls.at(-1),'ROLLBACK');});
for(const f of [{at:'COMMIT',code:'08006'},{at:'COMMIT',code:'22024'},{at:'COMMIT',code:'23514'},{at:'COMMIT',state:'transaction' as const},{at:CYCLE_ACCESS_SQL,code:'23505'}])test('adapter indeterminate '+JSON.stringify(f),async()=>{const w=wire(f);assert.equal((await createPostgresCycleAccess({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(readCommand,new AbortController().signal)).kind,'indeterminate');assert.ok(!w.calls.includes('ROLLBACK'));});
test('adapter never rolls back an inherited session',async()=>{const w=wire(undefined,true);assert.equal((await createPostgresCycleAccess({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(readCommand,new AbortController().signal)).kind,'indeterminate');assert.deepEqual(w.calls,[]);});
test('malformed/secret-bearing private command does not reach database',async()=>{const w=wire();assert.equal((await createPostgresCycleAccess({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist({...readCommand,password:'synthetic-invalid'} as CycleAccessCommand,new AbortController().signal)).kind,'indeterminate');assert.deepEqual(w.calls,[]);});
test('receipt denial cannot masquerade as activation, and operation binding is mandatory',()=>{
 assert.ok(parseCycleAccessReceipt(denied,readCommand));assert.equal(parseCycleAccessReceipt({...denied,operationId:id(799)},readCommand),null);assert.equal(parseCycleAccessReceipt({...denied,action:'complete'},{...readCommand,action:'complete'}),null);
});
test('prepared source keeps historical schema, atomic finalization, core denial and no session backfill/grants',()=>{
 const s=readFileSync('supabase/migrations/20261210020000_cycle_activation_admission.sql','utf8');
 assert.match(s,/perform cms_private.consume_verified_cycle_invitation/);assert.match(s,/cycle_completion_authorized/);assert.match(s,/cycle_core_session_used/);assert.match(s,/cycle_core_session_rejected/);
 assert.match(s,/unique\(cycle_id,transaction_id\)/);assert.match(s,/deferrable initially deferred/);assert.match(s,/session_id uuid primary key/);
 assert.doesNotMatch(s,/insert into auth\.users|update auth\.users|delete from auth\.users|grant\s+(execute|select|usage)|disable trigger|no force row level security|drop constraint/i);
 const boot=s.slice(s.indexOf('-- Bootstrap state'),s.indexOf('-- Existing optional ALS'));assert.doesNotMatch(boot,/insert into cms_private.cycle_(session_admissions|auth_evidence|completion_authorizations)/);
});


// I03 remediation: SQL-shape checks are static, not a PostgreSQL interpreter.
const i03Migration=()=>readFileSync('supabase/migrations/20261210020000_cycle_activation_admission.sql','utf8');
test('I03-M1 SQL scopes authority and version to the SAME authorization row',()=>{
 const f=i03Migration().split('create function cms_private.cycle_completion_authorized(')[1].split('end;$$;')[0];
 assert.match(f,/p\.profile_id=z\.cycle_id/);assert.match(f,/p\.version=z\.profile_version/);
 assert.match(f,/p\.version=expected_profile_version/);assert.match(f,/t\.version=z\.attempt_version/);
 assert.match(f,/r\.operation_id=z\.operation_id/);assert.match(f,/r\.actor_user_id=z\.actor_user_id/);
 assert.match(f,/r\.action='bind'/);assert.match(f,/t\.registration_id=p\.registration_id/);
 assert.match(f,/z\.actor_legacy_generation is not distinct from/);assert.match(f,/z\.valid_until_ms>/);
});
test('I03-M1 capture and completion share integral gate; no independent version EXISTS',()=>{
 const sql=i03Migration();assert.equal((sql.match(/cycle_completion_authorized\(pid,t\.attempt_id,p\.version\)/g)??[]).length,2);
 assert.doesNotMatch(sql,/exists\(select 1 from cms_private\.cycle_completion_authorizations where cycle_id=pid and attempt_id=t\.attempt_id and profile_version=p\.version/);
});
// Executed logical contrast of the two quantifiers, with synthetic historical
// approvals. It deliberately does NOT execute/parse SQL or assert DB atomicity.
interface Approval {id:string;receiptOperation:string;actor:string;cycle:string;intent:string;attempt:string;attemptVersion:number;profileVersion:number;live:boolean;expires:number;receipt:boolean}
const approval=():Approval=>({id:id(901),receiptOperation:id(901),actor:admin,cycle,intent:rid,attempt:aid,attemptVersion:1,profileVersion:2,live:true,expires:now+60000,receipt:true});
const scope=(a:Approval)=>a.cycle===cycle&&a.intent===rid&&a.attempt===aid&&a.attemptVersion===1&&a.profileVersion===2;
const integral=(rows:Approval[])=>rows.some(a=>scope(a)&&a.live&&a.expires>now&&a.receipt&&a.id===a.receiptOperation);
test('I03-M1 executed synthetic contrast: split quantifiers admit old-valid/current-revoked',()=>{
 const rows=[{...approval(),profileVersion:1},{...approval(),id:id(902),receiptOperation:id(902),actor:id(903),live:false}];
 const old=rows.some(a=>a.cycle===cycle&&a.attempt===aid&&a.live&&a.expires>now)&&rows.some(scope);
 assert.equal(old,true);assert.equal(integral(rows),false);
});
for(const [label,rows,expected] of [
 ['one fully eligible',[approval()],true],
 ['old valid wrong version',[{...approval(),profileVersion:1}],false],
 ['current revoked',[{...approval(),live:false}],false],
 ['exact combination',[{...approval(),profileVersion:1},{...approval(),id:id(902),receiptOperation:id(902),actor:id(903),live:false}],false],
 ['different actors one fully eligible',[{...approval(),live:false},{...approval(),id:id(902),receiptOperation:id(902),actor:id(903)}],true],
 ['other operation identifier',[{...approval(),receiptOperation:id(904)}],false],
 ['other cycle/target',[{...approval(),cycle:oldCycle}],false],
 ['other intention',[{...approval(),intent:id(905)}],false],
 ['other attempt',[{...approval(),attempt:id(906)}],false],
 ['wrong expected version',[{...approval(),profileVersion:3}],false],
 ['expired scoped approval',[{...approval(),expires:now}],false],
 ['missing bind receipt',[{...approval(),receipt:false}],false],
 ['none',[],false],
] as const)test('I03-M1 synthetic authorization matrix '+label,()=>assert.equal(integral([...rows]),expected));

test('I03-L1 new coordinator terminal detail reaches the existing adapter contract',async()=>{
 const detail=/raise exception 'Terminal cycle' using errcode='22024',detail='([^']+)'/.exec(i03Migration())?.[1];
 const w=wire({at:CYCLE_ACCESS_SQL,code:'22024',detail});
 const result=await createPostgresCycleAccess({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(readCommand,new AbortController().signal);
 assert.equal(result.kind,'refused');assert.ok(result.kind==='refused'&&result.reason==='terminal');assert.equal(w.calls.at(-1),'ROLLBACK');
});
for(const [code,detail,reason] of [
 ['22024','challenge-ineligible','conflict'],['22024',undefined,'conflict'],['42501',undefined,'unauthorized'],['23514',undefined,'conflict']
] as const)test('I03-L1 contrast '+code+'/'+detail,async()=>{
 const w=wire({at:CYCLE_ACCESS_SQL,code,detail});const r=await createPostgresCycleAccess({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(readCommand,new AbortController().signal);assert.ok(r.kind==='refused'&&r.reason===reason);
});
test('I03-L1 terminal detail on COMMIT remains indeterminate',async()=>{
 const w=wire({at:'COMMIT',code:'22024',detail:'cycle-terminal'});assert.equal((await createPostgresCycleAccess({connector:{connect:async()=>w.session},statementTimeoutMs:100}).persist(readCommand,new AbortController().signal)).kind,'indeterminate');assert.ok(!w.calls.includes('ROLLBACK'));
});
test('I03-L1 terminal refusal without rollback ACK remains indeterminate',async()=>{
 const w=wire({at:CYCLE_ACCESS_SQL,code:'22024',detail:'cycle-terminal'}),query=w.session.query;
 const session={...w.session,query:async(...args:Parameters<PostgresSession['query']>)=>{if(args[0]==='ROLLBACK')throw Error('synthetic ACK lost');return query(...args);}};
 assert.equal((await createPostgresCycleAccess({connector:{connect:async()=>session},statementTimeoutMs:100}).persist(readCommand,new AbortController().signal)).kind,'indeterminate');
});
test('I03-L2 rollback injection has its OWN SQLSTATE and verifies exact diagnostics',()=>{
 const sql=readFileSync('supabase/tests/cycle-access/qualification.sql','utf8');
 assert.match(sql,/errcode='I3F01'/);assert.match(sql,/exception when sqlstate 'I3F01'/);
 assert.match(sql,/get stacked diagnostics/);assert.doesNotMatch(sql,/exception when no_data_found then null/);
 assert.match(sql,/I03_ADMISSION_FAULT_REACHED/);assert.match(sql,/snapshot_rollback_effects/);
});


test('I03-M1 real contained service refuses stale approval scope without changing target',async()=>{
 const m=model('administrator');await m.ready();m.set({s:{...m.get().s,profileVersion:2}});const before=m.get(),used=m.used();
 const r=await m.service.execute([],{action:'activate',cycleId:cycle,expectedVersion:2,secret:m.secret});
 assert.equal(r.kind,'conflict');assert.deepEqual(m.get(),before);assert.deepEqual(m.used(),used);assert.equal([...m.admissions()].filter(([,a])=>a.cycleId===cycle).length,0);
});
test('I03-M1 fully scoped approval permits automatic activation without another bind',async()=>{
 const m=model();await m.ready();const binds=m.writes.filter(w=>w.action==='bind').length;
 assert.equal((await m.activate()).kind,'activated');assert.equal(m.writes.filter(w=>w.action==='bind').length,binds);assert.equal(m.get().challenge,'consumed');
});
test('I03-M1 executor revoked after capture prevents completion and all target effects',async()=>{
 const m=model('administrator');await m.ready();const before=m.get(),used=m.used();
 m.onObserve(async()=>{const a=m.get(adminCycle);m.set({s:{...a.s,status:'disabled',membership:false,generation:'2',phase:'closed'}},adminCycle);});
 assert.equal((await m.activate()).kind,'conflict');assert.deepEqual(m.get(),before);assert.deepEqual(m.used(),used);assert.equal([...m.admissions()].filter(([,a])=>a.cycleId===cycle).length,0);
});
