// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

const id = "00000000-0000-4000-8000-0000000000a1";
const router = { replace: vi.fn(), push: vi.fn() };
const api = vi.fn(async (op: string) => {
  const assignment = { id, title: "Ogledna tablica", dueAt: "2999-12-01T10:00:00Z", noticeFirst: false, workKind: "spreadsheet" };
  if (op === "student.assignments.get") return { ok: true, status: 200, body: { courses: [{ name: "Kolegij", assignments: [assignment] }] } };
  if (op === "student.assignment-work.get") return { ok: true, status: 200, body: { assignments: [{ assignmentId: id, workState: "in_progress" }] } };
  return { ok: false, status: 404 };
});
vi.mock("next/navigation", () => ({ useRouter: () => router, notFound: vi.fn() }));
vi.mock("../../../context", () => ({ useHost: () => ({ base: "" }) }));
vi.mock("../../../../../../../src/client/api", async (orig) => ({ ...(await orig<object>()), createApi: () => api }));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
it("opens the spreadsheet submission from the assignment kind, including when its content cannot be read", async () => {
  read.mockResolvedValue({ kind: "unavailable" }); gate.mockResolvedValue({ kind: "missing" });
  const { SubmitStepPage } = await import("../index");
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => { root.render(h(SubmitStepPage, { assignmentId: id })); });
  expect(document.body.textContent).toContain("Stanje tablice");
});

const send = vi.fn();
const read = vi.fn();
const lock = vi.fn();
const gate = vi.fn();
const fresh = vi.fn();
const current = vi.fn();
vi.mock("./submit-model", async (orig) => ({
  ...(await orig<object>()), readTarget: () => read(), withSettledSheet: (_id: string, run: () => Promise<unknown>) => lock() ?? run(),
}));
vi.mock("../../../../../../../src/client/submission", async (orig) => ({
  ...(await orig<object>()), submitWork: (...args: unknown[]) => send(...args),
}));
vi.mock("../summary/declaration-gate", async (orig) => ({ ...(await orig<object>()), serverGate: () => gate() }));
vi.mock("../submit/retry-halt", async (orig) => ({
  ...(await orig<object>()),
  useRetryHalt: () => ({ current: { current: () => true, signal: new AbortController().signal, sameSession: current } }),
}));

const target = { kind: "ready", assignmentId: id, documentId: "ogled", revision: 3, hash: "a", head: "b", sequence: 3,
  summary: { sheets: 1, filledCells: 2, formulas: 1 } };
const button = (dialog = false) => [...document.querySelectorAll("button")].find((b) =>
  b.textContent === "Predaj rad" && !!b.closest("dialog") === dialog);
const press = (dialog = false) => act(async () => { button(dialog)!.click(); });
async function mount(timing: import("../submit/timing").Timing = { kind: "open" }) {
  const { default: SheetSubmit } = await import("./SheetSubmit");
  gate.mockResolvedValue({ kind: "confirmed" });
  fresh.mockResolvedValue(timing);
  current.mockResolvedValue(true);
  read.mockResolvedValue(target);
  lock.mockReset();
  send.mockReset().mockResolvedValue({ kind: "nepoznato" });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => { root.render(h(SheetSubmit, {
    assignmentId: id, title: "Ogled", dueAt: "2099-01-01T10:00:00Z", timing, refreshTiming: fresh, onReload: vi.fn(),
  })); });
}

