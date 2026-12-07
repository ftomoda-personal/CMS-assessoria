import { useEffect, useRef, useState } from "react";
import { Button, Dialog, Input, StatusBadge } from "@ftomoda/spectra-design-system";
import { Save, Trash2, X } from "lucide-react";
import { mapPartnerList } from "../mappers";
import type { PersistedPartner } from "../mappers";
import { useCmsData } from "../../../app/useCmsData";
import { navigate } from "../../../app/routes";
import { PageHeader } from "../../../components/PageHeader";
import { PartnerLogoPlaceholder } from "./PartnerLogoPlaceholder";
import { PartnerMutationNotice } from "./PartnerMutationNotice";
import { usePartnerAvailability, useSyntheticPartnerAvailability } from "../presentation/availability";
import "../create-partner.css";
import { SuccessToast } from "../presentation/SuccessToast";

export type PartnerNotice = { partnerId: string; variant: "success"; title: string; description: string };
export function PartnerForm({ partner }: { partner?: PersistedPartner; onSaved: (notice: PartnerNotice) => void }) {
  const [name, setName] = useState(partner?.name ?? "");
  const [website, setWebsite] = useState(partner?.website ?? "");
  const availability = usePartnerAvailability();
  const synthetic = useSyntheticPartnerAvailability() !== null;
  const [discard, setDiscard] = useState(false), [lifecycle, setLifecycle] = useState(false), [lifecycleSuccess, setLifecycleSuccess] = useState(false);
  const dirty = name !== (partner?.name ?? "") || website !== (partner?.website ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [touched, setTouched] = useState({ name: false, website: false });
  const { mutatePartner, partnerCreateBlocked, mutationState, status, refreshing, refreshFailed, offers, refreshData } = useCmsData();
  const disabled = !!availability?.busy || !!availability?.uncertain || (!partner && partnerCreateBlocked) || Boolean(refreshing || refreshFailed) || status !== "ready" || !["idle", "rejected", "confirmed"].includes(mutationState);
  const canDelete = partner && !partner.everAssociated && !offers.some(offer => offer.partnerId === partner.id);
  const details = partner ? mapPartnerList([partner], offers)[0] : undefined;
  const deletionUnresolved = ["pending", "uncertain", "refresh-failed"].includes(mutationState);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const deletionFeedback = useRef<HTMLDivElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const websiteInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (confirmDelete && deletionUnresolved) deletionFeedback.current?.focus({ preventScroll: true });
  }, [confirmDelete, deletionUnresolved]);

  function changeDeleteOpen(open: boolean) {
    if (!open && deletionUnresolved) return;
    setConfirmDelete(open);
  }

  const availabilityUnknown = !!partner && !availability.enabledIds.has(partner.id) && !availability.disabledIds.has(partner.id);
  const availabilityDisabled = !!partner && !!availability && !availability.isEligible(partner.id);
  const affected = offers.filter(offer => offer.partnerId === partner?.id && offer.status === "active").length;
  const affectedScheduled = offers.filter(offer => offer.partnerId === partner?.id && offer.status === "scheduled").length;
  return <section className={`partner-form partner-form--${partner ? "edit" : "create"}`}>
    {lifecycleSuccess && !refreshFailed && <SuccessToast className="cms-mutation-toast" title={synthetic ? "Simulação confirmada" : "Disponibilidade confirmada"} description={availability?.message} onDismiss={() => setLifecycleSuccess(false)} />}
    <PageHeader title={partner ? "EDITAR PARCEIRO" : "ADICIONAR PARCEIRO"} />
    <form aria-label={partner ? "Editar parceiro" : "Adicionar parceiro"} aria-busy={mutationState === "pending"} onSubmit={event => {
      event.preventDefault();
      if (name.trim() && website.trim()) void mutatePartner(partner ? "update" : "create", partner?.id, { name: name.trim(), website: website.trim() });
      else {
        setTouched({ name: true, website: true });
        (!name.trim() ? nameInput : websiteInput).current?.focus();
      }
    }}>
      <div className="partner-form-grid">
        {details && <section className="partner-form-panel" aria-label="Informações do parceiro">
          <div className="partner-form-status"><span>Status:</span><StatusBadge variant={availabilityUnknown ? "warning" : (availability ? !availabilityDisabled : details.status === "active") ? "success" : "error"}>{availabilityUnknown ? "Estado desconhecido" : (availability ? !availabilityDisabled : details.status === "active") ? "Ativo" : "Inativo"}</StatusBadge></div>
          {availability && <><Button className="partner-availability-action" type="button" variant="tertiary" size="sm" disabled={disabled || dirty || availabilityUnknown} onClick={() => { setLifecycleSuccess(false); setLifecycle(true); }}>{availabilityDisabled ? "Reativar parceiro" : "Desabilitar parceiro"}</Button>
            <p>{availabilityUnknown ? "Disponibilidade não confirmada. Atualize os dados antes de qualquer alteração de disponibilidade." : dirty ? "Salve ou descarte as alterações antes de mudar a disponibilidade." : availabilityDisabled ? "Parceiro desabilitado. Reativar não reativa ofertas nem restaura agendamentos automaticamente." : "Disponibilidade do parceiro: habilitado."}</p>
            {availability.message && !lifecycleSuccess && <p role="status">{availability.message}</p>}</>}
          <div className="partner-form-counts"><span>Ofertas:</span><dl><div><dt>Totais</dt><dd>{details.totalOffers}</dd></div><div><dt>Ativas</dt><dd>{details.activeOffers}</dd></div></dl></div>
          <div className="partner-form-delete"><p id="partner-delete-rule">Parceiro só pode ser excluído se nunca foi associado a uma oferta.</p><Button type="button" variant="destructive" size="sm" aria-describedby="partner-delete-rule" disabled={disabled || !canDelete} onClick={() => setConfirmDelete(true)}>Excluir parceiro</Button></div>
        </section>}
        <div className="partner-form-fields">
          <Input ref={nameInput} label="Nome" name="name" required value={name} placeholder="ex: Nubank" disabled={disabled} validationState={touched.name && !name.trim() ? "error" : "default"} errorMessage="Informe o nome do parceiro." onBlur={() => setTouched(current => ({ ...current, name: true }))} onChange={event => setName(event.target.value)} />
          <Input ref={websiteInput} label="Link" name="website" required value={website} placeholder="ex: nubank.com.br" disabled={disabled} validationState={touched.website && !website.trim() ? "error" : "default"} errorMessage="Informe o site do parceiro." onBlur={() => setTouched(current => ({ ...current, website: true }))} onChange={event => setWebsite(event.target.value)} />
          <PartnerLogoPlaceholder partner={partner} />
        </div>
      </div>
      <div className="partner-form-actions">
        <Button type="button" variant="tertiary" leadingIcon={<X size={16} />} disabled={disabled} onClick={() => dirty ? setDiscard(true) : navigate("/partners")}>Cancelar</Button>
        <Button type="submit" disabled={disabled || !name.trim() || !website.trim()} leadingIcon={<Save size={16} />}>Salvar</Button>
      </div>
    </form>
    <Dialog open={discard} onOpenChange={open => { if (!disabled) setDiscard(open); }} title="Descartar alterações?" description="As alterações não salvas do parceiro serão descartadas." closeLabel="Fechar confirmação de descarte"
      footer={<><Button type="button" variant="tertiary" onClick={() => setDiscard(false)}>Continuar editando</Button><Button type="button" disabled={disabled} onClick={() => navigate("/partners")}>Descartar e voltar</Button></>} />
    <Dialog open={lifecycle} onOpenChange={open => { if (!disabled) setLifecycle(open); }} title={availabilityDisabled ? "Reativar parceiro?" : "Desabilitar parceiro?"}
      description={availabilityDisabled ? "Ofertas inativas não serão reativadas, agendamentos cancelados não serão restaurados e rascunhos não serão publicados. Uma nova ação explícita será necessária." : `${affected} ofertas ativas serão desativadas. ${affectedScheduled} ofertas agendadas retornarão ao rascunho e terão o agendamento cancelado. Rascunhos e ofertas inativas serão preservados, assim como histórico e associações. A operação será aplicada em conjunto; publicação e ativação ficarão bloqueadas enquanto o parceiro estiver inativo.`}
      footer={<><Button type="button" variant="tertiary" disabled={disabled} onClick={() => setLifecycle(false)}>Cancelar</Button><Button type="button" disabled={disabled} onClick={async () => {
        if (!partner || !availability || dirty) return;
        const confirmed = await availability.setEnabled(partner.id, availabilityDisabled);
        if (confirmed) { if (synthetic) await refreshData(); setLifecycleSuccess(true); }
        setLifecycle(false);
      }}>Confirmar</Button></>} />
    <Dialog open={confirmDelete} onOpenChange={changeDeleteOpen} title="Excluir parceiro?" description={`Excluir permanentemente o parceiro “${partner?.name ?? ""}”? Esta ação não pode ser desfeita.`} role="alertdialog" closeLabel="Fechar confirmação de exclusão" initialFocusRef={cancelDelete} leadingIcon={<Trash2 size={24} />} className={`partner-delete-dialog${deletionUnresolved ? " partner-delete-dialog--locked" : ""}`} footer={<>
      <Button ref={cancelDelete} variant="tertiary" disabled={deletionUnresolved} onClick={() => changeDeleteOpen(false)}>Cancelar</Button>
      <Button variant="destructive" disabled={disabled || !canDelete} onClick={() => { void mutatePartner("delete", partner?.id); }}>Confirmar exclusão</Button>
    </>}>
      <p>A exclusão é permitida somente sem histórico de associação a ofertas.</p>
      {confirmDelete && <div ref={deletionFeedback} tabIndex={-1} className="partner-delete-feedback" aria-label="Resultado da exclusão"><PartnerMutationNotice /></div>}
    </Dialog>
  </section>;
}
