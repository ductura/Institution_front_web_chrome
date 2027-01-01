// @vitest-environment jsdom
// STU-PLAN-WEB: Moj plan on the server - reads, whole-list writes with the version, a 409, the move of the steps
// this browser kept before, and the automatic plan back from the deadline. Invented data only.
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { planKey, setDone } from "./plan";
import { installFakePlanServer, settlePlans, type FakePlanServer } from "./plan-fake.test-support";
import { changePlan, isPlanTask, planSnapshot, readSuggestion, refreshPlan, retryPlan, setPlanClient, subscribePlan, wireSteps, withSuggestion } from "./plan-store";

const ID = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d91";
let server: FakePlanServer;
let stop: () => void = () => {};
beforeEach(() => { window.localStorage.clear(); server = installFakePlanServer(); });
afterEach(() => { stop(); setPlanClient(null); });

async function open(taskId = ID) {
  stop = subscribePlan(taskId, () => {});
  await settlePlans();
}

describe("the plan as the server keeps it", () => {
  it("reads it once after the first subscriber and shows no steps until then", async () => {
    server.seed(ID, [{ id: "s1", text: "Pročitati upute", done: false }]);
    expect(planSnapshot(ID)).toEqual({ steps: [], status: "loading" });
    await open();
    expect(planSnapshot(ID)).toEqual({ steps: [{ id: "s1", text: "Pročitati upute", done: false }], status: "ready" });
    expect(server.calls.filter((c) => c.id === "student.assignment-plan.get")).toHaveLength(1);
  });
  it("writes the whole list with the version it was made on", async () => {
    await open();
    await changePlan(ID, (steps) => [...steps, { id: "s1", text: "Uvod", done: false, day: "2026-12-20" }]);
    await settlePlans();
    const put = server.calls.find((c) => c.id === "student.assignment-plan.put");
    expect(put?.body).toEqual({ expectedStateVersion: "0", steps: [{ id: "s1", text: "Uvod", done: false, day: "2026-12-20" }] });
    expect(server.version(ID)).toBe(1);
    expect(planSnapshot(ID).status).toBe("ready");
  });
  it("on a 409 reads again and makes the same edit on what another tab saved", async () => {
    server.seed(ID, [{ id: "s1", text: "Prvi", done: false }]);
    await open();
    server.seed(ID, [{ id: "s1", text: "Prvi", done: false }, { id: "s2", text: "Iz druge kartice", done: false }]);
    await changePlan(ID, (steps) => setDone(steps, "s1", true));
    await settlePlans();
    expect(server.steps(ID).map((s) => [s.text, s.done])).toEqual([["Prvi", true], ["Iz druge kartice", false]]);
    expect(planSnapshot(ID).steps).toHaveLength(2);
    expect(planSnapshot(ID).status).toBe("ready");
  });
  it("keeps a change it could not save as unsaved and saves it with the next one", async () => {
    await open();
    server.fail("put", 503);
    await changePlan(ID, (steps) => [...steps, { id: "s1", text: "Jedan", done: false }]);
    await settlePlans();
    expect(planSnapshot(ID)).toEqual({ steps: [{ id: "s1", text: "Jedan", done: false }], status: "unsaved" });
    expect(server.steps(ID)).toEqual([]);
    await changePlan(ID, (steps) => [...steps, { id: "s2", text: "Dva", done: false }]);
    await settlePlans();
    expect(server.steps(ID).map((s) => s.text)).toEqual(["Jedan", "Dva"]);
    expect(planSnapshot(ID).status).toBe("ready");
  });
  it("keeps an undo after a lost PUT response, including remote steps merged into that PUT", async () => {
    await open();
    const remote = { id: "s2", text: "Drugi uređaj", done: false };
    const own = { id: "s1", text: "Predgovor", done: false };
    server.seed(ID, [remote]);
    server.fail("put", 409, 503);
    await changePlan(ID, () => [own]);
    expect(planSnapshot(ID).status).toBe("unsaved");
    // Simulate the write reaching storage despite its failed response.
    server.seed(ID, [remote, own]);
    await changePlan(ID, () => []);
    expect(server.steps(ID)).toEqual([remote]);
    expect(planSnapshot(ID)).toEqual({ steps: [remote], status: "ready" });
  });
  it("undoes a lost write even after another device added an unrelated step", async () => {
    await open();
    const own = { id: "s1", text: "Uvod", done: false };
    const other = { id: "s2", text: "Zaključak", done: false };
    server.fail("put", 503);
    await changePlan(ID, () => [own]);
    server.seed(ID, [own, other]);
    await changePlan(ID, () => []);
    expect(server.steps(ID)).toEqual([other]);
    expect(planSnapshot(ID)).toEqual({ steps: [other], status: "ready" });
  });
  it("does not send a pending edit under another student's session for the same task", async () => {
    await open();
    const own = { id: "s1", text: "Prvi student", done: false };
    server.fail("put", 503);
    await changePlan(ID, () => [own]);
    const other = { id: "s2", text: "Drugi student", done: false };
    server.seed(ID, [other]);
    server.calls.length = 0;
    for (const scope of [null, "b".repeat(64)]) {
      server.session(scope);
      window.dispatchEvent(new Event("online"));
      await settlePlans();
      expect(planSnapshot(ID)).toEqual({ steps: [own], status: "unsaved" });
      expect(server.steps(ID)).toEqual([other]);
    }
    expect(server.calls.map(call => call.id)).toEqual(["profile.me.get", "profile.me.get"]);
    server.page("b".repeat(64));
    expect(planSnapshot(ID).steps).toEqual([]);
    await refreshPlan(ID);
    expect(planSnapshot(ID).steps).toEqual([other]);
  });
  it("rechecks the remote plan on retry after an ambiguous day conflict", async () => {
    const step = { id: "s1", text: "Pročitati", done: false };
    const local = { ...step, day: "2027-01-02" };
    const remote = { ...step, day: "2027-01-03" };
    server.seed(ID, [step]);
    await open();
    server.seed(ID, [remote]);
    await changePlan(ID, () => [local]);
    await retryPlan(ID);
    expect(planSnapshot(ID)).toEqual({ steps: [local], status: "unsaved" });
    expect(server.steps(ID)).toEqual([remote]);
    server.seed(ID, [{ ...step, done: true }]);
    await retryPlan(ID);
    expect(server.steps(ID)).toEqual([{ ...local, done: true }]);
    expect(planSnapshot(ID)).toEqual({ steps: server.steps(ID), status: "ready" });
  });
  it("says a plan it could not read is unavailable and reads it again on the next change", async () => {
    server.fail("get", 503);
    await open();
    expect(planSnapshot(ID).status).toBe("unavailable");
    await changePlan(ID, (steps) => [...steps, { id: "s1", text: "Jedan", done: false }]);
    await settlePlans();
    expect(server.steps(ID).map((s) => s.text)).toEqual(["Jedan"]);
    expect(planSnapshot(ID).status).toBe("ready");
  });
  it("reads again on refresh, never over a change still being written", async () => {
    await open();
    server.seed(ID, [{ id: "x1", text: "S drugog uređaja", done: false }]);
    await refreshPlan(ID);
    expect(planSnapshot(ID).steps.map((s) => s.text)).toEqual(["S drugog uređaja"]);
  });
  it("sends nothing for an id that is not an assignment", async () => {
    expect(isPlanTask("nije-uuid")).toBe(false);
    await open("nije-uuid");
    await changePlan("nije-uuid", (steps) => [...steps, { id: "s1", text: "Lokalno", done: false }]);
    await settlePlans();
    expect(server.calls).toEqual([]);
    expect(planSnapshot("nije-uuid")).toEqual({ steps: [{ id: "s1", text: "Lokalno", done: false }], status: "unsaved" });
  });
});

