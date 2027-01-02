// @vitest-environment jsdom
// NF-3 PR-13, PR-15 on step 5: the withdrawal section with its reason and next step, and "Moje predaje",
// on one read of the history. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { ASSIGNMENT, fakeWithdrawServer } from "../withdraw/fake-port";
import AfterSubmission from "./AfterSubmission";
import type { HistoryCall } from "./contract";
import { stubCall } from "../../../shared/api-call-stub";

const saved = vi.fn();
vi.mock("../../../../../../../src/components/editor/EarlierDraft", () => ({ downloadBlob: (...args: unknown[]) => saved(...args) }));
vi.mock("../../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
const signIn = vi.fn();
vi.mock("../../../../../../../src/client/api", async (actual) => ({ ...(await actual<object>()), goToSignIn: (...args: unknown[]) => signIn(...args) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const HISTORY = (vectors as { route: string; name: string; response: { body: unknown } }[])
  .find((v) => v.route === "student.submission-history.get" && v.name === "history")!.response.body as { events: unknown[] };
const history = (body: unknown): HistoryCall => stubCall<HistoryCall>(async () => ({ ok: true, status: 200, body }));
const NO_EVENTS = { withdrawalAllowed: true, dueAt: "2099-12-20T22:59:00.000Z", events: [] };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 0)); });
async function render(props: Partial<Parameters<typeof AfterSubmission>[0]>) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(createElement(AfterSubmission, {
    assignmentId: ASSIGNMENT, deadline: "2099-12-20T22:59:00.000Z", workHref: "/aplikacija/student/radni-prostor/a1", receiptHref: "/aplikacija/student/radni-prostor/a1/predaja/potvrda",
    here: "/aplikacija/student/radni-prostor/a1/predaja/potvrda", historyCall: () => history(NO_EVENTS), ...props,
  })));
  await settle();
  return host;
}
const text = () => host!.textContent ?? "";
const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === name);
const link = (name: string) => [...host!.querySelectorAll("a")].find((a) => a.textContent === name);

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  saved.mockReset();
  document.querySelectorAll("dialog").forEach((d) => d.remove());
});

