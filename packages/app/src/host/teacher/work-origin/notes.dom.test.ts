// @vitest-environment jsdom
// Explanations under the items of "Za razgovor", for the student and for the teacher. Invented text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import Talk from "./Talk";
import { momentsOf } from "./moments";
import { eventNotesText as t } from "../../shared/event-notes/messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const AT = "2026-11-02T10:00:00.000Z", span = { from: AT, to: AT };
const ID = `paste/${AT}/${AT}/900/0`.toLowerCase();
const SUMMARY = {
  summaryFormat: "ductus-process-summary-v1" as const, recordState: "has_gaps" as const,
  sessions: { evidenceKind: "observed" as const, breakAboveMinutes: 30, count: 1, items: [span] },
  pastes: { evidenceKind: "observed" as const, listedAboveCharacters: 200, smallerCount: 0, listed: [{ at: span, characters: 900, origin: "not_observed" as const }] },
  gaps: { evidenceKind: "observed" as const, items: [{ previousEndedAt: AT, nextStartedAt: AT }] },
};
const uuid = (n: number) => `6a5b4c3d-2e1f-4a0b-9c8d-${String(n).padStart(12, "0")}`;
type Row = { explanationId: string; eventId: string; context: string; text: string | null; supersedes: string | null; createdAt: string };
const row = (n: number, more: Partial<Row> = {}): Row => ({ explanationId: uuid(n), eventId: ID, context: "own_notes", text: null, supersedes: null, createdAt: "2026-11-03T09:15:00.123Z", ...more });
let rows: Row[], disputes: object[], posted: Record<string, unknown>[], getStatus: number, post: (body: Record<string, unknown>) => Response | Promise<Response>;
let host: HTMLDivElement, root: Root;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const fail = (status: number, code: string) => json(status, { error: code, code, messageKey: "errors.unavailable", status, requestId: "00000000-0000-4000-8000-000000000001" });
beforeEach(() => {
  rows = []; disputes = []; posted = []; getStatus = 200;
  post = (body) => { const added = row(90 + posted.length, { ...body, createdAt: "2026-11-04T09:00:00.000Z" } as Partial<Row>); rows.push(added); return json(201, { explanationId: added.explanationId, createdAt: added.createdAt }); };
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : null;
    const url = request?.url ?? String(input), method = request?.method ?? init?.method ?? "GET";
    if (url.includes("event-disputes")) return json(200, { disputes });
    if (method === "GET") return getStatus === 200 ? json(200, { explanations: rows }) : fail(getStatus, "unavailable");
    const body = JSON.parse(request === null ? String(init!.body) : await request.text()) as Record<string, unknown>;
    posted.push(body);
    return post(body);
  });
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

const DETAILS = { activeEditingMinutes: 1, keyEvents: [{ kind: "import" as const, at: span }] };
async function show(own: boolean, details: typeof DETAILS | null = DETAILS, documentId = "rad-1") {
  await act(async () => { root.render(h(Talk, { documentId, own, unlisted: { details: details === null, notes: false, smaller: null }, moments: momentsOf(SUMMARY, details), replayHref: "/r" })); });
  await settle();
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0)); });
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent)!.startsWith(name))!;
const press = async (name: string) => { await act(async () => { button(name).click(); }); await settle(); };
const item = (text: string) => [...host.querySelectorAll("section > ul > li")].find((li) => li.textContent!.includes(text))!;
async function type(text: string) {
  const area = host.querySelector("textarea")!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, text); area.dispatchEvent(new Event("input", { bubbles: true })); });
}
const choose = (label: string) => act(async () => { [...host.querySelectorAll("label")].find((l) => l.textContent === label)!.querySelector("input")!.click(); });
const submit = async () => { await act(async () => { host.querySelector("form")!.requestSubmit(); }); await settle(); };

it("the student explains a paste, and the button that opened the form has the keyboard again", async () => {
  await show(true);
  await press("Objasni: Zalijepljeno 900 znakova");
  expect(host.textContent).toContain("Nastavnik i mentor ovo vide čim spremiš, i prije predaje.");
  await submit();
  expect(host.querySelector('[role="alert"]')!.textContent).toBe(t.problem.choose);
  await choose("Diktirano");
  await type("Diktirao sam na mobitelu.");
  await submit();
  expect(posted).toEqual([{ eventId: ID, context: "dictated", text: "Diktirao sam na mobitelu.", supersedes: null }]);
  expect(host.querySelector("form")).toBeNull();
  expect(item("Zalijepljeno").textContent).toContain("Diktirano4. 11.Diktirao sam na mobitelu.");
  expect(document.activeElement).toBe(button("Promijeni objašnjenje: Zalijepljeno"));
  expect(item("Praznina").textContent).not.toContain("Diktirano");
});

it("a gap is only described, without a question where the text is from", async () => {
  await show(true);
  await press("Objasni: Praznina");
  expect(host.querySelector("fieldset")).toBeNull();
  await type("Nije bilo mreže.");
  await submit();
  expect(posted[0]).toMatchObject({ context: "other", eventId: `gap/${AT}/${AT}/0`.toLowerCase() });
  expect(item("Praznina").textContent).not.toContain("Drugo");
});

