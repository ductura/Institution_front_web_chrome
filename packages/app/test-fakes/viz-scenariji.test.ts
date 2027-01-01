import { describe, expect, it } from "vitest";

import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { verifyDocumentSnapshotV4 } from "../../editor-core/src/document/document/snapshot";
import { generatedServer } from "../e2e/viz/server";
import { DOKUMENT_T1 } from "./viz-predaja";
import { NIJE_PRENOSIVO } from "./viz-prototip";
import { FIKSNI_DATUM, imeScenarija, SCENARIJI, T1, type Answer } from "./viz-scenariji";

const body = (r: unknown) => JSON.parse((r as Answer).body ?? "null") as Record<string, any>;

describe("VIZ scenarios of the fake server", () => {
  it("names: puno is the default, an unknown name fails loudly", () => {
    expect(imeScenarija(undefined)).toBe("puno");
    expect(imeScenarija("")).toBe("puno");
    for (const s of SCENARIJI) expect(imeScenarija(s)).toBe(s);
    expect(() => imeScenarija("nepoznat")).toThrow(/VIZ_SCENARIJ/);
  });

  it("OPER-PREKIDAC: every scenario's app runs, so the entry screen leaves every screen", () => {
    for (const scenarij of SCENARIJI) {
      // One server per scenario: the role is only an argument of answer(), and each build parses the whole contract.
      const server = generatedServer(scenarij);
      for (const role of [null, "student", "network_engineer", "operator"] as const) {
        const r = server.answer(role, "GET", "/api/v1/app-state");
        expect(r, `${scenarij} ${role}`).not.toBe("hang");
        expect((r as Answer).status, `${scenarij} ${role}`).toBe(200);
        expect(body(r), `${scenarij} ${role}`).toMatchObject({ state: "running" });
      }
    }
  });

  it("the date is fixed to the prototype's today, 5. 11. 2026.", () => {
    expect(new Date(FIKSNI_DATUM).toISOString()).toBe("2026-11-05T22:59:00.000Z");
  });

  it("puno: Kolegij A, B and C with the prototype's tasks and states, no error on any contract read", () => {
    const s = generatedServer("puno");
    const a = body(s.answer("student", "GET", "/api/v1/student/assignments"));
    expect(a.courses.map((c: { name: string }) => c.name)).toEqual(["Kolegij A", "Kolegij B", "Kolegij C"]);
    expect(a.courses[0].assignments[0]).toMatchObject({ id: T1, title: "Lokalni mediji i izborna kampanja", dueAt: "2026-11-08T22:59:00.000Z" });
    expect(a.courses[1].assignments[0].noticeFirst).toBe(true);
    const w = body(s.answer("student", "GET", "/api/v1/student/assignment-work"));
    expect(w.assignments.map((x: { workState: string }) => x.workState)).toEqual(["in_progress", "not_started", "submitted"]);
    expect(body(s.answer("student", "GET", "/api/v1/me")).displayName).toBe("Student A");
    // The student's submission and the teacher's overview answer from the contract's own vectors.
    for (const path of [`/api/v1/student/assignments/${T1}/submission`, `/api/v1/teacher/assignments/${T1}/overview`, "/api/v1/institution/origin-thresholds-v2"]) {
      const r = s.answer("teacher", "GET", path) as Answer;
      expect(r.status).toBe(200);
    }
  });

  it("prazno: the lists are empty, and still no error", () => {
    const s = generatedServer("prazno");
    expect(body(s.answer("student", "GET", "/api/v1/student/assignments")).courses).toEqual([]);
    expect(body(s.answer("teacher", "GET", "/api/v1/teacher/courses")).courses).toEqual([]);
    expect((s.answer("student", "GET", "/api/v1/student/assignments") as Answer).status).toBe(200);
  });

  it("ucitavanje hangs data reads, greska fails them, both still answer the session", () => {
    for (const name of ["ucitavanje", "greska"] as const) {
      expect((generatedServer(name).answer("student", "GET", "/api/v1/me") as Answer).status).toBe(200);
    }
    expect(generatedServer("ucitavanje").answer("student", "GET", "/api/v1/student/assignments")).toBe("hang");
    expect((generatedServer("greska").answer("student", "GET", "/api/v1/student/assignments") as Answer).status).toBe(503);
  });

  it("dugi-tekst: long names and titles with č ć đ š ž", () => {
    const a = body(generatedServer("dugi-tekst").answer("student", "GET", "/api/v1/student/assignments"));
    const title: string = a.courses[0].assignments[0].title;
    expect(title.length).toBeGreaterThan(100);
    for (const ch of "čćđšž") expect(title).toContain(ch);
  });

  it("signed out: 401, a request outside the contract: 404", () => {
    const s = generatedServer("puno");
    expect((s.answer(null, "GET", "/api/v1/me") as Answer).status).toBe(401);
    expect((s.answer("student", "GET", "/api/v1/nema-te-rute") as Answer).status).toBe(404);
  });
});

