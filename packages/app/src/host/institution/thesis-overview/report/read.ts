import { createApi, SERVER_PREFIX, browserTransport, type ApiOptions } from "@/client/api";

import { parseReport, queryOf, type Report } from "./model";

const READ = "institution.thesis-report.get";

export type ReportRead = { kind: "ready"; report: Report } | { kind: "signedOut" | "denied" | "unavailable" };

/** The report of one academic year (or of all). A 503, a wrong shape or a failed read gives no report at all, never a part of one. */
export async function readReport(year: string, options?: ApiOptions): Promise<ReportRead> {
  try {
    const answer = await createApi(options)(READ, { params: undefined, query: queryOf(year), body: undefined });
    if (answer.ok) {
      const report = parseReport(answer.body);
      return report === null ? { kind: "unavailable" } : { kind: "ready", report };
    }
    if (answer.status === 401) return { kind: "signedOut" };
    if (answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}

export type CsvRead =
  | { kind: "ready"; bytes: Uint8Array<ArrayBuffer>; fileName: string }
  | { kind: "signedOut" | "denied" | "unavailable" };

export const CSV_PATH = `${SERVER_PREFIX}institution/thesis-overview/report/csv`;

/** The download name: fixed, with the year when one is chosen ("/" is not allowed in a file name). */
export const csvFileName = (year: string): string => (year === "" ? "izvjesce-za-dekanat.csv" : `izvjesce-za-dekanat-${year.replace("/", "-")}.csv`);

/** The server's own CSV of the same filter (the generated client keeps no body for a file answer, so this is one GET). Only a 200 of text/csv with bytes is a file. */
export async function readReportCsv(year: string, transport: typeof browserTransport = browserTransport, signal?: AbortSignal, origin: string = globalThis.location?.origin ?? "http://localhost"): Promise<CsvRead> {
  try {
    const url = new URL(CSV_PATH, origin);
    for (const [key, value] of Object.entries(queryOf(year))) url.searchParams.set(key, value);
    const response = await transport(url, { method: "GET", credentials: "same-origin", cache: "no-store", redirect: "error", signal });
    if (response.status === 401) return { kind: "signedOut" };
    if (response.status === 403) return { kind: "denied" };
    if (response.status !== 200) return { kind: "unavailable" };
    if (!(response.headers.get("content-type") ?? "").toLowerCase().startsWith("text/csv")) return { kind: "unavailable" };
    const bytes = new Uint8Array(await response.arrayBuffer());
    return bytes.byteLength === 0 ? { kind: "unavailable" } : { kind: "ready", bytes, fileName: csvFileName(year) };
  } catch {
    return { kind: "unavailable" };
  }
}
