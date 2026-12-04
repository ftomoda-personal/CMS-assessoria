export interface MutationSuccessNotice { readonly title: string; readonly description: string; readonly listArrival?: "offers" | "partners" }
/** Presentation only, called after confirmed write AND successful dataset refresh. */
export function mutationSuccessNotice(entity: "offer" | "partner", operation: "create" | "update" | "delete" | "enabled" | "activate"): MutationSuccessNotice {
  const noun = entity === "offer" ? "Oferta" : "Parceiro";
  const titles = { create: "criado", update: "modificado", delete: "excluído", enabled: "atualizado", activate: "ativado" };
  const listArrival = operation === "create" || operation === "update" ? entity === "offer" ? "offers" : "partners" : undefined;
  return { ...(listArrival ? { listArrival } : {}), title: `${noun} ${entity === "offer" ? titles[operation].replace(/o$/, "a") : titles[operation]}`, description: "Operação confirmada e dados atualizados." };
}
