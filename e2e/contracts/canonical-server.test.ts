// Run by Sistem against its own Institution_server checkout, never the web's copied fixtures.
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { createApi, responseMatches, RESPONSES, type ApiOperationId, type Input } from "../../src/client/api";
import legacyVectors from "../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { changeTeacherRole } from "../../packages/app/src/host/institution/reads";
import { readInfrastructure, type InfrastructureRange } from "../../packages/app/src/host/operator/infrastructure/read";
import { readSettings } from "../../packages/app/src/host/operator/settings/read";
import { changesPortFor } from "../../packages/app/src/host/teacher/changes-since-review/port";
import { addTask, markTask, readTasks, type TasksCall } from "../../packages/app/src/host/teacher/mentorships/agreed-tasks";
import { putSetting, readSetting, type Setting } from "../../packages/app/src/host/teacher/work-team/read";
import { readTeam, teamAction, type TeamAction } from "../../packages/app/src/host/student/work-team/read";

type Vector = {
  route: string;
  name: string;
  request: { params?: Record<string, string>; query?: Record<string, string>; body?: unknown };
  response: { status: number; contentType?: string; body?: unknown };
};
const serverDirectory = process.env.STOG_SERVER_DIR;
if (!serverDirectory) throw new Error("STOG_SERVER_DIR must name the Sistem server checkout");
const server = resolve(serverDirectory);
const specification = JSON.parse(readFileSync(join(server, "openapi/v1.json"), "utf8")) as {
  paths: Record<string, Record<string, { operationId: string }>>;
};
const serverRoutes = new Set(Object.values(specification.paths).flatMap((methods) => Object.values(methods).map((op) => op.operationId)));
const vectorDirectory = join(server, "server/contracts/vectors");
const vectors: Vector[] = readdirSync(vectorDirectory).filter((file) => file.endsWith(".json")).flatMap((file) => {
  const source = JSON.parse(readFileSync(join(vectorDirectory, file), "utf8")) as { route: string; vectors: Omit<Vector, "route">[] };
  if (!serverRoutes.has(source.route)) throw new Error(`Vector route missing from server OpenAPI: ${source.route}`);
  return source.vectors.map((vector) => ({ ...vector, route: source.route }));
});
const answers = vectors.filter((v) => RESPONSES.has(v.route) && v.response.status >= 200 && v.response.status < 300
  && v.response.contentType?.startsWith("application/json") && v.response.body !== undefined);

const PORT_ROUTES = [
  "work.changes-since-review.get", "work.changes-since-review-structured.get",
  "settings.catalogue.get", "infrastructure.metrics.get", "institution.role-revocation.post",
  "work.consultation-tasks.get", "work.consultation-tasks.post", "work.consultation-task-mark.post",
  "institution.assignment-team-setting.get", "institution.assignment-team-setting.put",
  "student.work-team.get", "student.work-team.post",
] as const;
const utf8Bytes = (body: unknown) => new TextEncoder().encode(JSON.stringify(body)).byteLength;
const optionsFor = (v: Vector) => ({
  baseUrl: "https://contract.example.invalid",
  fetchImpl: (async (input) => {
    // The settings page reads two levels too. Their independent refusal must not hide a valid catalogue.
    if (v.route === "settings.catalogue.get" && !String(input).includes("/settings/catalogue")) {
      return Response.json({ error: "not_found" }, { status: 404 });
    }
    return Response.json(v.response.body, { status: v.response.status });
  }) as typeof fetch,
});

async function expectPortReads(v: Vector): Promise<void> {
  const options = optionsFor(v);
  const call = createApi(options);
  const params = v.request.params ?? {};
  switch (v.route) {
    case "work.changes-since-review.get":
    case "work.changes-since-review-structured.get": {
      const port = changesPortFor(() => call, undefined, { structured: v.route.includes("structured") });
      expect(await port.read(params.documentId!)).toEqual({ kind: "ready", snapshot: v.response.body });
      break;
    }
    case "settings.catalogue.get":
      expect(await readSettings(options)).toMatchObject({ kind: "ready", data: { catalogue: v.response.body } });
      break;
    case "infrastructure.metrics.get":
      expect(await readInfrastructure((v.request.query?.range ?? (v.response.body as { range: InfrastructureRange }).range) as InfrastructureRange, options))
        .toEqual({ kind: "ready", data: v.response.body });
      break;
    case "institution.role-revocation.post":
      expect(await changeTeacherRole("revoke", params.teacherId!, options)).toEqual({
        kind: (v.response.body as { revoked: boolean }).revoked ? "revoked" : "notConfirmed",
        ...("pendingTransfer" in (v.response.body as object) ? { pendingTransfer: (v.response.body as { pendingTransfer: unknown }).pendingTransfer } : {}),
      });
      break;
    case "work.consultation-tasks.get":
      expect(await readTasks(call as unknown as TasksCall, params.documentId!)).toEqual({ kind: "read", tasks: (v.response.body as { tasks: unknown }).tasks });
      break;
    case "work.consultation-tasks.post":
      expect(await addTask(call as unknown as TasksCall, params.documentId!, params.recordId!, (v.request.body as { text: string }).text))
        .toEqual({ kind: "saved", task: v.response.body });
      break;
    case "work.consultation-task-mark.post":
      expect(await markTask(call as unknown as TasksCall, params.documentId!, params.taskId!, (v.request.body as { done: boolean }).done))
        .toEqual({ kind: "saved", task: v.response.body });
      break;
    case "institution.assignment-team-setting.get":
      expect(await readSetting(call, params.assignmentId!)).toEqual({ kind: "ok", value: v.response.body });
      break;
    case "institution.assignment-team-setting.put":
      expect(await putSetting(call, params.assignmentId!, v.request.body as Setting)).toEqual({ kind: "done", value: v.response.body });
      break;
    case "student.work-team.get":
      expect(await readTeam(call, params.assignmentId!)).toEqual({ kind: "ok", view: v.response.body });
      break;
    case "student.work-team.post":
      expect(await teamAction(call, params.assignmentId!, v.request.body as TeamAction)).toEqual({ kind: "done", view: v.response.body });
      break;
    default: throw new Error(`No application port registered for ${v.route}`);
  }
}

