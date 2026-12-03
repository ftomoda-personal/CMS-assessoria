import type { UserListItem } from "../../src/features/user-list/list.ts";
/** Separate name parts belong only to explicit fictional fixtures, not parsing. */
export const userListFixtures: readonly UserListItem[] = Array.from({ length: 18 }, (_, index) => {
  const firstName = index === 0 ? "João Pedro" : index === 1 ? "Ana María" : `Pessoa fictícia ${index + 1}`;
  const lastName = index === 0 ? "da Conceição" : index === 1 ? "Silva" : index === 2 ? "SobrenomeExtensoSemEspaços".repeat(6) : "Exemplo";
  return { id: `synthetic-user-${index + 1}`, email: `pessoa${index + 1}@example.invalid`, firstName, lastName,
    displayName: `${firstName} ${lastName}`, role: index % 3 === 0 ? "administrator" : "student",
    status: index % 5 === 0 ? "pending_invitation" : index % 2 === 0 ? "disabled" : "active" };
});
export const userListPageSize = 5; // Fixture configuration: Partners uses5, Offers4; no shared page-size contract.
