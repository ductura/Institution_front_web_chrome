// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { DeclarationPort, TeacherDeclarationRead } from "../../../../../../src/client/declaration.ts";
import AiDeclarationSection from "./AiDeclarationSection";
import { aiDeclarationMessages as text } from "./messages.hr";
import { unavailableDeclarationPort } from "./ports";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

async function show(read: TeacherDeclarationRead | "default") {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const port: DeclarationPort = {
    readStudent: async () => ({ kind: "unavailable" }),
    confirm: async () => ({ kind: "unavailable" }),
    readTeacher: async () => read as TeacherDeclarationRead,
  };
  await act(async () => {
    root!.render(<AiDeclarationSection port={read === "default" ? unavailableDeclarationPort : port} submissionId="s1" />);
  });
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
});

const ready: TeacherDeclarationRead = {
  kind: "ready",
  confirmedAt: "28. 10. 2026.",
  assistantAllowed: true,
  uses: [{ purpose: "Provjera stila", provider: "Asistent Ducture", phase: "pisanje" }],
  transfers: [],
  conversations: [{
    conversationId: "c1", title: "Razgovor o uvodu", reason: "transfer", assistantName: "Asistent", throughSeq: 2,
    turns: [
      { seq: 1, author: "student", text: "Kako poboljšati uvod?" },
      { seq: 2, author: "assistant", text: "Počni konkretnom tvrdnjom." },
      { seq: 3, author: "student", text: "Poslije potvrde." },
    ],
  }],
  external: [],
};

describe("AiDeclarationSection", () => {
  it("says unavailable on a port with nothing to read and does not invent a declaration", async () => {
    const el = await show("default");
    expect(el.textContent).toContain("Izjava o korištenju generativne umjetne inteligencije");
    expect(el.textContent).toContain("Izjavu i priložene razgovore trenutačno nije moguće učitati.");
    expect(el.textContent).not.toContain("Pregledaj razgovor");
  });

  it("shows the no-use declaration", async () => {
    const el = await show({ kind: "no_use", confirmedAt: "28. 10. 2026." });
    expect(el.textContent).toContain("Izjava: AI alati nisu korišteni.");
  });

  it("shows the server's instant as a date and time, never as the raw ISO string", async () => {
    const el = await show({ kind: "no_use", confirmedAt: "2026-11-20T10:00:00.840255Z" });
    expect(el.textContent).toContain("Izjava potvrđena 20.11.2026. u 11:00");
    expect(el.textContent).not.toContain("2026-11-20T10");
  });

  it("shows the pending state", async () => {
    const el = await show({ kind: "pending" });
    expect(el.textContent).toContain("Dopuna na čekanju");
  });

  it("opens ch-h as a dialog up to the confirmed version and closes it", async () => {
    const el = await show(ready);
    const open = [...el.querySelectorAll("button")].find((b) => b.textContent === "Pregledaj razgovor")!;
    HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
    await act(async () => { open.click(); });
    const dialog = el.querySelector("dialog")!;
    expect(dialog.textContent).toContain("Razgovor 1, 28. 10. 2026.");
    expect(dialog.textContent).toContain("Točno kako je zabilježen; isti razgovor vidi i student.");
    expect(dialog.textContent).toContain("Počni konkretnom tvrdnjom.");
    expect(dialog.textContent).not.toContain("Poslije potvrde.");
    const close = [...dialog.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "Zatvori")!;
    await act(async () => { close.click(); });
    expect(el.querySelector("dialog")).toBeNull();
  });
});

describe("the declaration while the assignment hides its students' names (ARH-S8c)", () => {
  const withheld: TeacherDeclarationRead = {
    kind: "withheld", used: true, uses: [{ purpose: "Provjera stila", provider: "Ogledni alat", phase: "pisanje" }], conversations: 2, files: 1,
  };

  it("shows what was declared, counts what opens later and offers nothing to open", async () => {
    const el = await show(withheld);
    for (const line of [text.withheldUsed, "Provjera stila", "Ogledni alat, pisanje", text.withheldText, text.withheldLater(2, 1)]) {
      expect(el.textContent).toContain(line);
    }
    expect(el.querySelectorAll('[data-part="withheld-declaration"] :is(a, button)')).toHaveLength(0);
  });

  it("without tools and attachments says only that", async () => {
    const el = await show({ kind: "withheld", used: false, uses: [], conversations: 0, files: 0 });
    expect(el.querySelector('[data-part="withheld-declaration"]')!.textContent).toBe(text.withheldNotUsed + text.withheldLater(0, 0));
  });
});
