import { describe, expect, it } from "vitest";

import { NO_ACCESS, OPERATOR_TOOLS, PAGES, resolve } from "../../../routes";
import { jobIdOf, parseRun, parseTools } from "./contract";
import { JOB_ID, OTHER_JOB_ID, runBody, TOOL_LIST } from "./fixtures";
import { readList, readRun, serverToolsSource } from "./read";

describe("alati: popis", () => {
  it("čita popis i izostavlja alat koji stranica ne poznaje i ponovljeni alat", () => {
    const tools = parseTools({ tools: [...TOOL_LIST.tools, { id: "drop_database", changesState: true, target: "none" }, TOOL_LIST.tools[0]] });
    expect(tools?.map((tool) => tool.id)).toEqual(["connection_check", "restart_stuck_job", "clear_cache"]);
  });

  it("neispravan odgovor je 'nedostupno', nikad prazan popis", () => {
    expect(parseTools({})).toBeNull();
    expect(parseTools({ tools: [{ id: "clear_cache", changesState: "yes", target: "none" }] })).toBeNull();
    expect(readList({ status: 200, body: { tools: "all" } })).toEqual({ kind: "unavailable" });
    expect(readList({ status: 500, body: {} })).toEqual({ kind: "unavailable" });
    expect(readList({ status: 0 })).toEqual({ kind: "unavailable" });
  });

  it("403 je odbijanje, 404 i 501 znače da poslužitelj alate ne nudi", () => {
    expect(readList({ status: 403, body: {} })).toEqual({ kind: "forbidden" });
    expect(readList({ status: 404, body: {} })).toEqual({ kind: "not_offered" });
    expect(readList({ status: 501, body: {} })).toEqual({ kind: "not_offered" });
    expect(readList({ status: 200, body: { tools: [] } })).toEqual({ kind: "ready", tools: [] });
  });

  it("dok ruta nije u izvatku ugovora, stranica ništa ne šalje i kaže da alati nisu ponuđeni", async () => {
    await expect(serverToolsSource.list()).resolves.toEqual({ kind: "not_offered" });
    await expect(serverToolsSource.run("clear_cache", null)).resolves.toEqual({ kind: "refused", reason: "not_offered" });
  });
});

describe("alati: radnja", () => {
  const asked = { toolId: "restart_stuck_job" as const, targetId: JOB_ID };

  it("potvrđena radnja nosi samo oznake i tehnički kod; ime ili adresa iz odgovora ne prolaze", () => {
    const run = parseRun(runBody("restart_stuck_job", JOB_ID, { actorName: "Iva Izmišljena", email: "iva@example.invalid" }), asked);
    expect(run).toEqual({ runId: "run-0001", toolId: "restart_stuck_job", targetId: JOB_ID, outcome: "done", code: null, startedAt: "2026-12-10T08:15:00Z", finishedAt: "2026-12-10T08:15:02Z", logEntryId: "log-7f3a" });
    expect(JSON.stringify(run)).not.toMatch(/Iva|example/);
  });

  it("odgovor o drugom alatu, drugom poslu ili bez upisa u dnevnik nije ova radnja", () => {
    expect(parseRun(runBody("clear_cache", null), asked)).toBeNull();
    expect(parseRun(runBody("restart_stuck_job", OTHER_JOB_ID), asked)).toBeNull();
    expect(parseRun(runBody("restart_stuck_job", JOB_ID, { logEntryId: undefined }), asked)).toBeNull();
    expect(parseRun(runBody("restart_stuck_job", JOB_ID, { outcome: "maybe" }), asked)).toBeNull();
    // Free text in place of a code is refused, so no sentence of the server reaches the page.
    expect(parseRun(runBody("restart_stuck_job", JOB_ID, { code: "Posao je pokrenula Iva" }), asked)).toBeNull();
    expect(parseRun(runBody("restart_stuck_job", JOB_ID, { finishedAt: "jučer" }), asked)).toBeNull();
  });

  it("tuđi posao je nepostojeći (404), a 5xx ili tišina nikad nisu 'izvršeno'", () => {
    expect(readRun({ status: 404, body: {} }, asked)).toEqual({ kind: "refused", reason: "not_found" });
    expect(readRun({ status: 403, body: {} }, asked)).toEqual({ kind: "refused", reason: "forbidden" });
    expect(readRun({ status: 409, body: {} }, asked)).toEqual({ kind: "refused", reason: "busy" });
    expect(readRun({ status: 422, body: {} }, asked)).toEqual({ kind: "refused", reason: "invalid_target" });
    expect(readRun({ status: 500, body: runBody("restart_stuck_job", JOB_ID) }, asked)).toEqual({ kind: "unconfirmed" });
    expect(readRun({ status: 0 }, asked)).toEqual({ kind: "unconfirmed" });
    expect(readRun({ status: 200, body: runBody("restart_stuck_job", JOB_ID) }, asked)).toMatchObject({ kind: "confirmed", run: { logEntryId: "log-7f3a" } });
  });

  it("oznaka posla: samo UUID, bez razmaka i velikih slova; sve ostalo se odbija prije zahtjeva", () => {
    expect(jobIdOf(`  ${JOB_ID.toUpperCase()} `)).toBe(JOB_ID);
    for (const bad of ["", "123", `${JOB_ID}x`, "3f2b9c1e-0a4d-4e7b-9c55", "../../etc", `${JOB_ID};drop`]) expect(jobIdOf(bad)).toBeNull();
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