it("announces the local check before consent and submission only after consent", async () => {
  await mount();
  let checked!: () => void;
  lock.mockReturnValueOnce(new Promise((resolve) => { checked = () => resolve("show"); }));
  const trigger = button()!;
  trigger.focus();
  await act(async () => { trigger.click(); trigger.click(); });
  expect(trigger.textContent).toBe("Predaj rad");
  expect(document.querySelector("[role=status]")?.textContent).toBe("Provjeravam tablicu…");
  expect(trigger.getAttribute("aria-disabled")).toBe("true");
  expect(document.body.textContent).not.toContain("Predaja u tijeku");
  expect(document.activeElement).toBe(trigger);
  expect(lock).toHaveBeenCalledTimes(1);
  expect(send).not.toHaveBeenCalled();
  await act(async () => { checked(); });
  expect(trigger.textContent).toBe("Predaj rad");
  expect(document.querySelector("dialog")).not.toBeNull();
  expect(send).not.toHaveBeenCalled();
  await act(async () => { document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })); });
  expect(document.activeElement).toBe(trigger);
  expect(document.querySelector("dialog")).toBeNull();
  expect(send).not.toHaveBeenCalled();

  await press();
  let finish!: () => void;
  send.mockReturnValueOnce(new Promise((resolve) => { finish = () => resolve({ kind: "nepoznato" }); }));
  const confirm = button(true)!;
  await act(async () => { confirm.click(); confirm.click(); });
  expect(send).toHaveBeenCalledTimes(1);
  expect(confirm.textContent).toBe("Predaj rad");
  expect(document.querySelector("dialog [role=status]")?.textContent).toContain("Predaja u tijeku…");
  await act(async () => { finish(); });
});

it("reports an unavailable local check without suggesting a submission was attempted", async () => {
  await mount();
  lock.mockRejectedValueOnce(new Error("lock unavailable"));
  await press();
  expect(document.body.textContent).toContain("Nije moguće provjeriti ima li na ovom uređaju nepotvrđenih izmjena tablice.");
  expect(send).not.toHaveBeenCalled();
});

it("requires a second click and submits only the named revision once, even under a double click", async () => {
  await mount();
  await press();
  expect(document.querySelector("dialog")?.textContent).toContain("V3");
  expect(send).not.toHaveBeenCalled();
  await act(async () => { button(true)!.click(); button(true)!.click(); });
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0]).toEqual({ assignmentId: id, documentId: "ogled", revision: 3, attemptId: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) });
  expect(button()).toBeUndefined();
});

it.each(["pending", "busy", "unknown"])("does not offer a confirmation when the device is %s", async (state) => {
  await mount();
  lock.mockReturnValue(state);
  await press();
  expect(button(true)).toBeUndefined();
  expect(send).not.toHaveBeenCalled();
});

it.each(["local", "revision", "declaration", "late", "session"])("reviews the %s again before sending", async (change) => {
  await mount();
  await press();
  if (change === "local") lock.mockReturnValue("pending");
  if (change === "revision") read.mockResolvedValue({ ...target, revision: 4 });
  if (change === "declaration") gate.mockResolvedValue({ kind: "missing" });
  if (change === "late") fresh.mockResolvedValue({ kind: "late", dueAt: "2020-01-01T10:00:00Z" });
  if (change === "session") current.mockResolvedValue(false);
  await press(true);
  expect(send).not.toHaveBeenCalled();
  expect(button(true)).toBeUndefined();
});

it("requires separate consent for a late submission", async () => {
  await mount({ kind: "late", dueAt: "2020-01-01T10:00:00Z" });
  await press();
  await press(true);
  expect(send).not.toHaveBeenCalled();
  await act(async () => { document.querySelector<HTMLInputElement>("dialog input")!.click(); });
  await press(true);
  expect(send).toHaveBeenCalledTimes(1);
});

it("keeps a closed deadline closed", async () => {
  await mount({ kind: "forbidden", dueAt: "2020-01-01T10:00:00Z" });
  await press();
  expect(button(true)).toBeUndefined();
  expect(send).not.toHaveBeenCalled();
});

it("does not submit if the browser goes offline while the dialog is open", async () => {
  await mount();
  await press();
  const status = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  try {
    await act(async () => { window.dispatchEvent(new Event("offline")); });
    await press(true);
    expect(send).not.toHaveBeenCalled();
  } finally { status.mockRestore(); }
});

