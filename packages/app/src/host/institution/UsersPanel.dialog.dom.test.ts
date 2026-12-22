// @vitest-environment jsdom
// The lists of "Korisnici i uloge" and the dialog that confirms or revokes a teacher role: one request per decision,
// nothing shown as done before the server says so, and an unknown outcome never called a success. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";
import { UsersPanel } from "./InstitutionPanels";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const t = messagesHr.teacherRoles;
const ANA = "11111111-1111-4111-8111-111111111111";
const IVO = "22222222-2222-4222-8222-222222222222";
const EVA = "33333333-3333-4333-8333-333333333333";
const NOBODY = "44444444-4444-4444-8444-444444444444";
const LISTS = {
  pending: [
    { personId: IVO, name: { givenName: "Ivo", familyName: "Primjer" }, revokedAt: "2026-11-05T09:00:00.000Z" },
    { personId: ANA, name: { givenName: "Ana", familyName: "Ogledna" }, revokedAt: null },
  ],
  confirmed: [
    { personId: NOBODY, name: null, confirmedAt: "2026-10-01T08:00:00.000Z", forReview: true },
    { personId: EVA, name: { givenName: "Eva", familyName: "Zamišljena" }, confirmedAt: "2026-10-02T08:00:00.000Z", forReview: false },
  ],
};

let root: Root | undefined;
let host: HTMLElement;
let writes: string[] = [];
let reads = 0;
/** The answer of the one write; a test that needs the time in between gives a promise. */
let answer: () => Response | Promise<Response> = () => Response.json({ confirmed: true });

async function show(lists: unknown = LISTS) {
  writes = [];
  reads = 0;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "POST") {
      writes.push(new URL(String(input), "https://ductura.example.invalid").pathname);
      return answer();
    }
    reads += 1;
    return Response.json(lists);
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(UsersPanel)); });
}
const buttons = (selector: string, label: string) => [...host.querySelectorAll<HTMLButtonElement>(selector)].filter((b) => b.textContent === label);
const dialog = () => host.querySelector("dialog")!;
const inDialog = (label: string) => buttons("dialog button", label)[0]!;
const click = (button: HTMLButtonElement) => act(async () => { button.click(); });
/** The row's own button, so the test also proves which person was asked about. */
const row = (name: string, action: string) => {
  const found = [...host.querySelectorAll("li, [role=listitem]")].find((item) => item.textContent?.includes(name))!;
  return [...found.querySelectorAll("button")].find((b) => b.textContent === action)!;
};

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  answer = () => Response.json({ confirmed: true });
});

describe("the two lists", () => {
  it("say since when a role is confirmed, and say so when a list is empty", async () => {
    await show();
    expect(host.textContent).toContain(`${t.confirmed.confirmedOn} 2. listopada 2026.`);
    act(() => root?.unmount());
    await show({ pending: [], confirmed: [] });
    expect(host.textContent).toContain(t.pending.empty);
    expect(host.textContent).toContain(t.confirmed.empty);
    expect(host.textContent).not.toContain(t.pending.note);
  });

  it("keep the order they were read in and say what is known about each person", async () => {
    await show();
    const text = host.textContent ?? "";
    const places = ["Ivo Primjer", "Ana Ogledna", t.unnamed, "Eva Zamišljena"].map((name) => text.indexOf(name));
    expect(places.every((place) => place >= 0)).toBe(true);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(text).toContain(`${t.pending.revokedOn} 5. studenoga 2026.`);
    expect(text.split(t.pending.revokedOn)).toHaveLength(2);
    // The one role kept for review carries the mark and says that nothing was revoked.
    expect(text.split(t.review.note)).toHaveLength(2);
    expect(text.split(t.review.mark).length).toBeGreaterThan(1);
    for (const id of [ANA, IVO, EVA, NOBODY]) expect(text).not.toContain(id);
  });
});

