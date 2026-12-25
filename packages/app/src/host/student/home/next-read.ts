// IDE-F3-WEB-POCETNA-SLJEDECE (idea 19): the read that decides, besides the works, which task the home opens on: the
// teacher's returns for revision. Null when it does not answer; nextStep then claims no revision.
import { createApi } from "../../../../../../src/client/api";
import { readReturnsByAssignment, type RevisionCall } from "../submission/revision/contract";
import type { ReturnedWork } from "./model";

export async function readReturns(call: RevisionCall = createApi()): Promise<ReadonlyMap<string, ReturnedWork> | null> {
  return readReturnsByAssignment(call);
}
