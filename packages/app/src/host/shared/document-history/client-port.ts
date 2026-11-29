// The real port of the document history (F4-PM2-R14; M8.13): work.imports.get through the generated
// client, shaped for this module. It only reads. The route lists every import the server prepared;
// only the confirmed ones are history (a pending or expired one never entered the document). The
// route gives the file name and the format as the file's claim, nothing more, so no other claim
// line is invented. The fake port stays for the tests.
import { createApi } from "../../../../../../src/client/api.ts";
import type { DocumentHistoryPort, HistoryRead, ImportRecord } from "./model";

type Call = ReturnType<typeof createApi>;

export function clientDocumentHistoryPort(call: Call = createApi()): DocumentHistoryPort {
  return {
    async read(workId): Promise<HistoryRead> {
      try {
        const result = await call("work.imports.get", { params: { documentId: workId }, query: undefined, body: undefined });
        if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
        const imports: ImportRecord[] = [];
        for (const item of result.body.imports) {
          if (item.state !== "confirmed" || item.confirmedAt === null) continue;
          imports.push({
            id: item.importId,
            importedAt: item.confirmedAt,
            source: item.fileFormat,
            claims: item.fileName === null ? {} : { fileName: item.fileName },
          });
        }
        return { kind: "ready", imports };
      } catch {
        return { kind: "unavailable" };
      }
    },
  };
}
