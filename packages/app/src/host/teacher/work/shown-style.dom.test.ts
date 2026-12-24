// @vitest-environment jsdom
// D-332: the teacher's live screen draws a submitted text in the citation style of its submission. Invented data only.
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { LiveReaderOptions, LiveView } from "@/client/live-reader";
import type { SubmissionStyle } from "../../shared/submission-styles";
import { submissionsMessages } from "../submissions/messages.hr";
import { LiveWork } from "./pages";
import { NAME_WAIT_MS } from "./shown-style";
import type { SubmissionTarget } from "./shown-submission";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const seen = vi.hoisted(() => ({
  reader: null as unknown, target: { kind: "checking" } as unknown, elements: null as unknown,
  style: vi.fn(), rounds: vi.fn(), revision: 1 as number | null,
}));

vi.mock("@/client/live-reader", () => ({ startLiveReader: (options: LiveReaderOptions) => { seen.reader = options; return vi.fn(); } }));
vi.mock("@/client/session-end", () => ({ watchSessionEnd: () => ({ ended: () => false, close: vi.fn() }) }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../pages", () => ({ useTeacherRead: () => [{ kind: "ready", value: { tag: "synthetic", at: 1 } }, vi.fn()] }));
vi.mock("../n06/WorkFrame", () => ({ default: ({ text }: { text: ReactNode }) => h("article", null, text) }));
vi.mock("../n06/read", async (original) => ({ ...(await original<object>()), readFrame: async () => ({ kind: "ready", facts: { assignmentId: "a1" } }) }));
vi.mock("../n06/submission-rounds", () => ({ readRounds: seen.rounds }));
vi.mock("../mobile-review/MobileReview", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/teacher/SummaryCard", () => ({ useProcessSummary: () => ({ outcome: null }) }));
vi.mock("@/components/teacher/TeacherComments", () => ({ useComments: () => ({ outcome: null, load: vi.fn() }) }));
vi.mock("../text-elements/useTextElements", () => ({ useTextElements: () => ({ elements: seen.elements, unavailable: false }) }));
vi.mock("./shown-revision", () => ({ useShownRevision: () => ({ revision: seen.revision, commentState: undefined, refresh: vi.fn() }) }));
vi.mock("./shown-submission", async (original) => ({
  ...(await original<object>()), useShownSubmission: () => ({ target: seen.target, href: "", recheck: vi.fn() }),
}));
vi.mock("../../shared/submission-styles", () => ({ readTeacherSubmissionStyle: seen.style }));

const SOURCE = "11111111-1111-4111-8111-111111111111";
const DOCUMENT = {
  schemaVersion: 3,
  sources: [{ id: SOURCE, type: "book", authors: [{ kind: "person", family: "Oglednić", given: "Ivo" }], year: 2019, title: "Ogledna knjiga", place: "Grad", publisher: "Naklada" }],
  nodes: [{ type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children: [{ type: "text", text: "Tvrdnja ", marks: [] }, { type: "citation", sourceId: SOURCE }] }],
} as unknown as LiveView["document"];
const SUBMITTED: LiveView = { document: DOCUMENT, empty: false, hash: "hash-a", connection: "live", submitted: true };
const FPZG = "(Oglednić, 2019)";

let root: Root, box: HTMLElement;
const text = () => box.textContent ?? "";
const show = (view: Partial<LiveView> & { awaitingPublication?: boolean }, target: SubmissionTarget) => act(async () => {
  seen.target = target;
  (seen.reader as LiveReaderOptions).onChange({ ...SUBMITTED, ...view });
});
const answers = (...styles: Record<string, SubmissionStyle>[]) => {
  const all = Object.assign({}, ...styles) as Record<string, SubmissionStyle>;
  seen.style.mockImplementation(async (_call: unknown, _document: string, id: string) => all[id] ?? { kind: "failed" });
};
const ieee: SubmissionStyle = { kind: "ready", citationStyle: "ieee" };

beforeEach(async () => {
  Object.assign(seen, { target: { kind: "checking" }, elements: null, revision: 1 });
  seen.style.mockReset(); seen.rounds.mockReset().mockResolvedValue({ kind: "failed" });
  box = document.createElement("div"); root = createRoot(box);
  await act(async () => { root.render(h(LiveWork, { documentId: "d1", workHref: "/aplikacija/nastavnik/rad/d1", session: { tag: "synthetic", at: 1 } })); });
});
afterEach(() => { act(() => root.unmount()); vi.useRealTimers(); });

it("shows no citation until the style of the submission is read, then draws it with its list", async () => {
  let answer!: (style: SubmissionStyle) => void;
  seen.style.mockReturnValue(new Promise<SubmissionStyle>((done) => { answer = done; }));
  await show({}, { kind: "checking" });
  expect(text()).not.toContain("Oglednić");
  await show({}, { kind: "ready", id: "s1" });
  expect(text()).not.toContain("Oglednić");
  await act(async () => answer(ieee));
  expect(text()).toContain("Tvrdnja [1]");
  expect(text()).toContain("Ogledna knjiga");
  expect(text()).not.toContain(FPZG);
  expect(text()).not.toContain(submissionsMessages.styleFailed);
});

it("says that the style could not be read, and stops saying it for the next submission", async () => {
  answers({ s2: ieee });
  await show({}, { kind: "ready", id: "s1" });
  expect(text()).toContain(FPZG);
  expect(text()).toContain(submissionsMessages.styleFailed);
  await show({ hash: "hash-b" }, { kind: "ready", id: "s2" });
  expect(text()).toContain("[1]");
  expect(text()).not.toContain(submissionsMessages.styleFailed);
});

it("leaves a work that was not submitted as it was and asks for no style", async () => {
  await show({ submitted: false }, { kind: "none" });
  expect(text()).toContain(FPZG);
  expect(text()).not.toContain(submissionsMessages.styleFailed);
  expect(seen.style).not.toHaveBeenCalled();
});

it("keeps the style when the work is returned and the submitted text stays on screen", async () => {
  answers({ s1: ieee });
  await show({}, { kind: "ready", id: "s1" });
  await show({ submitted: false, awaitingPublication: true }, { kind: "unshown" });
  expect(text()).toContain("[1]");
  expect(seen.rounds).not.toHaveBeenCalled();
});

it("finds the submission of a returned work by the revision on screen", async () => {
  answers({ s1: ieee });
  seen.rounds.mockResolvedValue({ kind: "ready", data: [{ submissionId: "s2", revision: 2, readable: true }, { submissionId: "s1", revision: 1, readable: true }] });
  await show({ submitted: false, awaitingPublication: true }, { kind: "none" });
  expect(seen.style.mock.lastCall?.[2]).toBe("s1");
  expect(text()).toContain("[1]");
});

it("does not wait for ever when the revision on screen is never confirmed", async () => {
  vi.useFakeTimers();
  seen.revision = null;
  await show({}, { kind: "unshown" });
  expect(text()).not.toContain("Oglednić");
  await act(async () => { await vi.advanceTimersByTimeAsync(NAME_WAIT_MS); });
  expect(text()).toContain(FPZG);
  expect(text()).toContain(submissionsMessages.styleFailed);
});