describe("the decision", () => {
  it("names the person, sends one request on a double click and waits for the answer", async () => {
    let finish!: (response: Response) => void;
    answer = () => new Promise<Response>((resolve) => { finish = resolve; });
    await show();
    await click(row("Ana Ogledna", t.confirmAction));
    expect(dialog().open).toBe(true);
    expect(dialog().textContent).toContain(t.confirmDialog.title);
    expect(dialog().querySelector("strong")?.textContent).toBe("Ana Ogledna");
    for (const point of t.confirmDialog.points) expect(dialog().textContent).toContain(point);
    expect(writes).toEqual([]);

    const confirm = inDialog(t.confirmAction);
    await act(async () => { confirm.click(); confirm.click(); });
    expect(writes).toEqual([`/api/v1/institution/teachers/${ANA}/role-confirmation`]);
    expect(dialog().querySelector("[role=status]")?.textContent).toBe("Potvrda uloge je u tijeku…");
    expect(inDialog(t.cancel).disabled).toBe(true);
    expect(host.textContent).not.toContain(t.outcome.confirmed);

    await act(async () => { finish(Response.json({ confirmed: true })); });
    expect(host.querySelector("dialog[open]")).toBeNull();
    expect(host.querySelector("[role=status] strong")?.textContent).toBe("Ana Ogledna");
    expect(host.textContent).toContain(t.outcome.confirmed);
    expect(reads).toBe(2);
  });

  it("does not close on Escape while the request runs, and does before it is sent", async () => {
    // What the browser does on Escape: a cancelable "cancel" event, and close() unless a listener prevented it.
    const escape = () => act(async () => {
      if (dialog().dispatchEvent(new Event("cancel", { cancelable: true }))) dialog().close();
    });
    let finish!: (response: Response) => void;
    answer = () => new Promise<Response>((resolve) => { finish = resolve; });
    await show();
    await click(row("Ana Ogledna", t.confirmAction));
    await escape();
    expect(host.querySelector("dialog[open]")).toBeNull();
    expect(writes).toEqual([]);

    await click(row("Ana Ogledna", t.confirmAction));
    await click(inDialog(t.confirmAction));
    await escape();
    expect(dialog().open).toBe(true);
    expect(dialog().querySelector("[role=status]")?.textContent).toBe("Potvrda uloge je u tijeku…");
    expect(writes).toHaveLength(1);

    await act(async () => { finish(Response.json({ confirmed: true })); });
    expect(host.querySelector("dialog[open]")).toBeNull();
    expect(host.textContent).toContain(t.outcome.confirmed);
  });

  it("sends nothing when it is cancelled", async () => {
    await show();
    await click(row("Eva Zamišljena", t.revokeAction));
    expect(dialog().textContent).toContain(t.revokeDialog.title);
    await click(inDialog(t.cancel));
    expect(host.querySelector("dialog[open]")).toBeNull();
    expect(writes).toEqual([]);
  });

  it.each([
    ["confirm", "Ana Ogledna", t.confirmAction, t.outcome.unknownConfirm, t.outcome.confirmed],
    ["revoke", "Eva Zamišljena", t.revokeAction, t.outcome.unknownRevoke, t.outcome.revoked],
  ])("keeps the dialog open after an unknown outcome of %s and offers the check", async (_action, name, action, unknown, done) => {
    answer = () => Response.json({ error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503 }, { status: 503 });
    await show();
    await click(row(name, action));
    await click(inDialog(action));
    expect(writes).toHaveLength(1);
    expect(dialog().open).toBe(true);
    expect(dialog().textContent).toContain(unknown);
    expect(host.textContent).not.toContain(done);
    // The decision cannot be sent again from here; only the lists settle it.
    expect(inDialog(action)).toBeUndefined();
    expect(reads).toBe(1);
    await click(inDialog(t.check));
    expect(host.querySelector("dialog[open]")).toBeNull();
    expect(reads).toBe(2);
    expect(writes).toHaveLength(1);
  });

  it.each([
    [404, t.outcome.notCandidate],
    [422, t.outcome.invalid],
    [403, t.outcome.ended],
  ])("closes after a refusal (%i), says why and never that it is done", async (status, line) => {
    answer = () => Response.json({ error: "x", code: "x", messageKey: "errors.x", status }, { status });
    await show();
    await click(row("Ana Ogledna", t.confirmAction));
    await click(inDialog(t.confirmAction));
    expect(host.querySelector("dialog[open]")).toBeNull();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(line);
    expect(host.textContent).not.toContain(t.outcome.confirmed);
    expect(reads).toBe(2);
  });
});

describe("the texts of the decision", () => {
  it("say that a review is not a revocation and that both decisions are recorded", () => {
    expect(t.review.mark).toBe("Za pregled");
    expect(t.review.note).toContain("Uloga nije opozvana");
    expect(t.confirmDialog.points.at(-1)).toContain("revizijski trag");
    expect(t.revokeDialog.points.at(-1)).toContain("revizijski trag");
  });

  it("never let a refusal or an unknown outcome read as a success", () => {
    const o = t.outcome;
    expect(o.unknownConfirm.startsWith("Ishod nije poznat.")).toBe(true);
    expect(o.unknownConfirm).toContain("je li uloga potvrđena");
    expect(o.unknownRevoke.startsWith("Ishod nije poznat.")).toBe(true);
    expect(o.unknownRevoke).toContain("je li uloga opozvana");
    for (const line of [o.notCandidate, o.notConfirmed, o.ended, o.invalid, o.unknownConfirm, o.unknownRevoke]) {
      expect([o.confirmed, o.revoked]).not.toContain(line);
    }
  });
});