describe("the steps this browser kept before the move", () => {
  it("go up once into an empty plan and leave the browser", async () => {
    window.localStorage.setItem(planKey(ID), JSON.stringify([{ id: "s1", text: "Stari korak", done: true, day: "2026-12-18" }]));
    await open();
    expect(server.steps(ID)).toEqual([{ id: "s1", text: "Stari korak", done: true, day: "2026-12-18" }]);
    expect(window.localStorage.getItem(planKey(ID))).toBeNull();
    expect(planSnapshot(ID).status).toBe("ready");
  });
  it("never go over a plan the server already has", async () => {
    server.seed(ID, [{ id: "s1", text: "Na poslužitelju", done: false }]);
    window.localStorage.setItem(planKey(ID), JSON.stringify([{ id: "s1", text: "Stari korak", done: false }]));
    await open();
    expect(server.steps(ID).map((s) => s.text)).toEqual(["Na poslužitelju"]);
  });
  it("stay on the page as unsaved when the move fails", async () => {
    window.localStorage.setItem(planKey(ID), JSON.stringify([{ id: "s1", text: "Stari korak", done: false }]));
    server.fail("put", 503);
    await open();
    expect(planSnapshot(ID)).toEqual({ steps: [{ id: "s1", text: "Stari korak", done: false }], status: "unsaved" });
    expect(window.localStorage.getItem(planKey(ID))).not.toBeNull();
  });
});

