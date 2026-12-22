import { describe, expect, it } from "vitest";

import { NO_ACCESS, OPERATOR_TOOLS, PAGES, resolve } from "../../../routes";
import { parseRunAnswer, parseTools } from "./contract";
import { list, OLD_RUN, result, run, runAnswer } from "./fixtures";
import { readList, readRun, readTools, RUN_BODY, runTool } from "./read";
import { resultRows, trailRow } from "./view";

describe("alati: katalog i trag", () => {
  it("čita katalog i trag; nezavršeno pokretanje ostaje nezavršeno", () => {
    const data = parseTools(list([run("connection_check"), OLD_RUN]));
    expect(data?.tools.map((tool) => `${tool.tool}:${tool.available}`)).toEqual(["connection_check:true", "cache_clear:true", "stuck_job_restart:false"]);
    expect(data?.runs.map((run) => trailRow(run)).map((row) => row.outcome)).toEqual(["završeno", "nije završeno"]);
    expect(trailRow(data!.runs[0]!).count).toBe("baza koje ne odgovaraju: 1");
    expect(trailRow(data!.runs[1]!).count).toBe("—");
  });

  it("ime ili adresa uz pokretanje ne prolaze; u tragu je samo oznaka računa", () => {
    const data = parseTools(list([run("cache_clear", { actorName: "Iva Ogledna", email: "iva@example.invalid" })]));
    expect(JSON.stringify(data)).not.toMatch(/Iva|example/);
    expect(data?.runs[0]?.actorId).toBe("0b6d6f1e-3c1a-4f7e-9a51-2f4a7d3c9e10");
  });

  it("neispravan odgovor je 'nedostupno', nikad prazna stranica", () => {
    expect(parseTools({ tools: [], runs: [] })).toBeNull();
    expect(parseTools(list([], { tools: [{ tool: "drop_database", kind: "repair", available: true }] }))).toBeNull();
    expect(parseTools(list([run("cache_clear", { actorId: "Iva" })]))).toBeNull();
    expect(parseTools(list([run("cache_clear", { startedAt: "jučer" })]))).toBeNull();
    expect(parseTools(list([], { tools: [...list().tools, list().tools[0]] }))).toBeNull();
    expect(readList({ status: 200, body: { tools: "all" } })).toEqual({ kind: "unavailable" });
    expect(readList({ status: 500, body: {} })).toEqual({ kind: "unavailable" });
    expect(readList({ status: 0 })).toEqual({ kind: "unavailable" });
  });

  it("403 je odbijanje, 404 i 501 znače da poslužitelj alate ne nudi", () => {
    expect(readList({ status: 403, body: {} })).toEqual({ kind: "forbidden" });
    expect(readList({ status: 404, body: {} })).toEqual({ kind: "not_offered" });
    expect(readList({ status: 501, body: {} })).toEqual({ kind: "not_offered" });
    expect(readList({ status: 200, body: list([]) })).toMatchObject({ kind: "ready", data: { runs: [] } });
  });
});

