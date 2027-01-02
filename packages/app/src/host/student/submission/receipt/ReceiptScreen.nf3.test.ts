// @vitest-environment jsdom
// NF-3 PR-11, PR-12, PR-18 on step 5: what was submitted, the summary that opens with the focus on it,
// one "Sačuvaj potvrdu" with the PDF only, and the fingerprint read as one string. Invented data only.
import { qrPath } from "../../../account/qr";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CURRENT_KEY, ENDED_KEY, endSessions } from "../../../../../../../src/client/session-marks";
import type { ReceiptRead } from "../../../../../../../src/components/predaja/ReceiptPanel";
import ReceiptScreen from "./ReceiptScreen";
import SubmittedReceipt, { type SubmittedPorts } from "./SubmittedReceipt";
import { rememberWarnings } from "../length/submitted-warnings";
import { receiptText as t } from "./messages.hr";
import type { PdfOutcome } from "./pdf";

const saved = vi.fn();
vi.mock("../../../../../../../src/components/editor/EarlierDraft", () => ({ downloadBlob: (...args: unknown[]) => saved(...args) }));
const signIn = vi.fn();
vi.mock("../../../../../../../src/client/api", async (actual) => ({ ...(await actual<object>()), goToSignIn: (...args: unknown[]) => signIn(...args) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HEX = "0123456789abcdef".repeat(4);
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";
const RECEIPT = {
  kind: "potvrdeno",
  receipt: { payload: {
    submissionId: "5b1f0c7e-3d2a-4c8e-9a41-0f6e2d7b8c13", assignmentId: ASSIGNMENT, requestedAt: "2026-11-12T20:15:00.123456Z",
    dueAt: "2026-11-12T22:00:00.000000Z", signedAt: "2026-11-12T20:16:00.000000Z", afterDeadline: false,
    documentId: "izmisljeni-dokument-1", evidenceRecord: "continuous", artifactSha256: HEX, revision: 3, assignmentVersion: 1,
  } },
} as unknown as Extract<ReceiptRead, { kind: "potvrdeno" }>;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });

async function render(element: ReturnType<typeof createElement>) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(element));
  await settle();
  return host;
}
const screen = (props: Partial<Parameters<typeof ReceiptScreen>[0]> = {}) =>
  createElement(ReceiptScreen, { read: RECEIPT, retryHref: "/r", workHref: "/w", homeHref: "/", ...props });
const summaryButton = () => host!.querySelector<HTMLButtonElement>('button[type="button"][aria-controls="sb-sum-h"]')!;
const link = (name: string) => [...host!.querySelectorAll("a")].find((a) => a.textContent === name)!;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  saved.mockReset();
  signIn.mockReset();
});

describe("S-08 K1, K2: the fingerprint", () => {
  it("is not shown in any form: the note and the button that copies it stay", async () => {
    const el = await render(screen());
    expect(el.textContent).not.toContain(HEX);
    expect(el.textContent).not.toContain(HEX.slice(0, 4));
    expect(el.querySelector("[aria-hidden=true] code, .visually-hidden:not([role=status])")).toBeNull();
    expect(el.textContent).toContain(t.fingerprintNote);
    expect([...el.querySelectorAll("button")].map((b) => b.textContent)).toContain(t.copy);
  });

  it("copies the whole string to the clipboard and says so in the toast", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const el = await render(screen());
    await act(async () => [...el.querySelectorAll("button")].find((b) => b.textContent === t.copy)!.click());
    expect(writeText).toHaveBeenCalledWith(HEX);
    expect(el.textContent).toContain(t.copiedToast);
  });
});

describe("PR-11: what was submitted and the summary", () => {
  it("lists the lines it is given under „Što je predano”", async () => {
    const el = await render(screen({ given: ["Verzija teksta: V3", "Riječi: 3"] }));
    const block = el.querySelector("#sb-given")!;
    expect(block.querySelector("h3")?.textContent).toBe(t.givenTitle);
    expect([...block.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Verzija teksta: V3", "Riječi: 3"]);
  });

  it("opening the summary brings it in, puts the focus on its title and says so", async () => {
    const scroll = vi.fn();
    const summary = createElement("section", { "aria-labelledby": "sb-sum-h" }, createElement("h2", {
      id: "sb-sum-h", ref: (node: HTMLHeadingElement | null) => { if (node) node.scrollIntoView = scroll; },
    }, "Sažetak procesa"));
    const el = await render(screen({ summary }));
    expect(el.querySelector("#sb-sum-h")).toBeNull();
    const open = summaryButton();
    expect(open?.textContent).toBe(t.openSummary);
    expect(open.getAttribute("aria-expanded")).toBe("false");
    await act(async () => open.click());
    const heading = el.querySelector<HTMLElement>("#sb-sum-h")!;
    expect(document.activeElement).toBe(heading);
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: "center" });
    expect(open.textContent).toBe(t.closeSummary);
    expect(open.getAttribute("aria-expanded")).toBe("true");
    expect([...el.querySelectorAll("[role=status]")].map((n) => n.textContent)).toContain(t.summaryOpened);
  });
});

