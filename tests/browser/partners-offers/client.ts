import { PostgrestClient } from "@supabase/postgrest-js";
import { fakeFetch, lab, supabase as original, control } from "../fakeClient.ts";
export { lab };
let receiptSequence = 0;
let clock: () => Date = () => new Date();
export function setReviewClock(next: () => Date) { clock = next; }
export function reviewToday() {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(clock());
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join("-");
}
interface CancelledSchedule {
  readonly cancelledAt: string;
  readonly before: Readonly<Record<string, unknown>>;
}
let cancelledSchedules: readonly CancelledSchedule[] = Object.freeze([]);
/** Synthetic audit only: previous dates/publication/association remain inspectable. */
export const scheduleCancellationHistory = () => cancelledSchedules;
let availability = { enabledIds: new Set<string>(), disabledIds: new Set<string>(), busy: false, uncertain: false, message: "" };
const listeners = new Set<() => void>();
const update = (patch: Partial<typeof availability>) => { availability = { ...availability, ...patch }; listeners.forEach(notify => notify()); };
export const isPartnerEligible = (id: string) => lab.partners.some(partner => partner.id === id) && availability.enabledIds.has(id) && !availability.disabledIds.has(id);
export const availabilitySnapshot = () => availability;
export const subscribeAvailability = (notify: () => void) => { listeners.add(notify); return () => { listeners.delete(notify); }; };
export async function setPartnerEnabled(id: string, enabled: boolean): Promise<boolean> {
  if (availability.busy || availability.uncertain) return false;
  update({ busy: true, message: "Processando disponibilidade sintética…" });
  try {
    if (lab.delayed || lab.delayMutations) await new Promise<void>(resolve => lab.waiting.push(resolve));
    if (lab.mutation !== "confirmed" || lab.failAfterWrite) {
      update({ uncertain: lab.mutation === "uncertain", message: lab.mutation === "uncertain" ? "Resultado incerto: não repita a operação. Nenhum sucesso é afirmado." : "Simulação rejeitada, sem alteração parcial aplicada." }); return false;
    }
    if (!lab.partners.some(partner => partner.id === id)) return false;
    const enabledIds = new Set(availability.enabledIds);
    if (enabled) enabledIds.add(id); else enabledIds.delete(id);
    const disabledIds = new Set(availability.disabledIds);
    if (enabled) disabledIds.delete(id); else disabledIds.add(id);
    // Build the whole next snapshot first; commit synchronously as one fixture operation.
    const cancellations: CancelledSchedule[] = [];
    const offers = enabled ? lab.offers : lab.offers.map(offer => {
      if (offer.partner_id !== id) return offer;
      if (offer.effective_status === "active") return { ...offer, enabled: false, effective_status: "inactive" };
      if (offer.effective_status !== "scheduled") return offer;
      cancellations.push(Object.freeze({ cancelledAt: clock().toISOString(), before: Object.freeze({ ...offer }) }));
      // Current draft has no live schedule/publication. The original survives in the audit above.
      return { ...offer, effective_status: "draft", published_at: null, starts_on: null, publication_mode: "now", enabled: true };
    });
    const history = Object.freeze([...cancelledSchedules, ...cancellations]);
    lab.offers = offers;
    cancelledSchedules = history;
    update({ enabledIds, disabledIds, message: enabled ? "Parceiro reativado na simulação. Ofertas não foram reativadas automaticamente; agendamentos cancelados e rascunhos não foram publicados." : "Parceiro e ofertas ativas desabilitados de forma consistente na simulação. Agendamentos cancelados; ofertas agendadas retornaram ao rascunho." });
    return true;
  } finally { update({ busy: false }); }
}
export const id = (n: number) => `10000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
export function seed() {
  cancelledSchedules = Object.freeze([]);
  update({ enabledIds: new Set([id(3)]), disabledIds: new Set(), busy: false, uncertain: false, message: "" });
  control("release"); lab.read = "populated"; lab.mutation = "confirmed"; lab.failAfterWrite = false;
  lab.admin = true; lab.accountRole = "administrator"; lab.accountStatus = "active"; lab.requests.length = 0;
  lab.partners = [
    { id: id(3), name: "Parceiro Aurora Sintético", website: "aurora.example.invalid", logo_path: null, logo_name: null, ever_associated: true },
    { id: id(4), name: "Parceiro Livre Sintético", website: "livre.example.invalid", logo_path: null, logo_name: null, ever_associated: false },
    { id: id(2), name: "Parceiro Histórico Sintético", website: "historico.example.invalid", logo_path: null, logo_name: null, ever_associated: true },
  ];
  // Statuses are explicit stimuli, not a client reimplementation of SQL date rules.
  lab.offers = ["draft", "active", "scheduled", "expired", "inactive", "draft"].map((status, i) => ({ id: id(5 + i), partner_id: status === "draft" && i === 5 ? null : id(3), title: `Oferta sintética ${status} ${i + 1}`, subtitle: null, description: "Descrição exclusivamente fictícia para revisão integrada.", publication_mode: status === "scheduled" ? "scheduled" : "now", has_coupon: false, coupon: null, has_expiration: status === "expired", starts_on: status === "draft" ? null : status === "scheduled" ? "2026-12-20" : "2026-10-01", expires_on: status === "expired" ? "2026-10-13" : null, published_at: status === "draft" ? null : "2026-10-01T12:00:00Z", enabled: status !== "inactive", deleted_at: null, effective_status: status }));
  const template = lab.offers[5];
  lab.offers.push(...Array.from({ length: 10 }, (_, i) => ({ ...template, id: id(101 + i), title: `Rascunho sintético adicional ${i + 1}` })));
}
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
/** This fetch function never invokes network fetch. Only fixture arrays are mutated. */
export async function integratedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  if (url.origin !== "http://127.0.0.1:4179" || !url.pathname.startsWith("/fake-only/")) throw new Error("Synthetic transport denied");
  // Explicit fixture projection of the same persistent column contract.
  // The approved simulation remains isolated, never an operational fallback.
  for (const partner of lab.partners) partner.available = isPartnerEligible(String(partner.id));
  const method = init?.method ?? "GET";
  const body = method === "GET" || method === "HEAD" ? {} : JSON.parse(String(init?.body ?? "{}"));
  if (method !== "GET" && method !== "HEAD" && (lab.delayed || lab.delayMutations)) await new Promise<void>(resolve => lab.waiting.push(resolve));
  if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  if (url.pathname.endsWith("/rpc/set_partner_availability")) {
    const partner = lab.partners.find(row => row.id === body.p_id);
    if (!partner || typeof body.p_available !== "boolean") return response({ code: "23514" }, 400);
    const changed = isPartnerEligible(String(body.p_id)) !== body.p_available;
    const before = structuredClone(lab.offers.filter(row => row.partner_id === body.p_id));
    const confirmed = await setPartnerEnabled(String(body.p_id), body.p_available);
    if (!confirmed) return response({ code: lab.mutation === "rejected" ? "23514" : "XX000" }, lab.mutation === "rejected" ? 400 : 503);
    partner.available = body.p_available;
    const deactivated = changed && !body.p_available ? before.filter(row => row.effective_status === "active").length : 0;
    const cancelled = changed && !body.p_available ? before.filter(row => row.effective_status === "scheduled").length : 0;
    return response({ partner_id: body.p_id, available: body.p_available, changed,
      event_id: changed ? String(++receiptSequence) : null, deactivated, schedules_cancelled: cancelled,
      unaffected: before.length - deactivated - cancelled });
  }
  const target = lab.offers.find(offer => offer.id === body.p_id);
  const previousPublication = target?.published_at;
  if ((url.pathname.endsWith("/rpc/save_offer") && (body.p_publish || (!target && body.p_partner_id) || (target && !target.published_at && body.p_partner_id !== target.partner_id)) && !isPartnerEligible(String(target?.published_at ? target.partner_id : body.p_partner_id)))
    || (url.pathname.endsWith("/rpc/activate_scheduled_offer") || (url.pathname.endsWith("/rpc/set_offer_enabled") && body.p_enabled)) && !isPartnerEligible(String(target?.partner_id))) return response({ code: "23514", message: "Synthetic disabled partner" }, 400);
  // Reject stale activation/enabling commands even after the Partner is reactivated.
  if ((url.pathname.endsWith("/rpc/activate_scheduled_offer") && target?.effective_status !== "scheduled")
    || (url.pathname.endsWith("/rpc/set_offer_enabled") && !target?.published_at)) return response({ code: "23514", message: "Synthetic publication state rejected" }, 400);
  if (url.pathname.endsWith("/rpc/soft_delete_offer") && lab.mutation === "confirmed") {
    lab.requests.push(`${method} ${url.pathname}`);
    if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    if (!lab.admin || !(await original.auth.getSession()).data.session) return response({ code: "42501", message: "Synthetic denied" }, 403);
    const body = JSON.parse(String(init?.body ?? "{}")); const row = lab.offers.find(item => item.id === body.p_id);
    if (!row) return response({ code: "P0001", message: "Unknown Offer" }, 400);
    if (row.effective_status === "active") return response({ code: "23514", message: "Synthetic active deletion rejected" }, 400);
    // Represents the visible read projection after soft deletion; historical association remains.
    lab.offers = lab.offers.filter(item => item !== row);
    if (lab.failAfterWrite) lab.read = "failed";
    return response(null);
  }
  if (method === "GET" || method === "HEAD") {
    // Existing repositories request id order for coherent keyset reads.
    lab.partners.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    lab.offers.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }
  // The wait and eligibility check above share the same dispatch boundary.
  const delayed = lab.delayed, delayMutations = lab.delayMutations;
  let pending: Promise<Response>;
  try {
    if (method !== "GET" && method !== "HEAD") { lab.delayed = false; lab.delayMutations = false; }
    pending = fakeFetch(input, init);
  } finally { lab.delayed = delayed; lab.delayMutations = delayMutations; }
  const result = await pending;
  if (url.pathname.endsWith("/rpc/save_offer") && result.ok) {
    const row = await result.clone().json();
    const partner = lab.partners.find(item => item.id === row.partner_id);
    if (partner) partner.ever_associated = true;
    const stored = lab.offers.find(offer => offer.id === row.id)!;
    if (body.p_publish && !previousPublication) {
      stored.published_at = clock().toISOString();
      if (stored.publication_mode === "now") stored.starts_on = reviewToday();
    }
    if (!stored.enabled || !isPartnerEligible(String(stored.partner_id)) && stored.effective_status === "active") stored.effective_status = "inactive";
    return response(stored, result.status);
  }
  if (url.pathname.endsWith("/rpc/activate_scheduled_offer") && result.ok && target) { target.starts_on = reviewToday(); return response(target, result.status); }
  return result;
}
const rest = new PostgrestClient("http://127.0.0.1:4179/fake-only", { fetch: integratedFetch });
export const supabase = { ...original, from: rest.from.bind(rest), rpc: rest.rpc.bind(rest) };