/** A transport that answers every request with `answer` and records it. */
function transport(answer: () => Response | Promise<Response>) {
  const seen: { method: string; path: string; body: unknown }[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    seen.push({ method: init?.method ?? "GET", path: url.pathname, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    return answer();
  }) as typeof fetch;
  return { seen, options: { baseUrl: "http://localhost", fetchImpl } };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refusal = (status: number, code: string) => () => json({ code }, status);

describe("alati: zajednički klijent (/api/v1)", () => {
  it("čita popis s poslužitelja", async () => {
    const { seen, options } = transport(() => json(list()));
    expect(await readTools(options)).toMatchObject({ kind: "ready", data: { runs: [{ runId: OLD_RUN.runId }] } });
    expect(seen).toEqual([{ method: "GET", path: "/api/v1/network-tools", body: undefined }]);
  });

  it("odbijanje, nepostojeća ruta, odgovor izvan ugovora i prekid veze nisu prazan popis", async () => {
    expect(await readTools(transport(refusal(403, "forbidden")).options)).toEqual({ kind: "forbidden" });
    expect(await readTools(transport(refusal(404, "not_found")).options)).toEqual({ kind: "not_offered" });
    expect(await readTools(transport(refusal(503, "unavailable")).options)).toEqual({ kind: "unavailable" });
    expect(await readTools(transport(() => json({ tools: [], runs: [], truncated: false })).options)).toEqual({ kind: "unavailable" });
    expect(await readTools(transport(() => Promise.reject(new TypeError("offline"))).options)).toEqual({ kind: "unavailable" });
  });

  it("pokreće alat potvrdom, a prekid veze ostaje nepotvrđen", async () => {
    const { seen, options } = transport(() => json(runAnswer("cache_clear")));
    expect(await runTool("cache_clear", options)).toMatchObject({ kind: "confirmed", data: { run: { tool: "cache_clear" } } });
    expect(seen).toEqual([{ method: "POST", path: "/api/v1/network-tools/cache_clear/runs", body: { confirm: true } }]);
    expect(await runTool("cache_clear", transport(() => Promise.reject(new TypeError("offline"))).options)).toEqual({ kind: "unconfirmed" });
    expect(await runTool("cache_clear", transport(refusal(503, "unavailable")).options)).toEqual({ kind: "refused", reason: "failed" });
  });
});

describe("alati: pokretanje", () => {
  it("tijelo pokretanja je točno potvrda", () => {
    expect(RUN_BODY).toEqual({ confirm: true });
  });

  it("potvrđeno pokretanje nosi ishod, nalaz alata i oznaku; slobodni tekst ne prolazi", () => {
    const data = parseRunAnswer(runAnswer("connection_check", { note: "Pokrenula Iva" }), "connection_check");
    expect(data?.run.outcome).toBe("completed");
    expect(resultRows(data!.result).map((row) => row.value)).toEqual(["odgovara", "ne odgovara", "nije podešena", "412 ms"]);
    expect(JSON.stringify(data)).not.toMatch(/Iva/);
    expect(resultRows(parseRunAnswer(runAnswer("cache_clear"), "cache_clear")!.result).map((row) => row.value)).toEqual(["ispražnjeno unosa: 4"]);
  });

  it("odgovor o drugom alatu, nezavršeno pokretanje ili nepoznata baza nisu ova radnja", () => {
    expect(parseRunAnswer(runAnswer("cache_clear"), "connection_check")).toBeNull();
    expect(parseRunAnswer({ run: run("connection_check"), result: result("cache_clear") }, "connection_check")).toBeNull();
    expect(parseRunAnswer({ run: run("cache_clear", { outcome: null, finishedAt: null }), result: result("cache_clear") }, "cache_clear")).toBeNull();
    const odd = { ...result("connection_check"), checks: [{ component: "db.internal", state: "ok" }, { component: "logs_database", state: "ok" }, { component: "legal_database", state: "ok" }] };
    expect(parseRunAnswer({ run: run("connection_check"), result: odd }, "connection_check")).toBeNull();
    expect(parseRunAnswer({ run: run("connection_check"), result: { ...result("connection_check"), latencyMs: -1 } }, "connection_check")).toBeNull();
  });

  it("odbijanja po ugovoru, a 5xx bez upisa ili tišina nikad nisu 'izvršeno'", () => {
    expect(readRun({ status: 403, body: {} }, "cache_clear")).toEqual({ kind: "refused", reason: "forbidden" });
    expect(readRun({ status: 404, body: {} }, "cache_clear")).toEqual({ kind: "refused", reason: "not_found" });
    expect(readRun({ status: 409, body: {} }, "stuck_job_restart")).toEqual({ kind: "refused", reason: "not_runnable" });
    expect(readRun({ status: 429, body: {} }, "cache_clear")).toEqual({ kind: "refused", reason: "too_many" });
    expect(readRun({ status: 503, body: {} }, "cache_clear")).toEqual({ kind: "refused", reason: "failed" });
    expect(readRun({ status: 500, body: runAnswer("cache_clear") }, "cache_clear")).toEqual({ kind: "unconfirmed" });
    expect(readRun({ status: 0 }, "cache_clear")).toEqual({ kind: "unconfirmed" });
    expect(readRun({ status: 200, body: runAnswer("cache_clear") }, "cache_clear")).toMatchObject({ kind: "confirmed", data: { run: { outcome: "completed" } } });
  });
});

describe("alati: pristup (Daniel 10. 12.: administrator ustanove ima sve što ima mrežni inženjer)", () => {
  it("otvara se mrežnom inženjeru i administratoru ustanove, nikome drugome", () => {
    expect(resolve(OPERATOR_TOOLS, null, ["network_engineer"])).toMatchObject({ kind: "page", page: { path: OPERATOR_TOOLS } });
    expect(resolve(OPERATOR_TOOLS, "admin", ["institution_admin"])).toMatchObject({ kind: "page", page: { path: OPERATOR_TOOLS } });
    expect(resolve(OPERATOR_TOOLS, "teacher", ["teacher"])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(resolve(OPERATOR_TOOLS, "student", ["student"])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(resolve(OPERATOR_TOOLS, null, [])).toEqual({ kind: "redirect", to: NO_ACCESS });
    expect(PAGES.filter((page) => page.path === OPERATOR_TOOLS)).toHaveLength(1);
  });
});