it("keeps the typed text over an explanation from another tab, and then replaces what is on screen", async () => {
  rows = [row(1)];
  await show(true);
  await press("Promijeni objašnjenje");
  await choose("Diktirano");
  await type("Moj tekst.");
  rows.push(row(2, { supersedes: uuid(1), context: "own_earlier_text" }));
  const accept = post;
  post = () => fail(409, "conflict");
  await submit();
  expect(host.querySelector('[role="alert"]')!.textContent).toBe(t.failed.moved);
  expect(host.querySelector("textarea")!.value).toBe("Moj tekst.");
  expect(item("Zalijepljeno").textContent).toContain("Moj raniji tekst");
  post = accept;
  await submit();
  expect(posted.at(-1)).toMatchObject({ supersedes: uuid(2), text: "Moj tekst." });
  expect(item("Zalijepljeno").textContent).toContain("Ranije: 2");
});

it("a lost answer does not write twice", async () => {
  await show(true);
  await press("Objasni: Zalijepljeno");
  await choose("Diktirano");
  post = (body) => { rows.push(row(5, body as Partial<Row>)); throw new TypeError("network"); };
  await submit();
  expect(posted).toHaveLength(1);
  expect(host.querySelector("form")).toBeNull();
  expect(item("Zalijepljeno").textContent).toContain("Diktirano");
});

it("a refused or unread send leaves the text where it was", async () => {
  await show(true);
  await press("Objasni: Zalijepljeno");
  await choose("Drugo");
  await type("Ostaje.");
  for (const [status, code, text] of [[422, "invalid_input", t.failed.invalid], [403, "forbidden", t.failed.forbidden], [503, "unavailable", t.failed.unknown]] as const) {
    post = () => fail(status, code);
    await submit();
    expect(host.querySelector('[role="alert"]')!.textContent).toBe(text);
    expect(host.querySelector("textarea")!.value).toBe("Ostaje.");
  }
});

it("the teacher reads it as plain text, has nothing to press and is not told where one is missing", async () => {
  rows = [row(1, { text: '<img src=x onerror=1> <a href="https://a.invalid">b</a>' })];
  await show(false);
  expect(item("Zalijepljeno").textContent).toContain("Iz mojih bilješki3. 11.<img src=x onerror=1>");
  expect(host.querySelectorAll("img, form")).toHaveLength(0);
  expect(host.querySelectorAll("button")).toHaveLength(0);
  expect(item("Praznina").textContent).toBe("Praznina u zapisuSesija 1, 2. 11.");
});

it("a failed read is said and is no 'none'; the student cannot write until it is read", async () => {
  getStatus = 503;
  await show(true);
  expect(host.textContent).toContain(t.unread);
  expect(button("Objasni")).toBeUndefined();
  getStatus = 200;
  await press(t.retry);
  expect(host.textContent).not.toContain(t.unread);
  expect(button("Objasni")).toBeDefined();
});

it("what belongs to no item stands apart: an old place, a paste no longer listed, and a supplement", async () => {
  rows = [row(1, { eventId: "pastes/0", text: "Staro." }), row(2, { eventId: ID.replace("/900/", "/640/"), text: "Kraći." }), row(3, { eventId: `paste-sign/${uuid(7)}`, text: "Uz znak." })];
  disputes = [{ disputeId: uuid(8), kind: "amendment", eventId: "pastes/0", text: "Dopuna.", createdAt: "2026-11-05T09:00:00.000Z" }];
  await show(false);
  const apart = host.querySelector("details")!;
  expect(apart.querySelector("summary")!.textContent).toBe("Bez stavke na popisu: 3");
  expect([...apart.querySelectorAll("li")].map((li) => li.querySelector("p")!.textContent)).toEqual([t.oldPlace, "Zalijepljeno 640 znakova, 2. 11.", t.oldPlace]);
  expect(item("Zalijepljeno 900").textContent).not.toContain("Staro.");
  expect(host.textContent).not.toContain("Uz znak.");
});

it("a supplement that names its event stands under it, and one of a session or an old place stands apart", async () => {
  const one = (n: number, eventId: string, text: string, kind = "amendment") => ({ disputeId: uuid(n), kind, eventId, text, createdAt: "2026-11-05T09:00:00.000Z" });
  disputes = [one(8, ID, "Iz mojih skica.", "dispute"), one(9, `session/${AT}/0`.toLowerCase(), "Pisao sam i kasnije."), one(10, "pastes/0", "Staro.")];
  await show(false);
  expect(item("Zalijepljeno 900").textContent).toContain(`${t.dispute}5. 11.Iz mojih skica.`);
  expect(item("Praznina").textContent).not.toContain("Iz mojih skica.");
  const apart = host.querySelector("details")!;
  expect(apart.textContent).not.toContain("Iz mojih skica.");
  expect([...apart.querySelectorAll("li")].map((li) => li.querySelector("p")!.textContent)).toEqual(["Sesija pisanja, 2. 11.", t.oldPlace]);
  expect(host.textContent).toContain(t.amendedOnPaper(1));
});

it("says why the explanation of an import stands apart when the details were not read", async () => {
  rows = [row(1, { eventId: `import/${AT}/${AT}/0`.toLowerCase() })];
  await show(false, null);
  expect(host.querySelector("details")!.textContent).toContain(t.apartDetails);
  await show(false);
  expect(host.querySelector("details")).toBeNull();
  expect(item("Uvezena datoteka").textContent).toContain("Iz mojih bilješki");
});

it("never shows the explanations of the work before", async () => {
  rows = [row(1)];
  await show(true);
  rows = [];
  await show(true, DETAILS, "rad-2");
  expect(host.textContent).not.toContain("Iz mojih bilješki");
  expect(button("Objasni: Zalijepljeno")).toBeDefined();
});