it("keeps the confirmed dialog locked during revalidation without announcing a transfer", async () => {
  await mount();
  await press();
  let resolve!: (ok: boolean) => void;
  current.mockReturnValueOnce(new Promise<boolean>((done) => { resolve = done; }));
  const dialog = document.querySelector("dialog")!;
  const confirm = button(true)!;
  await act(async () => { confirm.click(); confirm.click(); });
  expect(confirm.textContent).toBe("Predaj rad");
  expect(dialog.querySelector("[role=status]")?.textContent).toContain("Provjeravam tablicu…");
  expect(document.body.textContent).not.toContain("Predaja u tijeku");
  await act(async () => { dialog.dispatchEvent(new Event("cancel", { cancelable: true })); confirm.click(); });
  expect(dialog.open).toBe(true);
  expect(send).not.toHaveBeenCalled();
  await act(async () => { resolve(true); });
  expect(send).toHaveBeenCalledTimes(1);
});

it.each(["lock", "session", "submission"])("distinguishes a failure in %s after consent", async (step) => {
  await mount();
  await press();
  const failure = new Error("unavailable");
  if (step === "lock") lock.mockRejectedValueOnce(failure);
  if (step === "session") current.mockRejectedValueOnce(failure);
  if (step === "submission") send.mockRejectedValueOnce(failure);
  await press(true);
  expect(document.querySelector("dialog")).toBeNull();
  expect(send).toHaveBeenCalledTimes(step === "submission" ? 1 : 0);
  if (step === "submission") expect(document.body.textContent).toContain("Rad je možda predan.");
  else {
    expect(document.body.textContent).not.toContain("Rad je možda predan.");
    expect(document.body.textContent).toContain("Nije moguće provjeriti");
  }
});

it.each([false, true])("announces one check even with focus on Back (dialog: %s)", async (inside) => {
  await mount();
  if (inside) await press();
  const submit = button(inside)!;
  const back = submit.parentElement!.querySelectorAll("button");
  const other = [...back].find((item) => item !== submit)!;
  const area = submit.closest(inside ? "dialog" : "section")!;
  const status = area.querySelector("[role=status]");
  let finish!: () => void;
  lock.mockReturnValueOnce(new Promise((resolve) => { finish = () => resolve("busy"); }));
  other.focus();
  await act(async () => { submit.click(); });
  expect(document.activeElement).toBe(other);
  expect(submit.textContent).toBe("Predaj rad");
  expect(status?.textContent).toContain("Provjeravam tablicu…");
  expect(status?.closest('[aria-busy="true"]')).toBeNull();
  expect(area.textContent?.match(/Provjeravam tablicu/g)).toHaveLength(1);
  expect(send).not.toHaveBeenCalled();
  await act(async () => { finish(); });
});

it("focuses the outcome heading and announces the entire spreadsheet refusal once", async () => {
  await mount();
  send.mockResolvedValueOnce({ kind: "greska", code: "stale_revision", currentRevision: 4 });
  await press();
  await press(true);
  expect(document.body.textContent).toContain("novija verzija tablice");
  expect(document.body.textContent).not.toContain("verzija teksta");
  await new Promise<void>((done) => requestAnimationFrame(() => done()));
  const heading = document.querySelector("h1");
  expect(heading?.textContent).toBe("Predaja nije prihvaćena");
  expect(heading?.getAttribute("tabindex")).toBe("-1");
  expect(document.activeElement).toBe(heading);
  expect(document.querySelectorAll("[role=alert]")).toHaveLength(1);
  const alert = document.querySelector("[role=alert]");
  expect(alert?.textContent).toBe("Rad nije predan. Na poslužitelju je novija verzija tablice. Učitajte je ponovno i provjerite prije predaje.");
  expect(document.getElementById("submission-outcome")).toBe(alert);
  expect(document.body.textContent).toContain("Učitaj ponovno");
  expect(button()).toBeUndefined();
  expect(send).toHaveBeenCalledTimes(1);
});

it("retains the original paragraph focus for other spreadsheet refusals", async () => {
  await mount();
  send.mockResolvedValueOnce({ kind: "greska", code: "not_open" });
  await press();
  await press(true);
  // The committed refusal must already have focus, even before another frame.
  const outcome = document.getElementById("submission-outcome");
  expect(outcome?.tagName).toBe("P");
  expect(document.activeElement).toBe(outcome);
  await new Promise<void>((done) => requestAnimationFrame(() => done()));
  expect(document.activeElement).toBe(document.getElementById("submission-outcome"));
  expect(document.body.textContent).not.toContain("novija verzija tablice");
});
