import {useCmsData} from "./useCmsData";
export function CmsReadNotice() {
  const { status } = useCmsData();
  if (status === "ready") return null;
  return <p role={status === "error" || status === "authorization" ? "alert" : "status"}>{status === "loading" ? "Carregando parceiros e ofertas…" : status === "error" ? "Não foi possível carregar os dados completos. Recarregue a página para tentar novamente." : "Acesso aos dados não autorizado."}</p>;
}