describe("canonical server responses through the web contract reader", () => {
  it("has independent success vectors for every repaired application port", () => {
    expect(answers.length).toBeGreaterThan(0);
    for (const route of RESPONSES.keys()) expect(serverRoutes.has(route), `${route} missing from the server`).toBe(true);
    for (const route of PORT_ROUTES) expect(answers.some((v) => v.route === route), route).toBe(true);
  });
  for (const v of answers) {
    it(`${v.route} / ${v.name}`, () => {
      expect(responseMatches(v.route, v.response.status, v.response.body, utf8Bytes(v.response.body))).toBe(true);
    });
  }
});

describe("previously accepted responses remain readable", () => {
  for (const v of (legacyVectors as Vector[]).filter((vector) => (PORT_ROUTES as readonly string[]).includes(vector.route)
    && vector.response.status >= 200 && vector.response.status < 300)) {
    it(`${v.route} / ${v.name}: legacy server response`, async () => {
      await expectPortReads(v);
    });
  }
});

// Classes of malformed new metadata: invalid enum/date/identifier, negative measure, wrong type,
// and unknown nested fields. Every path must exist in a canonical vector; a missing fixture fails.
const INVALID_METADATA: readonly [string, readonly (string | number)[], unknown][] = [
  ["work.changes-since-review.get", ["reviewedAt"], true],
  ["work.changes-since-review-structured.get", ["blocks", 0, "blockId"], "invalid-uuid"],
  ["settings.catalogue.get", ["keys", 0, "group"], "wrong group"],
  ["infrastructure.metrics.get", ["host", "diskUsedBytes"], -1],
  ["infrastructure.metrics.get", ["servers", 0, "cpuBusyPercent"], 101],
  ["infrastructure.metrics.get", ["series", 0, "networkSentBytesPerSecond"], "1"],
  ["institution.role-revocation.post", ["pendingTransfer", "mentorships", 0, "workType"], "unknown"],
  ["institution.role-revocation.post", ["pendingTransfer", "courses", 0, "uncontractedField"], true],
  ["work.consultation-tasks.get", ["tasks", 0, "kind"], "unknown"],
  ["work.consultation-tasks.post", ["dueOn"], "not-a-date"],
  ["work.consultation-task-mark.post", ["kind"], 1],
  ["institution.assignment-team-setting.get", ["documentMode"], null],
  ["institution.assignment-team-setting.put", ["documentMode"], "unknown"],
  ["student.work-team.get", ["documentNotice"], "members_cannot_see_changes"],
  ["student.work-team.post", ["documentMode"], false],
  ["work.teacher-notes.get", ["notes", 0, "paragraphId"], "invalid-uuid"],
  ["work.teacher-notes.get", ["notes", 0, "threadId"], 123],
];

function parentAt(body: unknown, path: readonly (string | number)[]): Record<string | number, unknown> | null {
  let node = body;
  for (const key of path.slice(0, -1)) {
    if (node === null || typeof node !== "object") return null;
    node = (node as Record<string | number, unknown>)[key];
  }
  return node !== null && typeof node === "object" ? node as Record<string | number, unknown> : null;
}

describe("new optional metadata does not open the response schema", () => {
  for (const [route, path, value] of INVALID_METADATA) {
    it(`${route}: refuses malformed ${path.join(".")}`, () => {
      const source = answers.find((vector) => vector.route === route && parentAt(vector.response.body, path) !== null);
      expect(source, `No canonical vector for ${route} ${path.join(".")}`).toBeDefined();
      const body: unknown = structuredClone(source!.response.body);
      parentAt(body, path)![path.at(-1)!] = value;
      expect(responseMatches(route, source!.response.status, body, utf8Bytes(body))).toBe(false);
    });
  }
});

describe("canonical responses reach the actual application ports", () => {
  it("a team action accepts the shared-document state returned by the same server store as GET", async () => {
    // Institution_server createWorkTeamStore.studentAction returns studentState, just like studentTeam.
    const shared = answers.find((v) => v.route === "student.work-team.get" && v.name === "member-shared-document");
    const action = answers.find((v) => v.route === "student.work-team.post" && (v.request.body as { action?: string }).action === "create");
    expect(shared).toBeDefined(); expect(action).toBeDefined();
    await expectPortReads({ ...action!, response: shared!.response });
  });
  for (const v of answers.filter((vector) => (PORT_ROUTES as readonly string[]).includes(vector.route))) {
    it(`${v.route} / ${v.name}: accepted by createApi and its caller`, async () => {
      const input = { params: v.request.params, query: v.request.query, body: v.request.body } as Input<ApiOperationId>;
      const answer = await createApi(optionsFor(v))(v.route as ApiOperationId, input);
      expect(answer).toMatchObject({ ok: true, status: v.response.status, body: v.response.body });
      await expectPortReads(v);
    });
    it(`${v.route} / ${v.name}: rejects an uncontracted response field`, () => {
      const changed = { ...(v.response.body as object), uncontractedField: true };
      expect(responseMatches(v.route, v.response.status, changed, utf8Bytes(changed))).toBe(false);
    });
  }
});
