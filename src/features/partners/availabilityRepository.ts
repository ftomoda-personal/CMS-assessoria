import type { PartnerAvailabilityReceipt } from "../../lib/supabase/database.types";
import type { ReadClient } from "../../lib/supabase/readDataset";
import { classifyMutationRejection, createMutationLifecycle, isDefinitiveDatabaseRejection, MutationError, parsePersistedUuid } from "../../lib/supabase/mutation.ts";
import type { ConfirmedPersistence, MutationOptions, UncertainMutation } from "../../lib/supabase/mutation";
import type { PersistedPartner } from "./mappers";

type Client = ReadClient & Pick<import("@supabase/supabase-js").SupabaseClient, "rpc">;
export interface ConfirmedPartnerAvailability extends ConfirmedPersistence<PersistedPartner> {
  readonly receipt: PartnerAvailabilityReceipt;
}
export type PartnerAvailabilityResult = ConfirmedPartnerAvailability | UncertainMutation;
const rejections = new WeakSet<MutationError>();
export const isAvailabilityWriteRejected = (value: unknown) => value instanceof MutationError && rejections.has(value);

/** Strict acknowledgment, never a prediction from the currently loaded Offers. */
export function parseAvailabilityReceipt(input: unknown, id: string, available: boolean): PartnerAvailabilityReceipt {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new MutationError("response");
  const r = input as PartnerAvailabilityReceipt;
  if (parsePersistedUuid(r.partner_id).toLowerCase() !== id.toLowerCase() || r.available !== available
    || typeof r.changed !== "boolean"
    || (r.changed ? typeof r.event_id !== "string" || !/^[1-9][0-9]*$/.test(r.event_id) : r.event_id !== null)
    || ![r.deactivated, r.schedules_cancelled, r.unaffected].every(v => Number.isSafeInteger(v) && v >= 0)
    || !Number.isSafeInteger(r.deactivated + r.schedules_cancelled + r.unaffected)
    || ((!r.changed || r.available) && (r.deactivated !== 0 || r.schedules_cancelled !== 0))) throw new MutationError("response");
  // Project only the contract; dependency extras must not leak to presentation.
  return Object.freeze({ partner_id: r.partner_id, available: r.available, changed: r.changed,
    event_id: r.event_id, deactivated: r.deactivated, schedules_cancelled: r.schedules_cancelled, unaffected: r.unaffected });
}

/** Prepared binding only: the new RPC retains revoked API EXECUTE until a
 * separately reviewed authorization/qualification step. Never retries a write. */
export function createPartnerAvailabilityRepository(client: Client) {
  return {
    async setAvailable(id: string, available: boolean, options: MutationOptions = {}): Promise<PartnerAvailabilityResult> {
      const target = parsePersistedUuid(id);
      if (typeof available !== "boolean") throw new MutationError("domain");
      const life = await createMutationLifecycle(client, options);
      let query = client.rpc("set_partner_availability", { p_id: target, p_available: available }).retry(false);
      if (options.signal) query = query.abortSignal(options.signal);
      await life.prepareDispatch();
      await life.verifyBeforeDispatch();
      life.markDispatched();
      let response;
      try { response = await query; }
      catch { return { outcome: "uncertain", id: target, error: life.interruption() }; }
      if (response.error) {
        if (!isDefinitiveDatabaseRejection(response.error.code, response.status)) return { outcome: "uncertain", id: target, error: life.interruption() };
        const error = classifyMutationRejection(response.error.code, response.status);
        rejections.add(error); throw error;
      }
      try {
        if (response.status < 200 || response.status >= 300) throw new MutationError("response");
        const receipt = parseAvailabilityReceipt(response.data, target, available);
        return { outcome: "confirmed", operation: "persist", id: target, receipt,
          refresh: { state: "not-needed" }, cleanup: { state: "not-needed" } };
      } catch { return { outcome: "uncertain", id: target, error: new MutationError("response") }; }
    },
  };
}
export const partnerAvailabilityRepository = {
  async setAvailable(id: string, available: boolean, options: MutationOptions = {}): Promise<PartnerAvailabilityResult> {
    const { supabase } = await import("../../lib/supabase/client.ts");
    return createPartnerAvailabilityRepository(supabase).setAvailable(id, available, options);
  },
};
export function availabilityReceiptMessage(receipt: PartnerAvailabilityReceipt): string {
  if (!receipt.changed) return `Disponibilidade já estava ${receipt.available ? "ativa" : "inativa"}. Nenhuma oferta ou agendamento foi alterado.`;
  return receipt.available
    ? "Parceiro reativado. Ofertas e agendamentos foram preservados, sem reativação ou restauração automática."
    : `${receipt.deactivated} ofertas desativadas; ${receipt.schedules_cancelled} agendamentos cancelados; ${receipt.unaffected} ofertas não afetadas. Histórico preservado.`;
}
