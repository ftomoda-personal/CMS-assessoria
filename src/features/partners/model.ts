/** Status presentation uses explicit availability in the integrated application. */
export type PartnerStatus = "active" | "inactive" | "unknown";
export interface Partner {
  readonly id: string;
  /** Persisted availability; absent only in legacy isolated mocks. */
  readonly available?: boolean | null;
  readonly name: string;
  readonly website: string;
  readonly logoUrl?: string;
  /** Blob URLs belong only to this browser session; never production storage. */
  readonly logoKind?: "session-object-url";
  /** Original filename for static/session logo presentation. */
  readonly logoName?: string;
}
