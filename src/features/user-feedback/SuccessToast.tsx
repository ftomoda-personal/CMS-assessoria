import { useEffect, useRef, useState } from 'react';
import { useEditFeedbackSpace } from '../user-edit/feedback.ts';
import { Toast } from '@ftomoda/spectra-design-system';
/** Spectra remains persistent; this presentation wrapper owns the approved timer. */
export function SuccessToast({message,onDismiss,title='Concluído'}:{message:string;onDismiss:()=>void;title?:string}){
 const feedbackRef=useEditFeedbackSpace(true);
 const [paused,setPaused]=useState(false),remaining=useRef(5000),hover=useRef(false),focused=useRef(false);
 const dismiss=useRef(onDismiss);dismiss.current=onDismiss;
 useEffect(()=>{if(paused)return;const started=Date.now();const timer=setTimeout(()=>dismiss.current(),remaining.current);return ()=>{clearTimeout(timer);remaining.current=Math.max(0,remaining.current-(Date.now()-started));};},[paused]);
 return <Toast ref={feedbackRef} className="edit-feedback" variant="success" title={title} description={message} onDismiss={onDismiss} closeLabel="Fechar mensagem de sucesso"
 onMouseEnter={()=>{hover.current=true;setPaused(true);}} onMouseLeave={()=>{hover.current=false;setPaused(focused.current);}}
 onFocusCapture={()=>{focused.current=true;setPaused(true);}} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null)){focused.current=false;setPaused(hover.current);}}}/>;
}
