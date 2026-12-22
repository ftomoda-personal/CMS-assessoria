import type {CatalogOffer} from './presentation.ts';
export type Access='checking'|'student'|'denied'|'absent';
export type ReadReply={kind:'ready';offers:readonly CatalogOffer[]}|{kind:'error'|'denied'|'absent'};
export type StudentDriver={read(signal:AbortSignal):Promise<ReadReply>;logout():Promise<'confirmed'|'failed'|'uncertain'>};
/** Presentation coordinator only. Injected observations never confer authorization. */
export function createStudentExperience(driver:StudentDriver){
 let state={access:'checking' as Access,read:{kind:'loading'} as ReadReply|{kind:'loading'},signingOut:false,logoutError:false};let epoch=0;let abort:AbortController|undefined;const listeners=new Set<()=>void>();
 const set=(patch:Partial<typeof state>)=>{state={...state,...patch};listeners.forEach(f=>f());};
 function observe(access:Access){epoch++;abort?.abort();set({access,read:{kind:'loading'},signingOut:false,logoutError:false});}
 async function read(){if(state.access!=='student'||state.signingOut||abort&&!abort.signal.aborted)return;const own=++epoch;const request=new AbortController();abort=request;set({read:{kind:'loading'}});let r:ReadReply;try{r=await driver.read(request.signal);}catch{r={kind:'error'};}if(own!==epoch||request.signal.aborted||state.access!=='student')return;abort=undefined;if(r.kind==='denied'||r.kind==='absent')observe(r.kind==='denied'?'denied':'absent');else set({read:r});}
 async function logout(){if(state.signingOut)return;const own=++epoch;abort?.abort();abort=undefined;set({signingOut:true,read:{kind:'loading'},logoutError:false});let r;try{r=await driver.logout();}catch{r='uncertain';}if(own!==epoch)return;if(r==='confirmed')observe('absent');else set({signingOut:false,logoutError:true,read:{kind:'error'}});}
 return{snapshot:()=>state,subscribe(f:()=>void){listeners.add(f);return()=>{listeners.delete(f);};},observe,read,logout,dispose(){epoch++;abort?.abort();listeners.clear();}};
}