describe("Povlačenje predaje with its reason (PR-13)", () => {
  it("shows the deadline beside the button while the server allows it", async () => {
    const server = fakeWithdrawServer();
    await render({ withdrawCall: () => server.call });
    expect(text()).toContain("Dok rok traje, predaju možete povući i predati ponovno. Rok: 20. 12. 2099. u 23:59.");
    expect(button("Povuci predaju")).toBeDefined();
  });

  it("says the teacher or the faculty does not allow it when the history's switch is off", async () => {
    const server = fakeWithdrawServer({ open: false });
    await render({ withdrawCall: () => server.call, historyCall: () => history({ ...NO_EVENTS, withdrawalAllowed: false }) });
    expect(text()).toContain("Nastavnik ili fakultet ne dopušta povlačenje za ovaj zadatak.");
    expect(button("Povuci predaju")).toBeUndefined();
  });

  it("after the withdrawal says what comes next and offers the workspace", async () => {
    const server = fakeWithdrawServer();
    const confirmed = vi.fn();
    await render({ withdrawCall: () => server.call, onConfirmedWithdrawal: confirmed });
    await act(async () => button("Povuci predaju")!.click());
    const confirm = [...document.querySelectorAll("dialog button")].find((b) => b.textContent === "Povuci predaju") as HTMLButtonElement;
    expect(document.querySelector("dialog")?.textContent).toContain("Rok: 20. 12. 2099. u 23:59.");
    await act(async () => confirm.click());
    expect(confirmed).toHaveBeenCalledWith("00000000-0000-4000-8000-0000000000b1");
    await settle();
    expect(host!.querySelector("h2, h3")?.textContent).toBe("Predaja je povučena");
    expect(text()).toContain("Rad možete ponovno mijenjati do 20. 12. 2099. u 23:59. Zatim ga predajte iznova.");
    expect(text()).toContain("Nastavnik u povijesti vidi i predaju i povlačenje.");
    expect(link("Otvori radni prostor")?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/a1");
    expect(host!.querySelector("[role=status]")?.textContent).toBe("Predaja je povučena. Potvrdu povlačenja možete preuzeti.");
  });
});

describe("Moje predaje (PR-15)", () => {
  it("lists the attempts, newest first, with the receipt of the one in force and the withdrawal's confirmation", async () => {
    const server = fakeWithdrawServer({ open: false });
    await render({ withdrawCall: () => server.call, historyCall: () => history(HISTORY) });
    const items = [...host!.querySelectorAll("[data-testid=my-submissions] > li")];
    expect(items.map((li) => li.querySelector("p")?.textContent)).toEqual(["Predaja 2, 20. 12. 2026. u 23:05", "Predaja 1, 20. 12. 2026. u 22:14"]);
    expect(items[0]!.textContent).toContain("Posljednja zabilježena predaja.");
    expect(items[0]!.closest("#povijest-predaja")?.getAttribute("tabindex")).toBe("-1");
    const heading = items[0]!.closest("section")!.querySelector("h2")!;
    expect(heading.textContent).toBe("Moje predaje");
    expect(heading.parentElement!.getAttribute("aria-labelledby")).toBe(heading.id);
    expect(items[0]!.getAttribute("aria-current")).toBe("true");
    expect(items[1]!.hasAttribute("aria-current")).toBe(false);
    expect(items[0]!.textContent).toContain("Verzija teksta V9");
    expect(items[1]!.textContent).toContain("Verzija teksta V7");
    expect(items[0]!.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/a1/predaja/potvrda");
    expect(items[1]!.textContent).toContain("Povučena 20. 12. 2026. u 22:40.");
    const download = items[1]!.querySelector("button")!;
    expect(download.getAttribute("aria-label")).toBe("Preuzmi potvrdu povlačenja predaje 1");
    await act(async () => download.click());
    expect(saved).toHaveBeenCalledTimes(1);
    expect(saved.mock.calls[0]![1]).toMatch(/^potvrda-povlacenja-.*\.json$/);
  });

  it("says the list cannot be read instead of showing none", async () => {
    const server = fakeWithdrawServer();
    await render({ withdrawCall: () => server.call, historyCall: () => async () => ({ ok: false, status: 503, code: "unavailable" }) });
    expect([...host!.querySelectorAll("[role=alert]")].map((p) => p.textContent)).toContain("Popis predaja trenutačno nije moguće učitati.");
    expect(button("Pokušaj ponovno")).toBeDefined();
  });

  it("shows no list for a work without submissions", async () => {
    await render({ withdrawCall: () => fakeWithdrawServer().call });
    expect(host!.querySelector("[data-testid=my-submissions]")).toBeNull();
    expect(text()).not.toContain("Moje predaje");
  });
});

describe("onWithdrawnChange", () => {
  it("reports a withdrawn latest event, and not a standing submission", async () => {
    const [sub, wd, again] = HISTORY.events;
    const seen: boolean[] = [];
    await render({ onWithdrawnChange: (w) => seen.push(w), historyCall: () => history({ ...NO_EVENTS, events: [sub, wd] }) });
    expect(seen.at(-1)).toBe(true);
    act(() => root?.unmount());
    host?.remove();
    const seen2: boolean[] = [];
    await render({ onWithdrawnChange: (w) => seen2.push(w), historyCall: () => history({ ...NO_EVENTS, events: [sub, wd, again] }) });
    expect(seen2.at(-1)).toBe(false);
  });
});

describe("matching a printed receipt with the following recorded attempt", () => {
  const first = HISTORY.events[0] as { submissionId: string; receipt: { payload: Record<string, string> } };
  const last = HISTORY.events[2] as { submissionId: string; revision: number; at: string };
  const payload = { ...first.receipt.payload, submissionId: last.submissionId, revision: last.revision,
    requestedAt: last.at.replace(".000Z", ".000123Z"), artifactSha256: "f".repeat(64) };
  const second = { ...last, receipt: { ...first.receipt, payload } };
  const pair = { ...HISTORY, events: [first, second] };
  const toggle = () => button("Usporedi potvrde za predaje 1 i 2")!.click();
  const mark = (tag: string) => localStorage.setItem("ductus-session-current", JSON.stringify({ tag, at: tag === "one" ? 1 : 2 }));
  afterEach(() => localStorage.removeItem("ductus-session-current"));

  it("only requests the same unordered history on demand and shows just the two printed fields and version per receipt", async () => {
    mark("one");
    const call = vi.fn(history({ ...pair, events: [second, first] }));
    await render({ historyCall: () => call });
    expect(call).toHaveBeenCalledTimes(1);
    expect(host!.innerHTML).not.toContain(payload.artifactSha256);
    await act(async () => toggle());
    expect(call).toHaveBeenCalledTimes(2);
    expect(call.mock.calls[1]).toEqual(call.mock.calls[0]);
    expect([...host!.querySelectorAll("code")].map(e => e.textContent)).toEqual([
      first.submissionId, first.receipt.payload.artifactSha256, last.submissionId, payload.artifactSha256,
    ]);
    expect(host!.innerHTML).not.toContain(first.receipt.payload.principalId);
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
      expect(host!.innerHTML).not.toContain(payload.artifactSha256);
    });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it.each(["change", "remove"])("drops the numbers synchronously on session %s", async change => {
    mark("one");
    await render({ historyCall: () => history(pair) });
    await act(async () => toggle());
    expect(text()).toContain(payload.artifactSha256);
    act(() => {
      if (change === "change") mark("two");
      else localStorage.removeItem("ductus-session-current");
      window.dispatchEvent(new StorageEvent("storage", { key: "ductus-session-current" }));
      expect(host!.innerHTML).not.toContain(payload.artifactSha256);
    });
  });

  it.each(["close", "session", "hide"])("rejects a late response after %s", async reason => {
    mark("one");
    let release!: () => void;
    const wait = new Promise<void>(resolve => { release = resolve; });
    const slow = stubCall<HistoryCall>(async () => {
      await wait;
      return { ok: true, status: 200, body: pair };
    });
    await render({ historyCall: vi.fn().mockReturnValueOnce(history(pair)).mockReturnValue(slow) });
    await act(async () => toggle());
    expect(text()).toContain("Učitavam popis predaja.");
    await act(async () => {
      if (reason === "close") toggle();
      if (reason === "session") mark("two");
      if (reason === "hide") document.dispatchEvent(new Event("visibilitychange"));
      release();
    });
    expect(host!.innerHTML).not.toContain(payload.artifactSha256);
  });

  it.each(["principalId", "evidenceDomainId", "documentId", "assignmentId", "submissionId", "requestedAt"])(
    "does not bridge a different %s", async field => {
      mark("one");
      const changed = { ...payload, [field]: field === "requestedAt" ? first.receipt.payload.requestedAt : ASSIGNMENT.replace("a1", "f9") };
      const other = { ...pair, events: [first, { ...second, receipt: { ...second.receipt, payload: changed } }] };
      await render({ historyCall: vi.fn().mockReturnValueOnce(history(pair)).mockReturnValue(history(other)) });
      await act(async () => toggle());
      expect(text()).toContain("Potvrde nije moguće usporediti.");
      expect(host!.innerHTML).not.toContain(payload.artifactSha256);
    });

  it("does not restore the older attempt or offer a pair when the newer one was withdrawn", async () => {
    const withdrawal = { ...HISTORY.events[1] as object, attempt: 2, revision: last.revision,
      submissionId: last.submissionId, receipt: null, at: "2026-12-20T22:30:00.000Z" };
    await render({ historyCall: () => history({ ...pair, events: [...pair.events, withdrawal] }) });
    expect(text()).toContain("Povučena");
    expect(text()).toContain("Ranija predaja.");
    expect(text()).not.toContain("Trenutno važeća");
    expect(text()).not.toContain("Posljednja zabilježena predaja.");
    expect(host!.querySelector("[aria-current=true]")).toBeNull();
    expect(text()).not.toContain("Usporedi potvrde");
  });

  it("names the reader's own confirmation on a team's submission, withdrawn or not, and only there", async () => {
    const [first, withdrawal, second] = HISTORY.events as [object, object, object];
    const line = "Predaja tima. Vaša potvrda zabilježena je 20. 12. 2026. u 22:14.";
    const rows = () => [...host!.querySelectorAll("[data-testid=my-submissions] > li")].map((li) => li.textContent!.includes(line));
    const at = { teamConfirmedAt: "2026-12-20T21:14:05.123Z" };
    await render({ historyCall: () => history({ ...HISTORY, events: [{ ...first, ...at }, withdrawal, { ...second, teamConfirmedAt: null }] }) });
    expect(rows()).toEqual([false, true]);
    act(() => root!.unmount());
    host!.remove();
    await render({ historyCall: () => history(HISTORY) });
    expect(text()).not.toContain("Predaja tima");
  });

  it("hides both hashes after loss of access to the team's history", async () => {
    mark("one");
    const blocked = stubCall<HistoryCall>(async () => ({ ok: false, status: 403, code: "forbidden" }));
    const team = { ...pair, events: pair.events.map(e => ({ ...e, teamConfirmedAt: null })) };
    await render({ historyCall: vi.fn().mockReturnValueOnce(history(team)).mockReturnValue(blocked) });
    await act(async () => toggle());
    expect(text()).toContain("Potvrde nije moguće usporediti.");
    expect(host!.innerHTML).not.toContain(payload.artifactSha256);
  });
});
