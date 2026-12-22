import {Button,Toast} from '@ftomoda/spectra-design-system';
import {useEditFeedbackSpace} from '../user-edit/feedback';
import {LogOut} from 'lucide-react';
import {useLogout} from '../../app/useLogout';
import './student-catalog.css';
/** Real boundary remains fail closed until the student reader has a qualified binding.
 * Synthetic experience is composed exclusively in its separate fixture. */
export function StudentEntry(){
 const {isSigningOut,signOutError,handleSignOut,dismissSignOutError}=useLogout();
 const feedbackRef=useEditFeedbackSpace(signOutError);
 return <main className="student-experience edit-feedback-surface"><header className="student-experience-header"><div className="student-experience-brand"><img src="/logo-xpto_black.svg" alt=""/><span>XPTO ASSESSORIA ESPORTIVA</span></div><h1>NOSSOS PARCEIROS</h1><Button variant="tertiary" size="sm" trailingIcon={<LogOut size={16} aria-hidden="true"/>} disabled={isSigningOut} aria-busy={isSigningOut} onClick={()=>void handleSignOut()}>{isSigningOut?'Saindo…':'Sair'}</Button></header><section className="authorization-notice"><h2>Não foi possível carregar as ofertas</h2><p>Tente novamente mais tarde.</p></section>{signOutError&&<Toast ref={feedbackRef} className="student-logout-feedback" variant="error" title="Não foi possível sair" description="Tente novamente." onDismiss={dismissSignOutError}/>}</main>;
}
