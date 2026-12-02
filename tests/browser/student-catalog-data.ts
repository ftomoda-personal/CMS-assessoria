import type { AccountRow } from "../../src/features/accounts/domain.ts";
import type { CatalogOffer } from "../../src/features/student-catalog/presentation.ts";

/** Fictional local records only. No session, token or Auth simulation. */
export const studentA: AccountRow = { user_id: "synthetic-student-a", role: "student", status: "active", display_name: "Aluno fictício A", created_at: "2026-12-01", updated_at: "2026-12-01" };
export const studentB: AccountRow = { ...studentA, user_id: "synthetic-student-b", display_name: "Aluno fictício B" };
const base: CatalogOffer = { id: "synthetic-offer-1", title: "Mais conforto na sua próxima corrida", subtitle: "Condições especiais em acessórios esportivos", description: "Uma oferta fictícia para conhecer produtos que acompanham seus treinos.\nConsulte as condições apresentadas pelo parceiro.", partnerName: "Parceiro Horizonte — fictício", status: "active", publishedAt: "2026-12-01T12:00:00Z" };
export const catalogOffers: readonly CatalogOffer[] = [
  base,
  { ...base, id: "synthetic-offer-2", title: "Cuide da sua recuperação", subtitle: undefined, description: "Uma pausa para recuperar as energias após o treino.", partnerName: "Espaço Movimento — fictício" },
  { ...base, id: "synthetic-offer-3", title: "Uma oferta com título longo para acompanhar diferentes ritmos, objetivos e momentos da sua rotina esportiva", description: "Conteúdo fictício extenso. ".repeat(18) + "\n" + "ConteúdoSemEspaços".repeat(18), partnerName: "Parceiro com nome extenso para revisão de quebra de linha — fictício" },
  ...(["draft", "scheduled", "expired", "inactive"] as const).map(status => ({ ...base, id: `synthetic-${status}`, title: `Não exibir: ${status}`, status })),
  { ...base, id: "synthetic-unpublished", title: "Não exibir: sem publicação", publishedAt: undefined },
];
