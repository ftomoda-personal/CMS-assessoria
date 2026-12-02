import type { StudentRegistrationFields, SyntheticRegistrationOutcome, SyntheticRegistrationSubmit } from "../../src/features/student-registration/form.ts";
export const fictionalStudent: StudentRegistrationFields = { displayName: "Aluno Fictício", email: "aluno@example.invalid" };
/** Deliberately manual completion: no timer, network, storage, token or invitation. */
export function createSyntheticRegistrationDriver() {
  let release: ((outcome: SyntheticRegistrationOutcome) => void) | undefined;
  let calls = 0;
  return {
    submit: (async () => { calls++; return new Promise<SyntheticRegistrationOutcome>(resolve => { release = resolve; }); }) satisfies SyntheticRegistrationSubmit,
    complete(outcome: SyntheticRegistrationOutcome) { release?.(outcome); release = undefined; },
    getCalls: () => calls,
  };
}
