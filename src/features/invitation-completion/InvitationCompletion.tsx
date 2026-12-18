import {useEffect,useId,useRef,useState,useSyncExternalStore} from 'react';
import type {ReactNode} from 'react';
import {Button,Dialog,Input} from '@ftomoda/spectra-design-system';
import {Check,LoaderCircle,X} from 'lucide-react';
import {AuthSurface} from '../auth/components/AuthSurface';
import {PasswordField} from '../auth/components/PasswordField';
import {passwordRequirements} from '../auth/passwordRequirements.ts';
import {SuccessToast} from '../user-feedback/SuccessToast';
import type {createInvitationCompletion} from './completion.ts';
import './invitation-completion.css';
export function InvitationCompletion({controller,theme='light',onLogin,renderDestination}:{controller:ReturnType<typeof createInvitationCompletion>;theme?:'light'|'dark';onLogin:()=>void;renderDestination:(role:'student'|'administrator')=>ReactNode}){
 const state=useSyncExternalStore(controller.subscribe,controller.snapshot,controller.snapshot);const [password,setPassword]=useState(''),[confirmation,setConfirmation]=useState(''),[toast,setToast]=useState(true);const title=useRef<HTMLHeadingElement>(null);const id=useId();
 useEffect(()=>{void controller.verify();},[controller]);useEffect(()=>{title.current?.focus({preventScroll:true});},[state.view]);
 const submittedChecks=useRef(passwordRequirements(''));
 const checks=state.processing?submittedChecks.current:passwordRequirements(password),mismatch=!!confirmation&&confirmation!==password,eligible=checks.every(x=>x.met)&&!!confirmation&&!mismatch;
 if(state.view==='destination'&&state.destination)return <div className="invitation-destination" data-theme={theme}>{toast&&<SuccessToast title="Cadastro concluído com sucesso" message="" onDismiss={()=>setToast(false)}/>} {renderDestination(state.destination)}</div>;
 const view=state.view;
 const headings={verifying:'Verificando convite...',form:'Conclua seu cadastro',expired:'Seu convite expirou',unavailable:'Convite indisponível','verification-failed':'Não foi possível verificar o convite',uncertain:'Não foi possível confirmar a conclusão do cadastro',partial:'Conclusão ainda não confirmada',activated:'Cadastro concluído',destination:''};
 const descriptions={verifying:'Aguarde enquanto verificamos se este convite pode ser utilizado.',form:state.subject?`Olá, ${state.subject.firstName}! Defina sua senha para acessar o sistema.`:'',expired:'O prazo de validade deste convite terminou. Entre em contato com o administrador para solicitar um novo convite.',unavailable:'Não foi possível utilizar este convite. Entre em contato com o administrador caso precise de ajuda para acessar o sistema.','verification-failed':'Não foi possível verificar este convite neste momento. Isso não confirma que ele seja inválido ou tenha expirado.',uncertain:'O resultado desta operação precisa ser verificado antes de uma nova tentativa.',partial:'Uma etapa foi confirmada, mas o restante da operação precisa ser verificado.',activated:'Seu cadastro foi ativado, mas ainda não foi possível confirmar o acesso ao sistema.',destination:''};
 return <AuthSurface theme={theme} className="invitation-completion"><section className="login-card" aria-labelledby={id}>
 <header className="login-brand"><div className="login-logo-frame"><img src={theme==='dark'?'/logo-xpto.svg':'/logo-xpto_black.svg'} alt="XPTO Assessoria Esportiva" width="82" height="96"/></div><div><h1>PARCERIAS</h1><p>Aqui estão os benefícios para nossos alunos</p></div></header>
 <div className="login-content"><header className="login-intro"><h2 id={id} ref={title} tabIndex={-1}>{headings[view]}</h2><p>{descriptions[view]}</p></header>
 {view==='verifying'&&<LoaderCircle className="login-loader" aria-label="Verificando convite"/>}
 {view==='form'&&state.subject&&<form aria-label="Concluir cadastro por convite — simulação" aria-busy={state.processing} noValidate onSubmit={e=>{e.preventDefault();if(!eligible||state.processing)return;const transient=password;submittedChecks.current=passwordRequirements(password);setPassword('');setConfirmation('');void controller.submit(transient,confirmation);}}>
 <Input label="E-mail — somente leitura" value={state.subject.email} readOnly/>
 <PasswordField label="Senha" name="invitation-password" value={password} autoComplete="new-password" disabled={state.processing} aria-describedby={`${id}-requirements`} onChange={e=>setPassword(e.target.value)}/>
 <PasswordField label="Confirmar senha" name="invitation-confirmation" value={confirmation} autoComplete="new-password" disabled={state.processing} state={mismatch?'error':'default'} aria-invalid={mismatch} aria-describedby={mismatch?`${id}-mismatch`:undefined} onChange={e=>setConfirmation(e.target.value)}/>
 {mismatch&&<p id={`${id}-mismatch`} className="login-error" role="alert">As senhas não coincidem. Confira a confirmação da senha.</p>}
 <div><p>Sua senha deve conter:</p><ul className="password-requirements invitation-requirements" id={`${id}-requirements`} aria-label="Requisitos ilustrativos da senha">{checks.map(c=><li key={c.key} data-met={c.met}>{c.met?<Check size={16} aria-hidden="true"/>:<X size={16} aria-hidden="true"/>}<span>{c.label}<span className="auth-sr-only">: {c.met?'atendido':'não atendido'}</span></span></li>)}</ul></div>
 <p className="edit-help">Requisitos ilustrativos da interface existente. Política efetiva de senha ainda não qualificada.</p>
 {state.error&&<p role="alert" className="login-error">{state.error}</p>}
 <Button type="submit" className="invitation-submit" aria-busy={state.processing} aria-label={state.processing?'Concluindo cadastro…':'Concluir cadastro'} disabled={!eligible||state.processing} leadingIcon={state.processing?<LoaderCircle className="login-loader" aria-hidden="true"/>:undefined}>Concluir cadastro</Button>
 {state.processing&&<p role="status">Concluindo cadastro… Aguarde.</p>}
 </form>}
 {['expired','unavailable','verification-failed'].includes(view)&&<Button variant="secondary" onClick={onLogin}>Voltar ao login</Button>}
 {['partial','activated'].includes(view)&&<p role="status">Aguarde a verificação. Se precisar de ajuda, entre em contato com o administrador.</p>}
 {view==='uncertain'&&<Button variant="tertiary" onClick={()=>controller.showResult()}>Consultar conclusão pendente</Button>}
 </div></section>
 <Dialog className="invitation-result-dialog" open={state.dialog} onOpenChange={open=>{if(!open)controller.dismiss();}} title="Não foi possível confirmar a conclusão do cadastro" description="O resultado desta operação precisa ser verificado antes de uma nova tentativa." closeLabel="Fechar resultado da conclusão" footer={<Button onClick={()=>controller.dismiss()}>Entendi</Button>}/>
 </AuthSurface>;
}
export function InvitationEmail(){return <article className="invitation-email"><header className="login-brand"><img src="/logo-xpto_black.svg" alt="XPTO Assessoria Esportiva" width="82" height="96"/><div><h1>PARCERIAS</h1><p>Aqui estão os benefícios para nossos alunos</p></div></header><h2>Olá, Mariana!</h2><p>Você recebeu um convite para acessar o sistema. Para concluir seu cadastro, defina sua senha utilizando o botão abaixo.</p><Button type="button" aria-disabled="true" onClick={()=>{}}>Concluir cadastro</Button><p>Caso não reconheça este convite, desconsidere esta mensagem.</p><p className="edit-help">Referência visual sintética — botão sem URL de convite ou operação real.</p></article>;}
