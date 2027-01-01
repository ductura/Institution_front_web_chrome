// @vitest-environment jsdom
// OC-53: the course's AI rule and the student's statement beside the criteria. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const readTeacher = vi.fn();
vi.mock("../../ai-declaration/ports", () => ({ createTeacherDeclarationPort: () => ({ readTeacher }) }));

import { AiContext } from "./AiContext";
import { aiContextHr as t } from "./ai-context.messages.hr";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ok = (body: unknown) => ({ ok: true, status: 200, body });
const call = vi.fn(async (id: string) => id === "teacher.work.get"
  ? ok({ documentId: "d1", assignmentId: "a1" })
  : ok({ courses: [{ aiPolicy: "partially_allowed", assignments: [{ id: "a1" }] }] })) as unknown as Call;

describe("AiContext", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const mount = async (client: Call = call) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(AiContext, { documentId: "d1", call: client })));
    for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); });
    return host.textContent;
  };

  it("names the course's rule and what the statement says AI was used for", async () => {
    readTeacher.mockResolvedValue({ kind: "ready", uses: [{ purpose: "provjera pravopisa" }] });
    const text = await mount();
    expect(text).toContain(t.policy.partially_allowed);
    expect(text).toContain(t.usedFor("provjera pravopisa"));
  });

  it.each([
    [{ kind: "pending" }, t.none],
    [{ kind: "no_use" }, t.notUsed],
    [{ kind: "withheld", used: true, uses: [] }, t.used],
    [{ kind: "unavailable" }, t.unknown],
  ])("says the statement as it is (%o)", async (read, shown) => {
    readTeacher.mockResolvedValue(read);
    expect(await mount()).toContain(shown);
  });

  it.each(["holder", "assistant"] as const)("names the caller's role on the course (%s), and none where the list has none", async (teamRole) => {
    readTeacher.mockResolvedValue({ kind: "pending" });
    expect(await mount()).not.toContain(t.roleLabel);
    act(() => root?.unmount());
    const withRole = vi.fn(async (id: string) => id === "teacher.work.get"
      ? ok({ documentId: "d1", assignmentId: "a1" })
      : ok({ courses: [{ aiPolicy: "prohibited", teamRole, assignments: [{ id: "a1" }] }] })) as unknown as Call;
    expect(await mount(withRole)).toContain(`${t.roleLabel}: ${t.role[teamRole]}`);
  });

  it.each([
    ["jezik-uz-izjavu", "Jezična pomoć uz izjavu"],
    [undefined, "AI pomoć je djelomično dopuštena"],
    ["nepoznata", t.levelUnknown],
  ])("names the course's AI level as the institution does (%s)", async (aiLevelKey, shown) => {
    readTeacher.mockResolvedValue({ kind: "pending" });
    const levels = [
      { key: "jezik-uz-izjavu", nameHr: "Jezična pomoć uz izjavu" },
      { key: "partially_allowed", nameHr: "AI pomoć je djelomično dopuštena" },
    ];
    const withLevel = vi.fn(async (id: string) => id === "teacher.work.get"
      ? ok({ documentId: "d1", assignmentId: "a1" })
      : ok(id === "institution.ai-levels.get"
        ? { levels }
        : { courses: [{ aiPolicy: "partially_allowed", aiLevelKey, assignments: [{ id: "a1" }] }] })) as unknown as Call;
    expect(await mount(withLevel)).toContain(`${t.levelLabel}: ${shown}`);
  });

  it("says that the rule was not loaded when a route fails", async () => {
    readTeacher.mockResolvedValue({ kind: "pending" });
    const failing = vi.fn(async () => ({ ok: false, status: 500, code: "x" })) as unknown as Call;
    expect(await mount(failing)).toContain(t.policyUnknown);
  });
});
