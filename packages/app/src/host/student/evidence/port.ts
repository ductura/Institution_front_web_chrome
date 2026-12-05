// EVID-KLIJENT-PROVJERA-WEB: the three evidence-log reads through the shared client (createApi),
// the server's own operations from the contract excerpt (EVID-KLIJENT-PROVJERA-SRV).
import { createApi } from "../../../../../../src/client/api";
import type { LogCall } from "./log-check";

type Client = ReturnType<typeof createApi>;

const withDay = (day: string | undefined) => (day === undefined ? {} : { day });

export function apiLogCall(client: Client = createApi()): LogCall {
  return async (id, query) => {
    const result =
      id === "evidence.log-keys.get"
        ? await client(id, { params: undefined, query: undefined, body: undefined })
        : id === "evidence.log-inclusion.get"
          ? await client(id, { params: undefined, query: { digest: query?.digest ?? "", ...withDay(query?.day) }, body: undefined })
          : await client(id, { params: undefined, query: { firstSize: query?.firstSize ?? "", ...withDay(query?.day) }, body: undefined });
    return result.ok ? { ok: true, status: result.status, body: result.body } : { ok: false, status: result.status };
  };
}