describe("a step as the server takes it", () => {
  it("drops control and bidirectional characters, a bad id, a repeated id and a bad day", () => {
    expect(wireSteps([
      { id: "s1", text: "a\u202eb\u0007c", done: false, day: "2026-02-30" },
      { id: "ne valja", text: "x", done: false },
      { id: "s1", text: "ponovljen", done: false },
      { id: "s2", text: "\u200f  ", done: true },
    ])).toEqual([{ id: "s1", text: "a b c", done: false }]);
  });
});

describe("the automatic plan back from the deadline", () => {
  const text = (words: number) => `Doći do ${words} riječi`;
  it("asks with the word goal only when it is a whole number in range", async () => {
    server.suggest(ID, { status: "planned", wordGoal: 1500, today: "2026-12-19", deadlineDay: "2026-12-21", steps: [{ day: "2026-12-20", words: 750 }, { day: "2026-12-21", words: 1500 }] });
    expect(await readSuggestion(ID, 1500)).toEqual({ kind: "planned", steps: [{ day: "2026-12-20", words: 750 }, { day: "2026-12-21", words: 1500 }] });
    await readSuggestion(ID, 0);
    expect(server.calls.map((c) => c.query)).toEqual([{ wordGoal: "1500" }, {}]);
  });
  it("tells a passed deadline, a missing goal and an unavailable answer apart", async () => {
    server.suggest(ID, { status: "deadline_passed", today: "2026-12-19", deadlineDay: "2026-12-10" });
    expect(await readSuggestion(ID)).toEqual({ kind: "deadline_passed" });
    server.suggest(ID, { status: "no_goal", today: "2026-12-19", deadlineDay: "2026-12-21" });
    expect(await readSuggestion(ID)).toEqual({ kind: "no_goal" });
    expect(await readSuggestion("8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d99")).toEqual({ kind: "unavailable" });
  });
  it("adds the suggested steps after the student's own, each on its day, once", () => {
    const own = [{ id: "s1", text: "Pročitati upute", done: true }];
    const suggested = [{ day: "2026-12-20", words: 750 }, { day: "2026-12-21", words: 1500 }];
    const once = withSuggestion(own, suggested, text);
    expect(once).toEqual([own[0], { id: "s2", text: "Doći do 750 riječi", done: false, day: "2026-12-20" }, { id: "s3", text: "Doći do 1500 riječi", done: false, day: "2026-12-21" }]);
    expect(withSuggestion(once, suggested, text)).toEqual(once);
  });
  it("never goes past the most steps a plan has", () => {
    const full = Array.from({ length: 19 }, (_, i) => ({ id: `s${i + 1}`, text: `Korak ${i + 1}`, done: false }));
    expect(withSuggestion(full, [{ day: "2026-12-20", words: 10 }, { day: "2026-12-21", words: 20 }], text)).toHaveLength(20);
  });
});
