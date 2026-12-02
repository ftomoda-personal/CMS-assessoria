import { useEffect, useId, useState } from "react";
import { Button, Dialog } from "@ftomoda/spectra-design-system";
import { PageHeader } from "../../components/PageHeader";
import type { CatalogOffer, StudentCatalogState } from "./presentation";
import "./student-catalog.css";

/** Read-only presentation. No Auth, CMS providers or fixture imports. */
export function StudentCatalog({ state }: { readonly state: StudentCatalogState }) {
  const titleId = useId();
  const [selected, setSelected] = useState<CatalogOffer | null>(null);
  // A new dataset/loading/error must not keep stale offer details open.
  useEffect(() => setSelected(null), [state]);
  const detail = state.kind === "ready" && selected !== null && state.offers.includes(selected) ? selected : null;
  return <section className="student-catalog" aria-label="Catálogo de ofertas" aria-busy={state.kind === "loading"}>
    <PageHeader title="OFERTAS PARA VOCÊ" description="Conheça as ofertas dos nossos parceiros." />
    {state.kind === "loading" ? <p role="status">Carregando ofertas…</p>
      : state.kind === "error" ? <p role="alert">Não foi possível carregar as ofertas. Nenhuma oferta está sendo exibida.</p>
      : state.kind === "unavailable" ? <p role="status">Catálogo indisponível.</p>
      : state.offers.length === 0 ? <p role="status">Nenhuma oferta disponível no momento.</p>
      : <ul className="student-catalog-grid" aria-label="Ofertas disponíveis">
        {state.offers.map((offer, index) => <li key={offer.id}>
          <article className="student-catalog-card" aria-labelledby={`${titleId}-${index}`}>
            <p className="student-catalog-partner">{offer.partnerName}</p>
            <h2 className="student-catalog-title" id={`${titleId}-${index}`}>{offer.title}</h2>
            <p className="student-catalog-subtitle">{offer.subtitle}</p>
            <p className="student-catalog-description">{offer.description}</p>
            <div className="student-catalog-action"><Button type="button" variant="secondary" aria-haspopup="dialog" aria-label={`Ver oferta: ${offer.title}`} onClick={() => setSelected(offer)}>Ver oferta</Button></div>
          </article>
        </li>)}
      </ul>}
    <Dialog open={Boolean(detail)} onOpenChange={open => { if (!open) setSelected(null); }} title="Detalhes da oferta" closeLabel="Fechar detalhes da oferta" className="student-catalog-dialog"
      footer={<Button type="button" variant="secondary" onClick={() => setSelected(null)}>Fechar</Button>}>
      {detail && <div className="student-catalog-detail">
        <p className="student-catalog-detail-partner">{detail.partnerName}</p>
        <h3>{detail.title}</h3>
        {detail.subtitle && <p>{detail.subtitle}</p>}
        <p className="student-catalog-detail-description">{detail.description}</p>
      </div>}
    </Dialog>
  </section>;
}
