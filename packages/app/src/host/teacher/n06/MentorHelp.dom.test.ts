// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readAssignmentVersion } from "@/client/teacher-assignment";
import { MentorHelp, type HelpTopic } from "./MentorHelp";
import type { Facts } from "./model";

vi.mock("@/client/teacher-assignment", () => ({ readAssignmentVersion: vi.fn() }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));

const read = vi.mocked(readAssignmentVersion);
type Response = Awaited<ReturnType<typeof readAssignmentVersion>>;
const brief = (assignmentId: string): Response => ({
  kind: "ready", value: {
    assignmentId, courseId: "demo", versionNo: 4, title: "Zadatak " + assignmentId,
    instructions: "Prvi red\n<strong>Drugi red</strong>", workType: "essay",
    opensAt: "2026-02-01T10:00:00.000Z", dueAt: "2026-03-01T10:00:00.000Z",
    aiPolicy: "prohibited", aiPurposes: [], evidenceProfile: "basic",
    importAllowed: false, wordMin: 150, wordMax: 550,
  },
});
let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  read.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

async function show(topic: HelpTopic, assignmentId = "a", submitted = false) {
  const facts: Facts = { assignmentId, state: submitted ? "predano" : "nije_predano",
    previousId: null, nextId: null, receipt: null, studentName: null,
    revisionDue: { round: 2, dueAt: null } };
  await act(async () => { root.render(h(MentorHelp, { topic, facts, submitted })); });
}

it("reads the current task once and keeps its deadlines separate from the revision", async () => {
  read.mockResolvedValue(brief("a"));
  await show("instructions");
  expect(document.body.textContent).toContain("Prvi red\n<strong>Drugi red</strong>");
  expect(document.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/nastavnik/zadatak/a/uredi");
  await show("requirements");
  expect(read).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toContain("Trenutačna verzija zadatka 4");
  expect(document.body.textContent).toContain("150–550");
  expect(document.body.textContent).toContain("Dorada, 2. krug");
  expect(document.body.textContent).not.toContain("Prvi red");
});

it("drops a late reply from another task and retries a failed read without a fallback profile", async () => {
  let complete!: (result: Response) => void;
  read.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }))
    .mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValueOnce(brief("b"));
  await show("requirements");
  await show("requirements", "b");
  await act(async () => { complete(brief("a")); });
  expect(document.body.textContent).not.toContain("Zadatak a");
  expect(document.querySelector("a")).toBeNull();
  await act(async () => { document.querySelector("button")!.click(); });
  expect(document.body.textContent).toContain("Zadatak b");
});

it("offers only shortcuts of the active reader and does not request the assignment for help", async () => {
  await show("shortcuts");
  expect(document.body.textContent).toContain("Sadržaj rada");
  expect(document.body.textContent?.match(/Tipkovni prečaci izvan/g)).toHaveLength(1);
  expect(document.body.textContent).not.toContain("Alt G");
  await show("shortcuts", "a", true);
  expect(document.body.textContent).toContain("Alt G");
  expect(document.body.textContent).not.toContain("Sadržaj rada");
  await show("guide", "a", true);
  expect(document.body.textContent).toContain("Povrat na doradu");
  expect(read).not.toHaveBeenCalled();
});

it("keeps the approved revision facts without exposing a task editor to a mentor lacking course access", async () => {
  read.mockResolvedValue({ kind: "notFound" });
  await show("requirements");
  expect(document.querySelector("a")).toBeNull();
  expect(document.body.textContent).toContain("Dorada, 2. krug");
  expect(document.body.textContent).not.toContain("Trenutačna verzija zadatka");
  await show("instructions", "b");
  expect(document.body.textContent).not.toContain("Dorada");
});

it("lists every shortcut as a label and description without adding interactive controls", async () => {
  for (const submitted of [false, true]) {
    await show("shortcuts", "a", submitted);
    const list = document.querySelector("dl");
    expect(list).not.toBeNull();
    expect(list!.querySelectorAll(":scope > div > dt")).toHaveLength(6);
    expect(list!.querySelectorAll(":scope > div > dd")).toHaveLength(6);
    expect(list!.querySelector(":scope > div:last-child > dt")?.textContent).toBe("Esc");
    expect(list!.querySelector("button, a, [tabindex]")).toBeNull();
  }
  await show("guide");
  expect(document.querySelector("dl")).toBeNull();
});

it.each([
  { name: "Windows", platform: "Win32", userAgent: "", maxTouchPoints: 0, userAgentData: { platform: "Windows", mobile: false }, label: "Ctrl + /" },
  { name: "Mac", platform: "MacIntel", userAgent: "", maxTouchPoints: 0, userAgentData: { platform: "macOS", mobile: false }, label: "⌘ + /" },
  { name: "Mac without client hints", platform: "MacIntel", userAgent: "", maxTouchPoints: 0, label: "⌘ + /" },
  { name: "desktop-mode iPad", platform: "MacIntel", userAgent: "", maxTouchPoints: 5, label: "Ctrl / ⌘ + /" },
  { name: "mobile", platform: "Linux", userAgent: "Android", maxTouchPoints: 5, userAgentData: { platform: "Android", mobile: true }, label: "Ctrl / ⌘ + /" },
  { name: "unknown", platform: "", userAgent: "", maxTouchPoints: 0, label: "Ctrl / ⌘ + /" },
])("shows only the applicable modifier on $name without a platform banner", async ({ label, name: _name, ...browser }) => {
  vi.stubGlobal("navigator", browser);
  for (const submitted of [false, true]) {
    await show("shortcuts", "a", submitted);
    const list = document.querySelector("dl")!;
    expect(list.parentElement?.textContent).not.toMatch(/Windows:|Mac:/u);
    if (label.includes("⌘")) expect(list.querySelector('[aria-label="Command"]')?.textContent).toBe("⌘");
    else expect(list.querySelector('[aria-label="Command"]')).toBeNull();
    expect(list.querySelector("div:nth-last-child(2) > dt")?.textContent).toBe(label);
  }
});
