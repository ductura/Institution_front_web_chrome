// The declaration-v2 operations in the shape declaration-attachments reads them (its body is `unknown`), over the
// generated client, without a double cast over the client itself (ARH-G2).
import type { createApi, Input } from "../../../../../../../src/client/api.ts";
import type { SecondCall } from "../../../../../../../src/client/declaration-attachments.ts";

export const secondCall = (call: ReturnType<typeof createApi>): SecondCall =>
  (id, input) => call(id, input as Input<typeof id>);
