// @vitest-environment jsdom
// TEH-54: the list of what each submission was made of, in "Moje predaje". The server's own vectors, invented data.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { LocaleProvider } from "../../../../i18n/LocaleProvider";
import type { LocaleCall } from "../../../../i18n/interface-locale";
import { stubCall, type LooseReply } from "../../../shared/api-call-stub";
import type { HistoryCall, HistoryRead } from "./contract";
import MySubmissions from "./MySubmissions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type ContentsCall = ReturnType<NonNullable<Parameters<typeof MySubmissions>[0]["contentsCall"]>>;
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";
const answer = (name: string) => (vectors as { route: string; name: string; response: { status: number; body: unknown } }[])
  .find((v) => v.route === "student.submission-contents.get" && v.name === name)!.response;
const reply = (name: string): LooseReply => {
  const { status, body } = answer(name);
  return status === 200 ? { ok: true, status, body } : { ok: false, status, code: (body as { code: string }).code };
};
const id = (n: number) => `00000000-0000-4000-8000-0000000000e${n}`;
const event = (attempt: number, revision: number) =>
  ({ kind: "submission" as const, id: id(attempt), submissionId: id(attempt), attempt, revision, at: "2026-12-01T09:00:00.000Z", afterDeadline: false });
const ready = (events: Extract<HistoryRead, { kind: "ready" }>["history"]["events"]): HistoryRead =>
  ({ kind: "ready", history: { withdrawalAllowed: true, dueAt: "2099-12-20T22:59:00.000Z", events } });
const AGAIN = ready([event(1, 12), { kind: "withdrawal", id: id(9), submissionId: id(1), attempt: 1, revision: 12, at: "2026-12-01T10:00:00.000Z", receipt: null }, event(2, 14)]);

describe("the elements of a submission in Moje predaje", () => {
  let root: Root;
  let host: HTMLElement;
  afterEach(() => { act(() => root.unmount()); host.remove(); window.localStorage.clear(); });
  const settle = () => act(async () => { await vi.dynamicImportSettled(); for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  const mount = async (answers: LooseReply[], read = ready([event(1, 12)])) => {
    const asked = vi.fn();
    const call = stubCall<ContentsCall>(async (route, input) => { asked(route, input); return answers.length > 1 ? answers.shift()! : answers[0]!; });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const locale = (async () => ({ ok: true, status: 200, body: { locale: window.localStorage.getItem("ductura.interface-locale") ?? "hr" } })) as unknown as LocaleCall;
    await act(async () => root.render(createElement(LocaleProvider, { call: locale, children: createElement(MySubmissions, {
      assignmentId: ASSIGNMENT, historyCall: () => stubCall<HistoryCall>(async () => ({ ok: false, status: 503 })),
      contentsCall: () => call, reflectionsCall: () => stubCall(async () => ({ ok: false, status: 404 })), read, receiptHref: "/potvrda", onRetry: () => undefined,
    }) })));
    await settle();
    return asked;
  };
  const lists = () => [...host.querySelectorAll('[data-testid="submission-contents"]')];

  it("names every element with its version and hash, in the server's order", async () => {
    const asked = await mount([reply("listed")]);
    expect(asked.mock.calls).toEqual([["student.submission-contents.get", { params: { assignmentId: ASSIGNMENT }, query: undefined, body: undefined }]]);
    expect(lists()).toHaveLength(1);
    expect(lists()[0]!.querySelector("summary")!.textContent).toBe("Elementi predaje: 4");
    expect([...lists()[0]!.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
      `Slika 1, verzija 1${"1".repeat(64)}`, `Crtež tlocrt.dwg, verzija 3${"2".repeat(64)}`,
      `Skup podataka anketa.csv, verzija 1${"3".repeat(64)}`, `Upitnik upitnik.pdf, verzija 2${"4".repeat(64)}`,
    ]);
    expect(lists()[0]!.textContent).toContain("Otisak popisa (SHA-256)4b9a2dda8d69");
  });

  it("keeps each list beside its own submission, the withdrawn one too", async () => {
    await mount([reply("withdrawn-and-submitted-again")], AGAIN);
    const counts = Object.fromEntries([...host.querySelectorAll('[data-testid="my-submissions"] > li')]
      .map((li) => [/Predaja (\d)/.exec(li.textContent!)![1], li.querySelectorAll("ol > li").length]));
    expect(counts).toEqual({ 1: 1, 2: 4 });
  });

  it("an empty list and a list that does not exist are two different sentences", async () => {
    await mount([reply("no-elements")]);
    expect(lists()[0]!.textContent).toContain("Popis je prazan.");
    act(() => root.unmount());
    host.remove();
    await mount([reply("not-known")]);
    expect(lists()).toHaveLength(0);
    expect(host.textContent).toContain("Popis elemenata za ovu predaju ne postoji.");
  });

  it("an older server shows the history as before, without a notice", async () => {
    await mount([reply("not-found")]);
    expect(host.textContent).toContain("Posljednja zabilježena predaja.");
    expect(host.textContent).not.toMatch(/element/i);
  });

  it("a failed or malformed answer is said once and can be asked again", async () => {
    await mount([reply("unavailable"), { ok: true, status: 200, body: { submissions: [{ attempt: 1 }] } }, reply("listed")]);
    const retry = () => [...host.querySelectorAll("button")].find((b) => b.textContent === "Pokušaj ponovno");
    for (let i = 0; i < 2; i += 1) {
      expect(host.textContent!.split("Popis elemenata predaje trenutačno se ne može učitati.")).toHaveLength(2);
      await act(async () => retry()!.click());
      await settle();
    }
    expect(lists()).toHaveLength(1);
    expect(retry()).toBeUndefined();
  });

  it("an expired sign-in is said and the history stays", async () => {
    await mount([reply("unauthorized")]);
    expect(host.textContent).toContain("Prijava je istekla, pa se popis elemenata predaje ne može učitati.");
    expect(host.textContent).toContain("Posljednja zabilježena predaja.");
  });

  it("speaks English with an English interface", async () => {
    window.localStorage.setItem("ductura.interface-locale", "en");
    await mount([reply("listed")]);
    expect(lists()[0]!.textContent).toContain("Elements of the submission: 4");
    expect(lists()[0]!.textContent).toContain("Drawing tlocrt.dwg, version 3");
    expect(lists()[0]!.textContent).not.toMatch(/verzija|Otisak|popis/);
  });
});
