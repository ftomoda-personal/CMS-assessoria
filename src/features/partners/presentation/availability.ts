import { useCmsData } from "../../../app/useCmsData";
import { createContext, useContext } from "react";
/** Explicit opt-in synthetic presentation, never a persisted Partner contract. */
export interface SyntheticPartnerAvailability {
  enabledIds: ReadonlySet<string>;
  isEligible(id: string): boolean;
  disabledIds: ReadonlySet<string>;
  busy: boolean;
  uncertain: boolean;
  message: string;
  setEnabled(id: string, enabled: boolean): Promise<boolean>;
}
export const SyntheticPartnerAvailabilityContext = createContext<SyntheticPartnerAvailability | null>(null);
export const useSyntheticPartnerAvailability = () => useContext(SyntheticPartnerAvailabilityContext);

/** Same approved interactions, with persisted state in the actual application.
 * This hook never cascades Offers or falls back to synthetic transport. */
export function usePartnerAvailability() {
  const synthetic = useSyntheticPartnerAvailability();
  const data = useCmsData();
  const enabledIds = new Set(data.partners.filter(p => p.available === true).map(p => p.id));
  return synthetic ?? {
    enabledIds,
    disabledIds: new Set(data.partners.filter(p => p.available === false).map(p => p.id)),
    isEligible: (id: string) => enabledIds.has(id),
    busy: data.mutationState === "pending",
    uncertain: ["uncertain", "refresh-failed"].includes(data.mutationState),
    message: data.availabilityMessage,
    setEnabled: data.setPartnerAvailable,
  };
}
