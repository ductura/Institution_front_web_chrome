// @vitest-environment jsdom
// INT-31: "Započni rad" on the work page itself reads the work again there; on
// the card it goes to the editor. The router and the host are stubbed; the
// start route is a test double. Invented ids only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
const { StartWork } = await import("./StartWork");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ASSIGNMENT = "20000000-0000-4000-8000-0000000000a1";
const none = async () => ({ kind: "none" as const });
const alone = async () => "no" as const;
const started = () => async () => ({ ok: true, status: 200, body: { workId: "w-1", rulesVersion: null, language: "hr" } });

describe("StartWork after the server opened the work", () => {
  let root: Root | undefined;
  let host: HTMLDivElement;
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; push.mockClear(); });

  const click = async () => {
    await act(async () => { host.querySelector("button")!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  };

  it("goes to the editor from the card", async () => {
    await act(async () => { root?.render(h(StartWork, { assignmentId: ASSIGNMENT, title: "Ogledni rad", call: started as never, template: none, team: alone })); });
    await click();
    expect(push).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`/student/radni-prostor/${ASSIGNMENT}$`)));
  });

  it("on the work page reads the work again in place of going to the address already open", async () => {
    const onOpened = vi.fn();
    await act(async () => { root?.render(h(StartWork, { assignmentId: ASSIGNMENT, title: "Ogledni rad", call: started as never, onOpened, template: none, team: alone })); });
    await click();
    expect(onOpened).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Jezik rada: hrvatski");
  });

  const mount = async (template: never) => {
    await act(async () => { root?.render(h(StartWork, { assignmentId: ASSIGNMENT, title: "Ogledni rad", call: started as never, template, team: alone })); });
  };

  it("shows the skeleton before the student starts, and the start does not wait for it", async () => {
    const ready = async () => ({ kind: "ready" as const, template: { version: 2, titlePage: ["author"] as const, sections: [{ title: "Uvod", hint: "" }], citationStyle: "fpzg" as const } });
    await mount(ready as never);
    expect(host.textContent).toContain("Predložak fakulteta (verzija 2). Odjeljaka: 1.");
    expect(host.textContent).toContain("Autor:");
    expect(host.textContent).toContain("Uvod");
    // The empty hint of "Uvod" draws no line: the title-page label and the heading only.
    expect([...host.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Autor: ", "Uvod"]);
    expect(host.querySelector("button")!.hasAttribute("disabled")).toBe(false);
  });

  it("opens the editor even while the template read never answers", async () => {
    await mount((() => new Promise(() => {})) as never);
    await click();
    expect(push).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["throws", async () => { throw new Error("x"); }, "nije dostupan"],
    ["unavailable", async () => ({ kind: "unavailable" as const }), "nije dostupan"],
    ["signedOut", async () => ({ kind: "signedOut" as const }), "Sesija je istekla"],
  ])("says so, not nothing, when the template read %s", async (_n, template, said) => {
    await mount(template as never);
    expect(host.textContent).toContain(said);
  });

  describe("the team's shared document", () => {
    const SHARED = "Započinjete zajednički rad: sve što je u njemu, i ono što ste već napisali, vide svi članovi tima.";
    const call = vi.fn(started());
    const mountTeam = async (team: () => Promise<"shared" | "unknown" | "no">) => {
      call.mockClear();
      await act(async () => { root?.render(h(StartWork, { assignmentId: ASSIGNMENT, title: "Ogledni rad", call: (() => call) as never, template: none, team })); });
    };
    const described = () => document.getElementById(host.querySelector("button")!.getAttribute("aria-describedby") ?? "")?.textContent;

    it("is said next to the button before the click, and then one click starts", async () => {
      await mountTeam(async () => "shared");
      expect(host.textContent).toContain(SHARED);
      expect(described()).toBe(SHARED);
      expect(call).not.toHaveBeenCalled();
      await click();
      expect(call).toHaveBeenCalledTimes(1);
    });

    it("a click before the answer shows the sentence and starts nothing; the next click starts", async () => {
      let answer!: (a: "shared") => void;
      await mountTeam(() => new Promise((resolve) => { answer = resolve; }));
      await click();
      expect(call).not.toHaveBeenCalled();
      await act(async () => { answer("shared"); });
      expect(host.textContent).toContain(SHARED);
      expect(call).not.toHaveBeenCalled();
      await click();
      expect(call).toHaveBeenCalledTimes(1);
    });

    it("a click before the answer starts by itself when the work is the student's own", async () => {
      let answer!: (a: "no") => void;
      await mountTeam(() => new Promise((resolve) => { answer = resolve; }));
      await click();
      await act(async () => { answer("no"); });
      expect(call).toHaveBeenCalledTimes(1);
      expect(host.textContent).not.toContain("tima");
      expect(described()).toBeUndefined();
    });

    it.each([
      ["unknown", async () => "unknown" as const],
      ["failed", async () => { throw new Error("x"); }],
    ])("an %s read is said, never silent, and does not forbid the start", async (_n, team) => {
      await mountTeam(team);
      expect(described()).toContain("Nije poznato je li ovo zajednički rad tima.");
      await click();
      expect(call).toHaveBeenCalledTimes(1);
    });
  });

  it("says nothing about a template when there is none", async () => {
    await mount(none as never);
    expect(host.textContent).not.toContain("Predložak");
  });
});
