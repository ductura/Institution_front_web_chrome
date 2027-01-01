// @vitest-environment jsdom
// EF-14: the optional reflection beside the submission that stands. The server's own vectors, invented data.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CommentThread } from "../../../../../../../src/client/comments";
import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { LocaleProvider } from "../../../../i18n/LocaleProvider";
import type { LocaleCall } from "../../../../i18n/interface-locale";
import { stubCall, type LooseReply } from "../../../shared/api-call-stub";
import type { HistoryCall, HistoryRead } from "./contract";
import MySubmissions from "./MySubmissions";

const scope = vi.hoisted(() => ({ value: "a".repeat(64) as string | null }));
vi.mock("../../../shell-session", async (original) => ({ ...(await original<object>()), shellScope: () => scope.value }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type Props = Parameters<typeof MySubmissions>[0];
type ReflectionsCall = ReturnType<NonNullable<Props["reflectionsCall"]>>;
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";
const DOCUMENT = "00000000-0000-4000-8000-0000000000d1";
const LISTED = (vectors as { route: string; name: string; response: { body: unknown } }[])
  .find((v) => v.route === "student.submission-reflections.get" && v.name === "listed")!.response.body as
  { reflections: { attempt: number; revision: number; text: string; threadIds: string[] }[] };
const [ONE, TWO] = LISTED.reflections[0]!.threadIds as [string, string];
const ok = (body: unknown, status = 200): LooseReply => ({ ok: true, status, body });
const no = (status: number, code = "x"): LooseReply => ({ ok: false, status, code });
const NONE = ok({ reflections: [] });
const made = (text: string, threadIds: string[] = []) => ok({ attempt: 2, revision: 20, text, threadIds }, 201);
const id = (n: number) => `00000000-0000-4000-8000-0000000000e${n}`;
const event = (attempt: number, revision: number) =>
  ({ kind: "submission" as const, id: id(attempt), submissionId: id(attempt), documentId: DOCUMENT, attempt, revision, at: `2026-12-0${attempt}T09:00:00.000Z`, afterDeadline: false });
type Events = Extract<HistoryRead, { kind: "ready" }>["history"]["events"];
const ready = (events: Events): HistoryRead => ({ kind: "ready", history: { withdrawalAllowed: true, dueAt: "2099-12-20T22:59:00.000Z", events } });
const TWICE = ready([event(1, 12), event(2, 20)]);
const WITHDRAWN = ready([event(1, 12), { kind: "withdrawal", id: id(9), submissionId: id(1), attempt: 1, revision: 12, at: "2026-12-01T10:00:00.000Z", receipt: null }]);
const thread = (threadId: string, number: number, role: "teacher" | "student", body: string) =>
  ({ id: threadId, number, state: "open", anchor: null, revision: 12, comments: [{ role, body }] }) as unknown as CommentThread;
const THREADS = [thread(ONE, 1, "teacher", "Dodaj izvor."), thread(TWO, 2, "teacher", "Skrati uvod."), thread(id(7), 3, "student", "Moje pitanje")];

describe("the reflection in Moje predaje", () => {
  let root: Root;
  let host: HTMLElement;
  afterEach(() => { act(() => root.unmount()); host.remove(); localStorage.clear(); scope.value = "a".repeat(64); });
  const settle = () => act(async () => { await vi.dynamicImportSettled(); for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  const mount = async (gets: LooseReply[], posts: (LooseReply | Error)[] = [], { read = TWICE, threads = { kind: "ok", threads: THREADS } as object } = {}) => {
    const posted: { submissionId: string; text: string; threadIds: string[]; requestKey: string }[] = [];
    const threadsOf = vi.fn(async () => threads);
    const call = stubCall<ReflectionsCall>(async (route, input) => {
      if ((route as string) === "student.submission-reflections.get") return gets.length > 1 ? gets.shift()! : gets[0]!;
      posted.push(input.body as never);
      const answer = posts.shift()!;
      if (answer instanceof Error) throw answer;
      return answer;
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const locale = (async () => ({ ok: true, status: 200, body: { locale: localStorage.getItem("ductura.interface-locale") ?? "hr" } })) as unknown as LocaleCall;
    await act(async () => root.render(createElement(LocaleProvider, { call: locale, children: createElement(MySubmissions, {
      assignmentId: ASSIGNMENT, historyCall: () => stubCall<HistoryCall>(async () => no(503)),
      contentsCall: () => stubCall(async () => no(404)), reflectionsCall: () => call, threadsOf: threadsOf as unknown as NonNullable<Props["threadsOf"]>,
      read, receiptHref: "/potvrda", onRetry: () => undefined,
    }) })));
    await settle();
    return { posted, threadsOf };
  };
  const form = () => host.querySelector<HTMLDetailsElement>('[data-testid="reflection-form"]');
  const area = () => form()!.querySelector("textarea")!;
  const open = async () => { await act(async () => { form()!.open = true; form()!.dispatchEvent(new Event("toggle")); }); await settle(); };
  const write = async (text: string) => act(async () => {
    area().setRangeText(text, 0, area().value.length, "end");
    area().dispatchEvent(new Event("input", { bubbles: true }));
  });
  const press = async () => { await act(async () => form()!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()); await settle(); };
  const shown = () => [...host.querySelectorAll('[data-testid="submission-reflection"]')].map((one) => one.textContent);

  it("shows each reflection beside its own submission, with its comments, and offers no second one", async () => {
    await mount([ok(LISTED)]);
    const rows = [...host.querySelectorAll('[data-testid="my-submissions"] > li')].map((li) => li.textContent);
    expect(rows[0]).toContain("Predaja 2");
    expect(rows[0]).toContain(LISTED.reflections[1]!.text);
    expect(rows[1]).toContain("Preradio sam uvod i dodao dva izvora.Povezani komentariKomentar 1: Dodaj izvor.Komentar 2: Skrati uvod.");
    expect(form()).toBeNull();
  });

  it("counts linked comments that are gone or could not be read", async () => {
    await mount([ok(LISTED)], [], { threads: { kind: "ok", threads: [THREADS[0]] } });
    expect(shown()[1]).toContain("Povezani komentari koji više nisu dostupni: 1");
    act(() => root.unmount());
    host.remove();
    await mount([ok(LISTED)], [], { threads: { kind: "unavailable" } });
    expect(shown()[1]).toContain("Povezani komentari: 2");
  });

  it("sends the text with the chosen comments of the teacher and shows the server's record", async () => {
    const { posted, threadsOf } = await mount([NONE], [made("Spremljeno na poslužitelju.", [TWO])]);
    expect(threadsOf).not.toHaveBeenCalled();
    await open();
    expect([...form()!.querySelectorAll("label")].map((l) => l.textContent)).toEqual(["Osvrt uz predaju 2", "Komentar 1: Dodaj izvor.", "Komentar 2: Skrati uvod."]);
    await write("  Skratio sam uvod.  ");
    await act(async () => form()!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[1]!.click());
    await press();
    expect(posted).toEqual([{ submissionId: id(2), text: "Skratio sam uvod.", threadIds: [TWO], requestKey: expect.any(String) }]);
    expect(shown()).toEqual(["Osvrt uz predajuSpremljeno na poslužitelju.Povezani komentariKomentar 2: Skrati uvod."]);
    expect(host.textContent).toContain("Osvrt je poslan.");
    expect(form()).toBeNull();
  });

  it("sends nothing without a text or over the limit", async () => {
    const { posted } = await mount([NONE]);
    await open();
    await press();
    expect(form()!.textContent).toContain("Upiši osvrt.");
    await write("š".repeat(2001));
    await press();
    expect(form()!.textContent).toContain("Osvrt može imati najviše 2000 znakova.");
    expect(posted).toEqual([]);
  });

  it("repeats the same request after a lost answer, with the text still there", async () => {
    const { posted } = await mount([NONE], [new Error("lost"), no(503), made("Ogledni osvrt")]);
    await write("Ogledni osvrt");
    for (let i = 0; i < 2; i += 1) {
      await press();
      expect(form()!.textContent).toContain("Nije potvrđeno je li osvrt poslan.");
      expect(area().value).toBe("Ogledni osvrt");
    }
    await press();
    expect(new Set(posted.map((one) => one.requestKey)).size).toBe(1);
    expect(shown()).toHaveLength(1);
  });

  it("an answer about another submission is not shown as sent", async () => {
    await mount([NONE], [ok({ attempt: 1, revision: 12, text: "Ogledni osvrt", threadIds: [] }, 201)]);
    await write("Ogledni osvrt");
    await press();
    expect(shown()).toEqual([]);
    expect(form()!.textContent).toContain("Nije potvrđeno je li osvrt poslan.");
  });

  it("when somebody of the team was first, shows that one and gives the unsent text back", async () => {
    await mount([NONE, ok(LISTED)], [no(409, "conflict")]);
    await write("Moj tekst");
    await press();
    expect(shown()).toHaveLength(2);
    expect(form()!.textContent).toContain("Uz ovu predaju već postoji osvrt, pa ovaj tekst nije poslan.");
    expect(area().value).toBe("Moj tekst");
    expect(area().readOnly).toBe(true);
    expect(form()!.querySelector("button")).toBeNull();
  });

  it("keeps the text on screen when the list cannot be read again", async () => {
    await mount([NONE, no(503)], [no(409, "conflict")]);
    await write("Moj tekst");
    await press();
    expect(area().value).toBe("Moj tekst");
  });

  it.each([
    [404, [], "Ova predaja više nije dostupna, pa osvrt nije poslan."],
    [429, [], "Osvrt nije poslan. Pokušaj ponovno."],
    [422, [0], "neki od odabranih komentara više nije dostupan"],
  ] as const)("says why %i refused it and keeps the text", async (status, boxes, sentence) => {
    const { threadsOf } = await mount([NONE], [no(status)]);
    await open();
    await write("Moj tekst");
    for (const i of boxes) await act(async () => form()!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[i]!.click());
    await press();
    expect(form()!.querySelector('[role="alert"]')!.textContent).toContain(sentence);
    expect(area().value).toBe("Moj tekst");
    expect(threadsOf).toHaveBeenCalledTimes(1 + boxes.length);
  });

  it("an expired sign-in keeps the text on the device once, for this person", async () => {
    await mount([NONE], [no(401), no(401)]);
    await write("Moj tekst");
    await press();
    await press();
    expect(form()!.textContent).toContain("Tekst se čuva na ovom uređaju");
    expect(form()!.querySelector("a")!.getAttribute("href")).toContain("return");
    const copies = Object.entries(localStorage).filter(([key]) => key.includes("a".repeat(64)));
    expect(copies.map(([, value]) => (JSON.parse(value as string) as { fields: unknown }).fields)).toEqual([[{ label: "Osvrt uz predaju 2", text: "Moj tekst", fill: true }]]);
  });

  it("says so when the text could not be kept", async () => {
    scope.value = null;
    await mount([NONE], [no(401)]);
    await write("Moj tekst");
    await press();
    expect(form()!.textContent).toContain("Tekst nije bilo moguće sačuvati");
    expect(area().value).toBe("Moj tekst");
  });

  it("an older server and a withdrawn submission offer nothing; a failed read is said", async () => {
    await mount([no(404)]);
    expect(form()).toBeNull();
    expect(host.textContent).not.toMatch(/osvrt/i);
    act(() => root.unmount());
    host.remove();
    await mount([NONE], [], { read: WITHDRAWN });
    expect(form()).toBeNull();
    act(() => root.unmount());
    host.remove();
    await mount([no(503)]);
    expect(form()).toBeNull();
    expect(host.textContent).toContain("Osvrt uz predaju trenutačno se ne može učitati.");
    expect(host.textContent).toContain("Posljednja zabilježena predaja.");
  });

  it("the comments that cannot be read do not hold the reflection back", async () => {
    const { posted } = await mount([NONE], [made("Moj tekst")], { threads: { kind: "forbidden" } });
    await open();
    expect(form()!.textContent).toContain("Osvrt se može poslati i bez njih.");
    await write("Moj tekst");
    await press();
    expect(posted[0]!.threadIds).toEqual([]);
    expect(shown()).toHaveLength(1);
  });

  it("speaks English with an English interface", async () => {
    localStorage.setItem("ductura.interface-locale", "en");
    await mount([NONE]);
    await open();
    expect(form()!.textContent).toContain("Comment 1: Dodaj izvor.");
    expect(form()!.textContent).toContain("Send the reflection");
    expect(form()!.textContent).not.toMatch(/osvrt|komentar/i);
  });
});
