import { Button, Dialog, Toast } from '@ftomoda/spectra-design-system';
import { CircleAlert } from 'lucide-react';
import { canReturn, resultLines, resultTitle } from './operations.ts';
import './result-feedback.css';
import type { FormResult } from './operations.ts';
/** All dismissal paths share one controller action. Dialog has no timer. */
export function ResultFeedback({result,open,onAcknowledge}:{result:FormResult;open:boolean;onAcknowledge:()=>void}){
 return <Dialog className="ap01-result-dialog" open={open} onOpenChange={value=>{if(!value)onAcknowledge();}} title={resultTitle(result)} closeLabel="Reconhecer resultado" description="Resultado das etapas desta simulação. Nenhuma operação real foi executada."
 footer={<Button onClick={onAcknowledge}>{canReturn(result)?'Voltar à listagem':'Entendi'}</Button>}>
 <div className="ap01-result-body" role="status"><CircleAlert aria-hidden="true" size={24}/><dl>{resultLines(result).map(line=><div key={line.label}><dt><strong>{line.label}</strong></dt><dd>{line.text}</dd></div>)}</dl>
 <p>{canReturn(result)?'Os efeitos confirmados serão preservados ao voltar à listagem.':'Se houver resultado não confirmado, aguarde reconciliação antes de repetir. Fechar esta mensagem não resolve a pendência.'}</p></div>
 </Dialog>;
}
export function SimpleError({result}:{result:FormResult}){return <Toast variant="error" title="Operação não concluída" description={resultLines(result).map(line=>`${line.label}: ${line.text}`).join('. ')} showCloseButton={false}/>;}
