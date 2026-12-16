import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@ftomoda/spectra-design-system';
import '@ftomoda/spectra-design-system/tokens.css';
import '../../src/index.css';
import './student-registration-fixture.css';
import './user-edit-fixture.css';
import { UserRegistrationForm } from '../../src/features/student-registration/StudentRegistrationForm';
import { UserEdit } from '../../src/features/user-edit/UserEdit';
import { UserList } from '../../src/features/user-list/UserList';
import { ResultFeedback } from '../../src/features/user-feedback/ResultFeedback';
import { SuccessToast } from '../../src/features/user-feedback/SuccessToast';
import { runForm, simpleMessage, simpleSuccess, untouchedPhoto } from '../../src/features/user-feedback/operations.ts';
import type { FormResult, PhotoResult, SyntheticGateway } from '../../src/features/user-feedback/operations.ts';
import type { EditUser } from '../../src/features/user-edit/edit.ts';
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
function photoFile(){return new File([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],'foto-ficticia.png',{type:'image/png'});}
const baseUser:EditUser={id:'ap01-synthetic-user',firstName:'Ana Maria',lastName:'da Conceição',email:'ana@example.invalid',role:'student',status:'active',photo:null,lifecycle:{source:'synthetic-contract',version:1,target:'linked-account',invitation:'pending',reactivation:'none',profileEditable:true,roleEditable:true,actions:{}}};
const scenarios=[['Completo com fotografia','confirmed','confirmed','confirmed','both'],['Completo sem fotografia','confirmed','confirmed','confirmed','data'],['Foto falhou','confirmed','failed','confirmed','both'],['Convite falhou','confirmed','confirmed','failed','both'],['Falhas combinadas','confirmed','failed','failed','both'],['Foto indeterminada','confirmed','uncertain','confirmed','both'],['Convite indeterminado','confirmed','confirmed','uncertain','both'],['Dados falharam','failed','confirmed','confirmed','both'],['Dados indeterminados','uncertain','confirmed','confirmed','both'],['Bloqueado','blocked','confirmed','confirmed','both'],['Conflito','conflict','confirmed','confirmed','both'],['Somente fotografia','confirmed','confirmed','confirmed','photo'],['Remover fotografia','confirmed','confirmed','confirmed','remove'],['Somente foto indeterminada','confirmed','uncertain','confirmed','photo'],['Armazenada sem associação','confirmed','stored','confirmed','photo'],['Disponibilidade não confirmada','confirmed','unavailable','confirmed','both'],['Nenhuma alteração','confirmed','confirmed','confirmed','none']] as const;
export function AP01Fixture({initialMode}:{initialMode:'registration'|'edit'}){
 const main=useRef<HTMLElement>(null);
 const [mode,setMode]=useState(initialMode),[scenario,setScenario]=useState(0),[generation,setGeneration]=useState(0),[dark,setDark]=useState(false),[listing,setListing]=useState(false),[hold,setHold]=useState(false),[toast,setToast]=useState('');
 const [user,setUser]=useState<EditUser>(baseUser),[last,setLast]=useState<FormResult|null>(null),[showResult,setShowResult]=useState(false),[calls,setCalls]=useState<string[]>([]),[guard,setGuard]=useState('other');
 const epoch=useRef(0);const activeEpoch=generation;
 const release=useRef<(()=>void)|null>(null);const config=useRef({scenario,hold});config.current={scenario,hold};
 function reset(index=scenario,nextMode=mode){epoch.current++;release.current?.();release.current=null;setScenario(index);setMode(nextMode);setGeneration(epoch.current);setListing(false);setToast('');setLast(null);setCalls([]);setUser({...baseUser,role:guard==='other'?'student':'administrator',photo:scenarios[index][4]==='remove'?'data:image/png;base64,'+png:null});}
 async function stage(name:string,expected:number){if(expected!==epoch.current)throw new Error("Independent scenario replaced");setCalls(x=>[...x,name]);if(config.current.hold)await new Promise<void>(resolve=>{release.current=resolve;});else await new Promise(resolve=>setTimeout(resolve,350));}
 function gatewayFor(index:number):SyntheticGateway{
 const s=scenarios[index];return {data:async()=>{await stage('dados',activeEpoch);return s[1];},canInvite:()=>s[1]!=='blocked',invitation:async()=>{await stage('convite',activeEpoch);return s[3];},photo:async intent=>{
 await stage('foto',activeEpoch);const state=s[2];if(state==='stored')return {state:'uncertain',storage:'confirmed',association:'uncertain',availability:'unknown',previous:'unknown'};
 if(state==='failed')return {...untouchedPhoto(),state:'failed',storage:'failed',association:'not-started',previous:'preserved'};
 if(state==='uncertain')return {state:'uncertain',storage:'uncertain',association:'not-started',availability:'unknown',previous:'unknown'};
 return {state:'confirmed',storage:intent.kind==='remove'?'unchanged':'confirmed',association:'confirmed',availability:intent.kind==='remove'?'unavailable':state==='unavailable'?'unknown':'available',previous:'unknown'} satisfies PhotoResult;
 }};
 }
 useLayoutEffect(()=>{if(listing){window.scrollTo({top:0});const heading=main.current?.querySelector('h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}},[listing]);
 const s=scenarios[scenario];const requested=s[4];
 const file=useRef(photoFile()).current;
 function complete(result:FormResult,next:EditUser){if(activeEpoch!==epoch.current)return;setUser({...next,pendingResult:result});setLast(result);setListing(true);if(simpleSuccess(result))setToast(simpleMessage(result));}
 return <div className="user-edit-fixture registration-fixture" data-theme={dark?'dark':'light'}>
 <aside aria-label="Controles AP-01"><strong>PRÉVIA SINTÉTICA — DADOS FICTÍCIOS — SEM BACKEND</strong><div>
 <label>Formulário <select aria-label="Formulário" value={mode} onChange={e=>reset(scenario,e.target.value as typeof mode)}><option value="registration">Cadastro</option><option value="edit">Edição</option></select></label>
 <label>Cenário <select aria-label="Cenário AP-01" value={scenario} onChange={e=>reset(Number(e.target.value))}>{scenarios.map((item,i)=><option key={item[0]} value={i}>{item[0]}</option>)}</select></label>
 <label>Proteção <select aria-label="Proteção" value={guard} onChange={e=>{setGuard(e.target.value);setUser({...baseUser,role:e.target.value==='other'?'student':'administrator'});setGeneration(x=>x+1);}}><option value="other">Outro usuário</option><option value="own">Própria conta</option><option value="last">Último administrador</option></select></label>
 <label><input type="checkbox" checked={hold} onChange={e=>setHold(e.target.checked)}/>Manter etapa em processamento</label>
 <Button onClick={()=>{const done=release.current;release.current=null;done?.();}}>Concluir etapa sintética</Button><Button onClick={()=>reset()}>Reiniciar cenário independente</Button><Button aria-pressed={dark} onClick={()=>setDark(!dark)}>Tema escuro</Button></div>
 <p>As escolhas simulam fatos, sem comprovar autorização ou executar serviços. Reiniciar descarta esta demonstração; não reconcilia operações reais.</p><p role="status">Etapas chamadas: {calls.join(', ')||'nenhuma'}</p>
 </aside>
 <main ref={main} className="edit-return-surface edit-feedback-surface">{toast&&<SuccessToast key={generation+'-'+toast} message={toast} onDismiss={()=>setToast('')}/>}
 {listing?<><UserList pageSize={5} state={{kind:'ready',users:[{...user,displayName:[user.firstName,user.lastName].filter(Boolean).join(' '),status:mode==='registration'?'pending_invitation':user.status as 'active'}]}} onAdd={()=>reset()} onEdit={()=>{setListing(false);setMode('edit');setGeneration(x=>x+1);}}/>
 {last&&<><p>Há um resultado sintético conservado para este usuário.</p><Button onClick={()=>setShowResult(true)}>Consultar resultado por etapa</Button><ResultFeedback result={last} open={showResult} onAcknowledge={()=>setShowResult(false)}/></>}</>:
 mode==='registration'?<UserRegistrationForm key={generation} initialValues={{firstName:'Ana Maria',lastName:'da Conceição',email:'ana@example.invalid',role:'student'}} initialPhoto={requested==='both'||requested==='photo'?file:null} gateway={gatewayFor(scenario)} onCancel={()=>setListing(true)} onComplete={(result,request)=>complete(result,{...baseUser,firstName:request.firstName,lastName:request.lastName,role:request.role,status:'pending_invitation',photo:result.photo.association==='confirmed'?request.photo.kind==='replace'?request.photo.file:null:null,photoKnowledge:result.photoRequested&&result.photo.association!=='confirmed'?'unknown':undefined})}/>:
 <UserEdit key={generation} user={user} context={{ownAccount:guard==='own',lastActiveAdministrator:guard==='last'}} initialChanges={last?undefined:{...(requested==='both'||requested==='data'?{firstName:'Ana Maria Editada'}:{}),...(requested==='both'||requested==='photo'?{photo:file}:requested==='remove'?{photo:null}:{})}} callbacks={{save:request=>runForm('edit',request,gatewayFor(scenario)),disable:async()=> 'rejected',reactivate:async()=> 'rejected',delete:async()=> 'rejected',onReturn:()=>setListing(true),onConfirmed:(_op,next)=>{if(next.pendingResult)complete(next.pendingResult,next);}}}/>}
 </main></div>;
}
