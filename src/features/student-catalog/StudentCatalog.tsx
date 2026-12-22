import {useEffect,useRef,useState} from 'react';
import {Button} from '@ftomoda/spectra-design-system';
import type {StudentCatalogState} from './presentation';
import {OfferCard} from './OfferCard';
import {PageHeader} from '../../components/PageHeader';
import './student-catalog.css';
/** A changed state unmounts the previous dataset, including pending clipboard work. */
export function StudentCatalog({state,onRetry,embedded=false}:{readonly state:StudentCatalogState;onRetry?:()=>void;embedded?:boolean}){
 const previous=useRef(state);const [epoch,setEpoch]=useState(0);
 useEffect(()=>{if(previous.current!==state){previous.current=state;setEpoch(x=>x+1);}},[state]);
 const current=previous.current===state;
 return <section className="student-catalog" aria-label="Catálogo de ofertas" aria-busy={state.kind==='loading'}>{!embedded&&<PageHeader title="OFERTAS PARA VOCÊ" description="Conheça as ofertas dos nossos parceiros."/>}{state.kind==='loading'?<p role="status">Carregando ofertas…</p>:state.kind==='error'?<div role="alert"><h2>Não foi possível carregar as ofertas</h2><p>Tente novamente para visualizar os benefícios disponíveis.</p>{onRetry&&<Button onClick={onRetry}>Tentar novamente</Button>}</div>:state.kind==='unavailable'?<p role="status">Acesso indisponível.</p>:state.offers.length===0?<p role="status">Nenhuma oferta disponível no momento.</p>:current&&<ul key={epoch} className="student-catalog-grid" aria-label="Ofertas disponíveis">{state.offers.map(offer=><li key={offer.id}><OfferCard offer={offer}/></li>)}</ul>}</section>;
}
