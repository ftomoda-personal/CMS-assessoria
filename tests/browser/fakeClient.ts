import { PostgrestClient } from "@supabase/postgrest-js";
const uuid = (n: number) => `10000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
let serial = 10;
const syntheticToken = (userId: string, sessionId: string, serial: number) => `synthetic.${btoa(JSON.stringify({ sub: userId, session_id: sessionId, serial }))}.synthetic`;
let session = { user: { id: uuid(1), email: "admin@synthetic.invalid" }, access_token: syntheticToken(uuid(1), uuid(2), 1), sessionId: uuid(2) } as { user: { id: string; email: string }; access_token: string; sessionId: string } | null;
const listeners = new Set<(event: string, session: unknown) => void>();
export function emitAuth(event: string) { listeners.forEach(callback => callback(event, session)); }
export const lab = { accountRole: 'administrator' as 'administrator' | 'student', accountStatus: 'active' as 'active' | 'pending_invitation' | 'disabled', admin: true, read: "populated", mutation: "confirmed", delayed: false, delayMutations: false, failAfterWrite: false, requests: [] as string[], waiting: [] as (() => void)[], partners: [] as Record<string, unknown>[], offers: [] as Record<string, unknown>[] };
function populate() {
 lab.partners = [{ id: uuid(3), name: "Synthetic Partner", website: "synthetic.invalid", logo_path: null, logo_name: null, ever_associated: true }, { id: uuid(4), name: "Unassociated Partner", website: "synthetic.invalid", logo_path: null, logo_name: null, ever_associated: false }];
 lab.offers = ["draft", "active", "scheduled", "expired", "inactive"].map((status, i) => ({ id: uuid(i + 5), partner_id: uuid(3), title: `Synthetic ${status}`, subtitle: null, description: "Synthetic browser fixture", publication_mode: status === "scheduled" ? "scheduled" : "now", has_coupon: false, coupon: null, has_expiration: false, starts_on: status === "draft" ? null : "2026-10-14", expires_on: null, published_at: status === "draft" ? null : "2026-10-14T12:00:00Z", enabled: status !== "inactive", deleted_at: null, effective_status: status }));
}
populate();
export function control(action: string) {
 if (action === "release") { lab.delayed = false; lab.delayMutations = false; lab.waiting.splice(0).forEach(resolve => resolve()); return; }
 if (action === "refresh" && session) session = { ...session, access_token: syntheticToken(session.user.id, session.sessionId, ++serial) };
 if (action === "replace") session = { user: { id: uuid(++serial), email: "replacement@synthetic.invalid" }, access_token: `synthetic-token-${serial}`, sessionId: uuid(++serial) };
 if (action === "logout") session = null;
 if (action === "login") session = { user: { id: uuid(1), email: "admin@synthetic.invalid" }, access_token: "synthetic-token-login", sessionId: uuid(++serial) };
 if (session) session.access_token = syntheticToken(session.user.id, session.sessionId, serial);
 listeners.forEach(callback => callback(action === "logout" ? "SIGNED_OUT" : action === "refresh" ? "TOKEN_REFRESHED" : "SIGNED_IN", session));
}
const response = (data: unknown, status = 200, count?: number) => new Response(data === undefined ? null : JSON.stringify(data), { status, headers: { "content-type": "application/json", ...(count === undefined ? {} : { "content-range": `0-0/${count}` }) } });
export async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
 const url = new URL(String(input));
 if (url.origin !== "http://127.0.0.1:4179" || !url.pathname.startsWith("/fake-only/")) throw new Error("Unexpected fake request rejected");
 const method = init?.method ?? "GET"; lab.requests.push(`${method} ${url.pathname}`);
 if (lab.delayed || (lab.delayMutations && method !== "GET" && method !== "HEAD")) await new Promise<void>(resolve => lab.waiting.push(resolve));
 if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
 const name = url.pathname.split("/").pop();
 if (name === "cms_admins") return response(lab.admin && session ? { user_id: session.user.id } : null);
 const read = method === "GET" || method === "HEAD";
 if (read) {
  if (lab.read === "failed") return response({ code: "P0000", message: "Synthetic failure" }, 400);
  let rows = lab.read === "empty" ? [] : name === "partners" ? lab.partners : name === "offers" ? lab.offers : null;
  if (!rows) throw new Error("Unexpected read rejected");
  const id = url.searchParams.get("id"); if (id) rows = rows.filter(row => id.startsWith("eq.") ? row.id === id.slice(3) : String(row.id) > id.slice(3));
  const single = String(new Headers(init?.headers).get("accept")).includes("object");
  return response(method === "HEAD" ? undefined : single ? rows[0] ?? null : rows, 200, lab.read === "incomplete" ? rows.length + 1 : rows.length);
 }
 if (!lab.admin || !session) return response({ code: "42501", message: "Synthetic authorization rejection" }, 403);
 if (lab.mutation === "rejected") return response({ code: "23514", message: "Synthetic rejection" }, 400);
 if (lab.mutation === "uncertain") return response({ message: "Synthetic lost acknowledgment" }, 503);
 const body = JSON.parse(String(init?.body ?? "{}"));
 if (name === "partners") {
  if (lab.failAfterWrite) lab.read = "failed";
  const id = url.searchParams.get("id")?.slice(3);
  if (method === "POST") { const row = { id: uuid(++serial), ...body, logo_path: null, logo_name: null, ever_associated: false }; lab.partners.push(row); return response([{ id: row.id }], 201); }
  const row = lab.partners.find(row => row.id === id); if (!row) return response([]);
  if (method === "DELETE") { if (row.ever_associated) return response([], 200); lab.partners = lab.partners.filter(item => item !== row); return response([{ id, logo_path: row.logo_path }]); }
  if (method === "PATCH") { Object.assign(row, body); return response([{ id }]); }
 }
 if (url.pathname.includes("/rpc/")) {
  let row = lab.offers.find(row => row.id === body.p_id);
  if (name === "save_offer") {
   if (!row) { row = { id: uuid(++serial), enabled: true, published_at: null, deleted_at: null }; lab.offers.push(row); }
   for (const field of ["title", "subtitle", "description", "publication_mode", "has_coupon", "coupon", "has_expiration", "starts_on", "expires_on"]) row[field] = body[`p_${field}`];
   if (!row.published_at) row.partner_id = body.p_partner_id;
   if (body.p_publish) { row.published_at = "2026-10-14T12:00:00Z"; row.starts_on ??= "2026-10-14"; }
   row.effective_status = row.published_at ? row.publication_mode === "scheduled" ? "scheduled" : "active" : "draft";
  } else if (row && name === "set_offer_enabled") { row.enabled = body.p_enabled; row.effective_status = body.p_enabled ? row.effective_status === "expired" ? "expired" : "active" : "inactive"; }
  else if (row && name === "activate_scheduled_offer") { row.starts_on = "2026-10-14"; row.effective_status = "active"; }
  else throw new Error("Unexpected RPC rejected");
  if (lab.failAfterWrite) lab.read = "failed";
  return response(row);
 }
 throw new Error("Unexpected write rejected");
}
const rest = new PostgrestClient("http://127.0.0.1:4179/fake-only", { fetch: fakeFetch });
export const supabase = {
 from: rest.from.bind(rest), rpc: rest.rpc.bind(rest),
 auth: {
  onAuthStateChange(callback: (event: string, session: unknown) => void) { listeners.add(callback); return { data: { subscription: { unsubscribe() { listeners.delete(callback); } } } }; },
  async getSession() { return { data: { session }, error: null }; },
  async getClaims() { return { data: { claims: session ? { sub: session.user.id, session_id: session.sessionId } : null }, error: null }; },
  async signOut() { control("logout"); return { error: null }; },
  async signInWithPassword() { control("login"); return { data: { session }, error: null }; },
 },
};