describe("prototip: the work of the editor prototype", () => {
  const open = (s = generatedServer("prototip")) => body(s.answer("student", "POST", "/api/v1/evidence/open", JSON.stringify({ assignmentId: T1 })));

  it("opens a verified v4 text work with the title and the chapters of the prototype", async () => {
    const opened = open();
    expect(opened).toMatchObject({ documentId: DOKUMENT_T1, workSchemaVersion: 4, workKind: "text", revisionZeroHash: REVISION_ZERO_V4_SHA256 });
    expect(opened.schemaVersion).toBeUndefined();
    const snapshot = await verifyDocumentSnapshotV4(new Uint8Array(Buffer.from(opened.document, "base64")));
    expect(snapshot.ok).toBe(true);
    if (!snapshot.ok) return;
    expect(snapshot.sha256).toBe(opened.documentHash);
    const headings = snapshot.document.nodes.flatMap((n) => (n.type === "heading" ? [[n.level, n.children.map((c) => (c.type === "text" ? c.text : "")).join("")]] : []));
    expect(headings).toEqual([
      [2, "Uvod"], [2, "Teorijski okvir"], [3, "Rječnik i fonološka svjesnost"], [2, "Analiza"], [2, "Zaključak"],
    ]);
    expect(snapshot.document.sources.map((x) => x.id)).toHaveLength(5);
    expect(snapshot.document.cover).toEqual({ place: "Zagreb", date: "prosinac 2026." });
    const citations = snapshot.document.nodes.flatMap((n) => ("children" in n ? n.children.filter((c) => c.type === "citation") : []));
    expect(citations).toHaveLength(3);
  });

  it("carries the mentor, the two comments, the deadline, the word range and the citation style", () => {
    const s = generatedServer("prototip");
    const comments = body(s.answer("student", "POST", "/api/v1/comments/list", JSON.stringify({ documentId: DOKUMENT_T1 }))).comments as { body: string; state: string }[];
    expect(comments.map((c) => c.state)).toEqual(["open", "open"]);
    expect(comments[0]!.body).toContain("stranicu u navodu");
    expect(body(s.answer("student", "GET", `/api/v1/student/assignments/${T1}/requirements`)).wordRange).toEqual({ min: 2000, max: 2500 });
    expect(body(s.answer("student", "GET", `/api/v1/student/assignments/${T1}/text-check-config`)).citationStyle).toBe("fpzg");
    expect(body(s.answer("student", "GET", "/api/v1/student/mentorships")).mentorships[0].mentorName).toEqual({ givenName: "Nastavnik", familyName: "A" });
    expect(body(s.answer("student", "GET", `/api/v1/works/${DOKUMENT_T1}/revision-due`)).returned.round).toBe(1);
    const a = body(s.answer("student", "GET", "/api/v1/student/assignments"));
    expect(a.courses[0].assignments[0]).toMatchObject({ id: T1, title: "Čitanje naglas i razvoj rječnika u prvim razredima", dueAt: "2026-11-30T22:59:00.000Z" });
    expect(body(s.answer("student", "GET", "/api/v1/me")).institution.displayName).toBe("Fakultet političkih znanosti");
  });

  it("puno keeps its own work, and what the contract cannot carry is listed", () => {
    expect(open(generatedServer("puno")).documentHash).not.toBe(open().documentHash);
    expect(NIJE_PRENOSIVO.length).toBeGreaterThan(0);
    for (const line of NIJE_PRENOSIVO) expect(line).not.toMatch(/kopir|skriven|spremljen|·/i);
  });
});

describe("the assignment's rhythm switch", () => {
  it("names its source, so the card is not 'unavailable'", () => {
    const r = body(generatedServer("puno").answer("teacher", "GET", `/api/v1/teacher/assignments/${T1}/input-rhythm`));
    expect(r.source).toBe("course");
  });
});

it("remembers course rhythm changes, isolates courses and respects task overrides until reset", () => {
  const demo = generatedServer("puno");
  const [a, b] = body(demo.answer("teacher", "GET", "/api/v1/teacher/courses")).courses;
  const course = (id: string) => `/api/v1/teacher/courses/${id}/input-rhythm`;
  const task = `/api/v1/teacher/assignments/${T1}/input-rhythm`;
  const read = (url: string) => body(demo.answer("teacher", "GET", url));
  const set = (url: string, enabled: boolean) => body(demo.answer("teacher", "PUT", url, JSON.stringify({ enabled })));
  expect(set(course(a.id), true).enabled).toBe(true);
  expect(read(task)).toMatchObject({ enabled: true, source: "course" });
  expect(read(course(b.id)).enabled).toBe(false);
  expect(set(task, false)).toMatchObject({ enabled: false, source: "assignment" });
  set(course(a.id), false);
  set(course(a.id), true);
  expect(read(task).enabled).toBe(false);
  expect(body(demo.answer("teacher", "DELETE", task))).toMatchObject({ enabled: true, source: "course" });
  expect(set(course(a.id), false).enabled).toBe(false);
  expect(read(task).enabled).toBe(false);
});

it("public status follows the scenario without opening authenticated pages", () => {
  for (const scenario of SCENARIJI) {
    const server = generatedServer(scenario);
    const answer = server.answer(null, "GET", "/api/v1/status");
    if (scenario === "ucitavanje") expect(answer).toBe("hang");
    else expect((answer as Answer).status).toBe(scenario === "greska" ? 503 : 200);
    expect((server.answer(null, "GET", "/api/v1/me") as Answer).status).toBe(401);
  }
});
