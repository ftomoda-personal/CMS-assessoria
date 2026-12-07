import { useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@ftomoda/spectra-design-system";
import "@ftomoda/spectra-design-system/tokens.css";
import "../../../src/index.css";
import App from "../../../src/app/App";
import { navigate } from "../../../src/app/routes";
import { durableCreateKey } from "../../../src/app/durableCreateGuard";
import { SyntheticPartnerAvailabilityContext } from "../../../src/features/partners/presentation/availability";
import { lab, seed, availabilitySnapshot, subscribeAvailability, setPartnerEnabled, isPartnerEligible, scheduleCancellationHistory } from "./client";
import { control } from "../fakeClient";
import "./fixture.css";
const usePersistentContract = new URLSearchParams(window.location.search).get("availability") === "persistent-contract";
seed();
if (!/^\/(?:offers|partners)(?:\/|$)/.test(window.location.pathname)) window.history.replaceState(null, "", "/offers");
export function Fixture() {
  const availability = useSyncExternalStore(subscribeAvailability, availabilitySnapshot);
  const [log, setLog] = useState("");
  const refresh = () => window.dispatchEvent(new Event("focus"));
  function reset() { window.localStorage.removeItem(durableCreateKey); window.location.assign("/tests/browser/partners-offers/fixture.html"); }
  return <div className="partners-offers-fixture">
    <aside aria-label="Controles da validação sintética"><strong>PRÉVIA INTEGRADA SINTÉTICA — PARTNERS/OFFERS — SEM BACKEND</strong>
      <p>Dados e resultados apenas em memória. Sessão e autoridade fictícias; nenhuma operação real, upload ou convite.</p>
      <div><Button size="sm" onClick={reset}>Reiniciar cenário</Button>
        <Button size="sm" onClick={() => navigate("/partners")}>Revisar parceiros</Button><Button size="sm" onClick={() => navigate("/offers")}>Revisar ofertas</Button>
        <label>Leitura <select aria-label="Leitura sintética" value={lab.read} onChange={event => { lab.read = event.target.value; refresh(); setLog(event.target.value); }}>
          <option value="populated">Preenchida</option><option value="empty">Vazia</option><option value="failed">Falha</option><option value="incomplete">Incompleta</option></select></label>
        <label>Resultado <select aria-label="Resultado sintético" defaultValue="confirmed" onChange={event => { lab.mutation = event.target.value; }}><option value="confirmed">Confirmado</option><option value="rejected">Rejeitado</option><option value="uncertain">Incerto</option></select></label>
        <Button size="sm" onClick={() => { lab.delayMutations = true; }}>Manter processamento</Button>
        <Button size="sm" onClick={() => { control("release"); refresh(); }}>Liberar processamento</Button>
        <Button size="sm" onClick={() => { lab.delayed = true; refresh(); }}>Carregamento</Button>
        <Button size="sm" onClick={() => { lab.failAfterWrite = true; }}>Falhar leitura após escrita sintética</Button>
        <Button size="sm" onClick={() => setLog(JSON.stringify({ requests: lab.requests, cancelledSchedules: scheduleCancellationHistory() }, null, 2))}>Ver registro sintético</Button>
      </div><pre aria-label="Registro da fixture">{log}</pre>
      <p>Incerteza não é resolvida por refresh. Reiniciar abandona só esta simulação e limpa apenas sua chave local de guarda nesta origem isolada.</p>
    </aside>
    {usePersistentContract ? <App /> : <SyntheticPartnerAvailabilityContext.Provider value={{ ...availability, isEligible: isPartnerEligible, setEnabled: setPartnerEnabled }}><App /></SyntheticPartnerAvailabilityContext.Provider>}
  </div>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