describe("PR-12: „Sačuvaj potvrdu”", () => {
  it("one section with the PDF only: no package for the registrar, no portable record", async () => {
    const el = await render(screen());
    const save = el.querySelector("#sb-save")!;
    expect(save.querySelector("h2")?.textContent).toBe(t.saveTitle);
    expect(save.textContent).toContain(t.saveLead);
    expect([...save.querySelectorAll("a")].map((a) => a.textContent)).toEqual([t.pdf]);
    expect(el.textContent).not.toMatch(/referad|Prenosivi zapis|ZIP/u);
  });

  it("distinguishes keeping the PDF from the public online check of one submission", async () => {
    const el = await render(screen({ checkHref: "/provjera" }));
    const save = el.querySelector("#sb-save")!;
    expect(save.textContent).toContain("PDF možete čitati bez mreže.");
    expect(save.textContent).toContain("Svatko tko ima QR kod");
    expect(save.textContent).toContain("Za provjeru je potrebna mrežna veza.");
    expect(save.textContent).toContain("oznaku ključa");
    expect(save.textContent).toContain("vrijeme predaje i potpisa");
    expect(el.textContent).toContain("Poslužitelj provjerava potpis potvrde.");
    expect(el.textContent).toContain("Provjera kodom ne prikazuje rad, ne uspoređuje Vašu datoteku i ne utvrđuje autorstvo");
    expect(el.textContent).toContain("Kod se odnosi samo na jednu predaju.");
    expect(el.textContent).toContain("povučete predaju ili nastavnik vrati rad na doradu");
    expect(el.textContent).toContain("više ne potvrđuje tu predaju");
    expect(saved).not.toHaveBeenCalled();
  });

  it.each(["other", "none", "left", "hidden", "expired"] as const)("drops late receipt actions when the view changes (%s)", async (reason) => {
    let finish!: (answer: PdfOutcome) => void;
    const loadPdf = vi.fn(() => new Promise<PdfOutcome>((resolve) => { finish = resolve; }));
    await render(screen({ loadPdf }));
    await act(async () => link(t.pdf).click());
    expect(loadPdf).toHaveBeenCalledTimes(1);
    const payload = { ...RECEIPT.receipt.payload, submissionId: "5b1f0c7e-3d2a-4c8e-9a41-0f6e2d7b8c14" };
    const next = { ...RECEIPT, receipt: { ...RECEIPT.receipt, payload } };
    await act(async () => {
      if (reason === "other" || reason === "expired") root!.render(screen({ read: next, loadPdf }));
      if (reason === "none") root!.render(null);
      if (reason === "left") window.dispatchEvent(new Event("pagehide"));
      if (reason === "hidden") document.dispatchEvent(new Event("visibilitychange"));
    });
    const blob = new Blob(["%PDF"]);
    await act(async () => finish(reason === "expired" ? { kind: "signedOut" } : { kind: "ok", blob, filename: "old.pdf" }));
    expect(saved).not.toHaveBeenCalled();
    expect(signIn).not.toHaveBeenCalled();
    if (reason !== "none") {
      await act(async () => link(t.pdf).click());
      await act(async () => finish({ kind: "ok", blob, filename: "new.pdf" }));
      expect(saved).toHaveBeenCalledTimes(1);
      expect(saved).toHaveBeenCalledWith(blob, "new.pdf");
    }
  });

  it.each([true, false])("stops a late PDF and further requests after sign-out in another tab (event %s)", async (notify) => {
    localStorage.setItem(CURRENT_KEY, JSON.stringify({ tag: "receipt-session", at: 1 }));
    try {
      let finish!: (answer: PdfOutcome) => void;
      const loadPdf = vi.fn(() => new Promise<PdfOutcome>((resolve) => { finish = resolve; }));
      await render(screen({ loadPdf }));
      await act(async () => link(t.pdf).click());
      expect(endSessions(localStorage, ["receipt-session"])).toBe(true);
      if (notify) await act(async () => { window.dispatchEvent(new Event("storage")); });
      await act(async () => finish({ kind: "ok", blob: new Blob(["%PDF"]), filename: "old.pdf" }));
      expect(saved).not.toHaveBeenCalled();
      await act(async () => link(t.pdf).click());
      expect(loadPdf).toHaveBeenCalledTimes(1);
    } finally {
      localStorage.removeItem(CURRENT_KEY);
      localStorage.removeItem(ENDED_KEY);
    }
  });

  it("saves the server's PDF under its name", async () => {
    const blob = new Blob(["%PDF"], { type: "application/pdf" });
    const loadPdf = vi.fn(async (): Promise<PdfOutcome> => ({ kind: "ok", blob, filename: "potvrda-predaje.pdf" }));
    await render(screen({ loadPdf }));
    await act(async () => link(t.pdf).click());
    await settle();
    expect(loadPdf).toHaveBeenCalledWith(ASSIGNMENT);
    expect(saved).toHaveBeenCalledWith(blob, "potvrda-predaje.pdf");
  });

  it("draws a code that opens the public check of this receipt", async () => {
    const el = await render(screen({ checkHref: "/provjera" }));
    const code = el.querySelector(`svg[aria-label="${t.qrRealLabel}"] path`);
    const href = link(t.verifyOpen).getAttribute("href") ?? "";
    expect(href).toContain("#r=");
    expect(code?.getAttribute("d")).toBe(qrPath(new URL(href, window.location.origin).href).d);
    expect(el.textContent).toContain(t.qrRealNote);
    expect(el.textContent).not.toContain(t.qrNote);
  });

  it("without the check page keeps the sample and says where the QR code is, and shows no problem before a click", async () => {
    const el = await render(screen());
    expect(el.textContent).toContain(t.qrNote);
    expect([...el.querySelectorAll("[role=alert]")].filter((n) => n.textContent !== "")).toEqual([]);
  });

  it("a file the browser cannot save is the same alert, not a silent success", async () => {
    saved.mockImplementationOnce(() => { throw new Error("no space"); });
    const el = await render(screen({ loadPdf: async () => ({ kind: "ok", blob: new Blob(["%PDF"]), filename: "potvrda-predaje.pdf" }) }));
    await act(async () => link(t.pdf).click());
    await settle();
    expect([...el.querySelectorAll("[role=alert]")].map((n) => n.textContent).filter((text) => text !== "")).toEqual([t.downloadFailed]);
  });

  it("a failed download is one alert; a new try clears it", async () => {
    let answer: PdfOutcome = { kind: "failed" };
    const el = await render(screen({ loadPdf: async () => answer }));
    await act(async () => link(t.pdf).click());
    await settle();
    // The toast region keeps its own empty alert region on the page; only the download's alert speaks.
    const alerts = () => [...el.querySelectorAll("[role=alert]")].map((n) => n.textContent).filter((text) => text !== "");
    expect(alerts()).toEqual([t.downloadFailed]);
    answer = { kind: "ok", blob: new Blob(["%PDF"]), filename: "potvrda-predaje.pdf" };
    await act(async () => link(t.pdf).click());
    await settle();
    expect(alerts()).toEqual([]);
    expect(saved).toHaveBeenCalledTimes(1);
  });

  it("a signed-out answer goes to the sign-in and back", async () => {
    await render(screen({ loadPdf: async () => ({ kind: "signedOut" }) }));
    await act(async () => link(t.pdf).click());
    await settle();
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(saved).not.toHaveBeenCalled();
  });
});

