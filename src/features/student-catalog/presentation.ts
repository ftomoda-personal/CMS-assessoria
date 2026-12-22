import { isStudentOfferEligible } from "../accounts/domain.ts";
import type { AccountRow } from "../accounts/domain.ts";
import type { PersistedOffer } from "../offers/mappers.ts";

/** Minimal presentation input; no administrative fields, client or transport. */
export type CatalogOffer = Pick<PersistedOffer,
  "id" | "title" | "subtitle" | "description" | "status" | "publishedAt"> & {
  readonly partnerName: string;
  readonly coupon?: string;
  readonly destinationUrl?: string;
  readonly partnerLogoUrl?: string;
};
export type StudentCatalogState =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | { readonly kind: "unavailable" }
  | { readonly kind: "ready"; readonly offers: readonly CatalogOffer[] };

/** Presentation eligibility only. Arguments do not authenticate anyone. A future
 * server reader must authorize current account and return only safe eligible data.
 * No dates are calculated here; status is an explicit server/fixture observation.
 * Identity is used only for account eligibility, never to segment the offer set.
 */
export function presentStudentCatalog(
  userId: string | null,
  account: AccountRow | null,
  offers: readonly CatalogOffer[],
): StudentCatalogState {
  if (!isStudentOfferEligible(userId, account, "active")) return { kind: "unavailable" };
  return { kind: "ready", offers: offers.filter(offer =>
    offer.status === "active" && typeof offer.publishedAt === "string" && offer.publishedAt.trim().length > 0) };
}
