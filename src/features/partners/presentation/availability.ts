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
