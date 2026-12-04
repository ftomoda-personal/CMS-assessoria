import { SuccessToast } from "../presentation/SuccessToast";
import { useCmsData } from "../../../app/useCmsData";
import { useEffect, useRef } from "react";
import { useLocation } from "../../../app/routes";
import "../presentation/feedback.css";
import { Button } from "@ftomoda/spectra-design-system";
export function PartnerMutationNotice() {
 const { mutationNotice, dismissMutationNotice, partnerSubmissionFeedback, mutationState, refreshing, refreshFailed, partnerCreateBlocked, offerCreateBlocked, refreshData, status } = useCmsData();
 const location = useLocation();
 const previous = useRef({ location, notice: mutationNotice });
 useEffect(() => {
  if (location !== previous.current.location && mutationNotice === previous.current.notice) dismissMutationNotice();
  previous.current = { location, notice: mutationNotice };
 }, [location, mutationNotice, dismissMutationNotice]);
 const messages = { idle: "", pending: "Salvando alteração…", rejected: "Alteração rejeitada ou não iniciada. Verifique os dados e sua autorização.", uncertain: "A operação pode ter sido salva. Repeti-la pode criar duplicatas. Não repita sem resolução segura.", confirmed: "Persistência da alteração confirmada.", "refresh-failed": "Persistência confirmada; atualização dos dados falhou. Não repita a operação." };
 return <div className="cms-mutation-feedback">
 {mutationNotice && <SuccessToast className="cms-mutation-toast" notification={mutationNotice} title={mutationNotice.title} description={mutationNotice.description} onDismiss={dismissMutationNotice} closeLabel="Fechar confirmação de sucesso" />}
 {partnerSubmissionFeedback && <p role="alert">{partnerSubmissionFeedback}</p>}
 {mutationState !== "idle" && !(mutationState === "confirmed" && mutationNotice) && <p role={mutationState === "pending" || mutationState === "confirmed" ? "status" : "alert"}>{messages[mutationState]}</p>}
 {(partnerCreateBlocked || offerCreateBlocked) && <p role="alert">Criação bloqueada por operação não resolvida ou proteção local indisponível. A operação pode ter sido salva; repetir pode criar duplicatas. Solicite resolução segura antes de continuar.</p>}
 {refreshing && <p role="status">Atualizando dados… Alterações temporariamente bloqueadas.</p>}
 {refreshFailed && <p role="alert">Falha ao atualizar dados completos. Dados exibidos são anteriores à falha; valores não salvos preservados. Alterações bloqueadas até atualização bem-sucedida.</p>}
 {(mutationState === "uncertain" || mutationState === "refresh-failed" || refreshFailed || partnerCreateBlocked || offerCreateBlocked) && <div>
  <Button type="button" variant="tertiary" disabled={mutationState === "pending" || Boolean(refreshing) || status === "loading"} onClick={() => { void refreshData(); }}>Atualizar somente a leitura</Button>
  {(mutationState === "uncertain" || partnerCreateBlocked || offerCreateBlocked) && <p>Esta atualização não confirma o resultado anterior nem libera uma operação incerta. Solicite análise ao responsável pelo CMS, informando a ação e o horário aproximado. Não apague as proteções locais nem repita o envio.</p>}
 </div>}
 </div>;
}
