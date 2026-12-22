import {useEffect,useRef,useSyncExternalStore} from 'react';
import {Button,Toast} from '@ftomoda/spectra-design-system';
import {useEditFeedbackSpace} from '../user-edit/feedback';
import {CircleUserRound,LogOut} from 'lucide-react';
import {StudentCatalog} from './StudentCatalog';
import type {createStudentExperience} from './experience';
export function StudentExperience({controller,theme='light',onLogin,displayName}:{controller:ReturnType<typeof createStudentExperience>;theme?:'light'|'dark';onLogin:()=>void;displayName?:string}){
 const state=useSyncExternalStore(controller.subscribe,controller.snapshot,controller.snapshot);const title=useRef<HTMLHeadingElement>(null);const feedbackRef=useEditFeedbackSpace(state.logoutError);
 useEffect(()=>{if(state.access==='absent')onLogin();else if(state.access==='denied')title.current?.focus();},[state.access,onLogin]);
 const exit=<Button variant="tertiary" size="sm" trailingIcon={<LogOut size={16} aria-hidden="true"/>} disabled={state.signingOut} aria-busy={state.signingOut} onClick={()=>void controller.logout()}>{state.signingOut?'Saindo…':'Sair'}</Button>;
 return <main className="student-experience edit-feedback-surface" data-theme={theme}>{state.access==='checking'||state.access==='absent'?<p role="status">Carregando…</p>:state.access==='denied'?<section className="authorization-notice"><h1 ref={title} tabIndex={-1}>Acesso indisponível</h1><p>No momento, sua conta não possui acesso à área de benefícios. Entre em contato com o administrador caso precise de ajuda.</p>{exit}</section>:<><header className="student-experience-header"><div className="student-experience-brand"><img src={theme==='dark'?'/logo-xpto.svg':'/logo-xpto_black.svg'} alt=""/><span>XPTO ASSESSORIA ESPORTIVA</span></div><h1>NOSSOS PARCEIROS</h1><div className="student-experience-user">{displayName&&<span><CircleUserRound size={24} aria-hidden="true"/>{displayName}</span>}{exit}</div></header><StudentCatalog embedded state={state.read.kind==='ready'?state.read:state.read.kind==='loading'?{kind:'loading'}:state.read.kind==='error'?{kind:'error'}:{kind:'unavailable'}} onRetry={()=>void controller.read()}/></>}{state.logoutError&&<Toast ref={feedbackRef} className="student-logout-feedback" variant="error" title="Não foi possível sair" description="Tente novamente."/>}</main>;
}
