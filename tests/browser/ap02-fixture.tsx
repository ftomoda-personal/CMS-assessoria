import {createRoot} from 'react-dom/client';
import {useLayoutEffect,useRef,useState} from 'react';
import {Button} from '@ftomoda/spectra-design-system';
import '@ftomoda/spectra-design-system/tokens.css';
import '../../src/index.css';
import './user-edit-fixture.css';
import {UserEdit} from '../../src/features/user-edit/UserEdit';
import {UserList} from '../../src/features/user-list/UserList';
import {SuccessToast} from '../../src/features/user-feedback/SuccessToast';
import {runForm,untouchedPhoto} from '../../src/features/user-feedback/operations.ts';
import {lifecycleSuccess} from '../../src/features/user-edit/lifecycle.ts';
import type {LifecycleAction,LifecycleReply} from '../../src/features/user-edit/lifecycle.ts';
import type {EditUser} from '../../src/features/user-edit/edit.ts';
import {ap02Scenarios,syntheticTransition,retainSyntheticUser} from './ap02-data.ts';
const params=new URLSearchParams(location.search);const selected=Math.max(0,ap02Scenarios.findIndex(s=>s.id===params.get('scenario')));
export function Fixture(){
 const [scenario,setScenario]=useState(selected),[user,setUser]=useState<EditUser>({...ap02Scenarios[selected].user}),[listing,setListing]=useState(false),[generation,setGeneration]=useState(0),[dark,setDark]=useState(params.get('theme')==='dark');
 const [outcome,setOutcome]=useState('confirmed'),[hold,setHold]=useState(false),[calls,setCalls]=useState<string[]>([]),[toast,setToast]=useState<{title:string;description:string}|null>(null);
 const memory=useRef(user),epoch=useRef(0),release=useRef<(()=>void)|null>(null),main=useRef<HTMLElement>(null);
 const config=useRef({outcome,hold});config.current={outcome,hold};
 const current=ap02Scenarios[scenario];const renderEpoch=epoch.current;
 function remember(next:EditUser){const retained=retainSyntheticUser(memory.current,next);memory.current=retained;setUser(retained);}
 function reset(index=scenario){epoch.current++;release.current?.();release.current=null;setScenario(index);const seed={...ap02Scenarios[index].user};memory.current=seed;setUser(seed);setListing(false);setGeneration(x=>x+1);setToast(null);setCalls([]);}
 async function action(operation:LifecycleAction):Promise<LifecycleReply>{const epochAtStart=epoch.current;const before=memory.current;const {outcome,hold}=config.current;setCalls(x=>[...x,operation]);if(hold)await new Promise<void>(resolve=>{release.current=resolve;});else await new Promise(resolve=>setTimeout(resolve,300));if(epoch.current!==epochAtStart)return 'uncertain';return outcome==='confirmed'?syntheticTransition(before,operation):outcome as Exclude<LifecycleReply,object>;}
 useLayoutEffect(()=>{if(listing){const h=main.current?.querySelector('h1');h?.setAttribute('tabindex','-1');h?.focus();}},[listing]);
 const terminal=['deleted','cancelled'].includes(user.status);
 return <div className="user-edit-fixture" data-theme={dark?'dark':'light'}><aside aria-label="Controles AP-02 AP-04 AP-05"><strong>PRÉVIA SINTÉTICA — DADOS FICTÍCIOS — SEM BACKEND</strong><div>
 <label>Cenário <select aria-label="Cenário" value={scenario} onChange={e=>reset(Number(e.target.value))}>{ap02Scenarios.map((s,i)=><option key={s.id} value={i}>{s.label}</option>)}</select></label>
 <label>Resultado <select aria-label="Resultado" value={outcome} onChange={e=>setOutcome(e.target.value)}>{['confirmed','failed','uncertain','conflict','blocked'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label><input type="checkbox" checked={hold} onChange={e=>setHold(e.target.checked)}/>Manter processamento</label>
 <Button onClick={()=>{release.current?.();release.current=null;}}>Concluir processamento</Button><Button onClick={()=>reset()}>Reiniciar cenário independente</Button><Button onClick={()=>setDark(!dark)}>Tema escuro</Button></div>
 <p>Chamadas: {calls.join(', ')||'nenhuma'}. Reiniciar descarta apenas esta demonstração. Fechar mensagens, voltar e reabrir não reconciliam pendências.</p>
 <p>Admissão qualificada global: não demonstrada pelo DTO administrativo existente. Nenhuma sessão antiga, refresh ou evidência de sessão específica promove esta projeção a Ativo.</p></aside>
 <main ref={main} className="edit-return-surface edit-feedback-surface">{listing&&toast&&<SuccessToast title={toast.title} message={toast.description} onDismiss={()=>setToast(null)}/>}
 <div hidden={!listing}><UserList pageSize={5} state={{kind:'ready',users:terminal?[]:[{...user,displayName:[user.firstName,user.lastName].filter(Boolean).join(' '),status:user.status as 'active'|'disabled'|'pending_invitation'}]}} onAdd={()=>reset()} onEdit={()=>{setListing(false);setGeneration(x=>x+1);}}/></div>
 {!listing&&<UserEdit key={generation} user={user} initialChanges={current.id==='unsaved'&&!user.pendingLifecycle?{firstName:'Mariana Editada'}:undefined} context={{ownAccount:current.id==='own',lastActiveAdministrator:current.id==='last-admin'}} callbacks={{
 disable:()=>action('disable'),reactivate:()=>action('reactivate'),delete:()=>action('delete'),cancel:()=>action('cancel'),rememberUser:next=>{if(renderEpoch===epoch.current)remember(next);},onReturn:()=>setListing(true),
 save:request=>runForm('edit',request,{data:async()=> 'confirmed',photo:async()=>({...untouchedPhoto(),state:'confirmed',association:'confirmed',availability:'available'}),canInvite:()=>false,invitation:async()=> 'not-started'}),
 onConfirmed:(operation,next)=>{if(renderEpoch!==epoch.current)return;remember(next);if(operation==='delete'||operation==='cancel'){setToast(lifecycleSuccess[operation]);setListing(true);}if(operation==='save'){setListing(true);}},
 }}/>}</main></div>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