describe("PR-11: SubmittedReceipt reads what the receipt stands for", () => {
  const ports = (revision: number): SubmittedPorts => ({
    readWork: async () => ({ kind: "ready", documentId: "izmisljeni-dokument-1", revision, snapshot: { hash: HEX, head: "b".repeat(64), submitted: true }, nodes: [{ children: [{ text: "Ogledni tekst od pet riječi." }] }] }) as never,
    readSummary: async () => ({ kind: "unavailable" }),
    listNotes: async () => ({ ok: true, status: 200, body: { notes: [{ id: "n1", text: "Ogledna napomena.", createdAt: "2026-11-04T10:00:00.000Z" }] } }),
    gate: async () => ({ kind: "confirmed", detail: "bound", confirmedAt: "2026-11-04T10:00:00.000000Z" }),
    readCode: async () => ({ kind: "ok", code: "DK7M-4Q9P-X2HT-R8VN" }),
  });
  const lines = () => [...host!.querySelectorAll("#sb-given li")].map((li) => li.textContent);

  it("the version, the words of that version, the declaration and the notes", async () => {
    await render(createElement(SubmittedReceipt, { read: RECEIPT, retryHref: "/r", workHref: "/w", homeHref: "/", ports: ports(3), onSignIn: () => undefined }));
    expect(host!.querySelector('a[href="#povijest-predaja"]')?.textContent).toBe("Moje predaje");
    expect(lines()).toEqual(["Verzija teksta: V3", "Riječi: 5", "Izjava: potvrđena 4. 11. 2026. u 11:00", "Napomene uz rad: 1"]);
  });

  it("shows the server's word range warnings of the submission just made, and none on another receipt (IDE-F3-WEB-PREDAJA-BLOK)", async () => {
    const show = () => render(createElement(SubmittedReceipt, { read: RECEIPT, retryHref: "/r", workHref: "/w", homeHref: "/", ports: ports(3), onSignIn: () => undefined }));
    rememberWarnings({ kind: "predano", receipt: RECEIPT.receipt, warnings: [{ rule: "word_min", required: 10, actual: 5 }] });
    let view = await show();
    expect(view.querySelector("[data-word-range=low]")?.textContent)
      .toBe("Premalo riječi. Predana verzija ima 5 riječi, a zadatak traži najmanje 10 riječi. Nedostaje 5 riječi. Rad je predan.");
    act(() => root?.unmount());
    rememberWarnings({ kind: "predano", receipt: RECEIPT.receipt });
    view = await show();
    expect(view.querySelector("[data-word-range]")).toBeNull();
  });

  it("keeps the submitted replay visible and groups the other links behind a keyboard disclosure", async () => {
    const view = await render(createElement(SubmittedReceipt, {
      read: RECEIPT, retryHref: "/r", workHref: "/w", homeHref: "/", ports: ports(3), onSignIn: () => undefined,
    }));
    const tools = view.querySelector<HTMLElement>('nav[aria-label="Alati predanog rada"]')!;
    const toggle = view.querySelector<HTMLButtonElement>(`button[aria-controls="${tools.id}"]`)!;
    expect(toggle.textContent).toBe("Više");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(tools.hidden).toBe(true);
    expect(link("Reprodukcija predane verzije").closest("[hidden]")).toBeNull();
    act(() => toggle.click());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(tools.hidden).toBe(false);
    expect([...tools.querySelectorAll("a")].map(a => a.getAttribute("href"))).toEqual([
      "/w/reprodukcija?iz=receipt", "/w", "/w/podrijetlo-teksta", "#potvrda-rada", "#povijest-predaja",
    ]);
    const history = link("Moje predaje");
    history.focus();
    act(() => { history.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(tools.hidden).toBe(true);
    expect(document.activeElement).toBe(toggle);
  });

  it("S-08: the code the server issued is the first row; a failed read leaves no row", async () => {
    await render(createElement(SubmittedReceipt, { read: RECEIPT, retryHref: "/r", workHref: "/w", homeHref: "/", ports: ports(3), onSignIn: () => undefined }));
    expect(host!.textContent).toContain("Kod potvrde");
    expect(host!.textContent).toContain("DK7M-4Q9P-X2HT-R8VN");
    await render(createElement(SubmittedReceipt, { read: RECEIPT, retryHref: "/r", workHref: "/w", homeHref: "/", ports: { ...ports(3), readCode: async () => ({ kind: "unavailable" as const }) }, onSignIn: () => undefined }));
    expect(host!.textContent).not.toContain("Kod potvrde");
  });

  it.each([[3, 2, true], [4, 2, false], [3, 19, false]] as const)("checks revision V%i and session day %i against the receipt", async (revision, date, matches) => {
    const items = [1, date].map(n => ({
      from: `2026-11-${String(n).padStart(2, "0")}T08:00:00.000Z`, to: `2026-11-${String(n).padStart(2, "0")}T08:15:00.000Z`,
    }));
    const readSummary = async () => ({ kind: "ok", summary: { sessions: { items }, gaps: { items: [] } } }) as never;
    const view = await render(createElement(SubmittedReceipt, { read: RECEIPT, retryHref: "/r", workHref: "/w",
      homeHref: "/", ports: { ...ports(revision), readSummary }, onSignIn: () => undefined }));
    const overview = view.querySelector('[aria-label="Pregled predanog rada"]')!;
    expect(overview.textContent).toContain("Predana verzija V3");
    expect(link("Reprodukcija aktualnog rada").getAttribute("href")).toBe("/w/reprodukcija?iz=receipt");
    expect(link("Reprodukcija predane verzije").getAttribute("href")).toBe("/w/reprodukcija?iz=receipt&promjena=0&predano=3");
    expect(!!overview.querySelector("select")).toBe(matches);
    if (matches) {
      act(() => overview.querySelector<HTMLButtonElement>("button[aria-pressed]")!.click());
      expect(link("Pokreni sesiju").getAttribute("href")).toBe("/w/reprodukcija?iz=receipt&sesija=2026-11-01T08%3A00%3A00.000Z&predano=3");
    }
  });

  it("pins the summary replay to the receipt even after the working revision changes", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 503 }));
    try {
      const readSummary = async () => ({ kind: "ok", summary: {
        summaryFormat: "ductus-process-summary-v1", recordState: "complete",
        sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 1,
          items: [{ from: "2026-11-01T08:00:00.000Z", to: "2026-11-01T08:15:00.000Z" }] },
        pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [] },
        gaps: { evidenceKind: "observed", items: [] },
      } }) as never;
      await render(createElement(SubmittedReceipt, { read: RECEIPT, retryHref: "/r", workHref: "/w",
        homeHref: "/", ports: { ...ports(4), readSummary }, onSignIn: () => undefined }));
      expect(summaryButton()?.textContent).toBe(t.openSummary);
      await act(async () => summaryButton().click());
      expect(host!.querySelector("[data-fact]")).toBeNull();
      expect(link("Otvori reprodukciju i sve detalje").getAttribute("href")).toBe("/w/reprodukcija?iz=receipt&predano=3");
    } finally { vi.unstubAllGlobals(); }
  });

  it.each([{ documentId: "drugi-dokument" }, { artifactSha256: "a".repeat(64) }])(
    "never attributes a previous word count to a different receipt at the same revision (%o)", async (change) => {
      const shown = ports(3);
      const screen = { retryHref: "/r", workHref: "/w", homeHref: "/", ports: shown, onSignIn: () => undefined };
      await render(createElement(SubmittedReceipt, { ...screen, read: RECEIPT }));
      expect(lines()[1]).toBe("Riječi: 5");
      const read = { ...RECEIPT, receipt: { ...RECEIPT.receipt, payload: { ...RECEIPT.receipt.payload, ...change } } };
      await render(createElement(SubmittedReceipt, { ...screen, read }));
      expect(lines()[1]).toBe(t.givenWordsUnknown);
      expect(host!.querySelector("[data-fact]")).toBeNull();
    },
  );

  it("the words of another revision are not counted as submitted", async () => {
    await render(createElement(SubmittedReceipt, { read: RECEIPT, retryHref: "/r", workHref: "/w", homeHref: "/", ports: ports(4), onSignIn: () => undefined }));
    expect(lines()[1]).toBe(t.givenWordsUnknown);
  });
});

describe("the receipt of a work without a receipt", () => {
  it("says it was not submitted, once", async () => {
    const el = await render(screen({ read: { kind: "none" } as ReceiptRead }));
    expect(el.textContent).toContain(t.empty);
  });
  it("adds no 'not submitted' message when the submission was withdrawn (the withdrawal notice speaks)", async () => {
    const el = await render(screen({ read: { kind: "none" } as ReceiptRead, withdrawn: true }));
    expect(el.textContent).not.toContain(t.empty);
    expect(link(t.toWork).getAttribute("href")).toBe("/w");
  });
});

it("presents the signed receipt as labelled rows without a panel and keeps the PDF near the code", async () => {
  const view = await render(screen({ code: "DK7M-TEST" }));
  const section = view.querySelector('section[aria-labelledby="sb-h"]')!;
  expect(section.matches(".panel")).toBe(false);
  expect(section.querySelector("dl dt")?.textContent).toBe(t.code);
  expect(section.querySelector("dl dd")?.textContent).toBe("DK7M-TEST");
  expect(section.textContent!.indexOf(t.pdf)).toBeLessThan(section.textContent!.indexOf(t.fingerprintTitle));
});
