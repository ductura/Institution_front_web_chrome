// @vitest-environment jsdom
// WEB-PRILOZI-ISTR: the "Prilozi" card of the editor over a fake port: list, add (file + description), the edit
// with its version, a conflict that reloads, refusals with their message, and the read-only package once submitted.
import { StrictMode, act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AttachmentsCard } from "./AttachmentsCard";
import { ASSIGNMENT, attachment, listing } from "./fixtures";
import { attachmentsHr as t } from "./messages.hr";
import type { Listing } from "./model";
import type { AttachmentsPort, ListRead, WriteResult } from "./port";

// GR-85: outside the writing page there is no document provider; the last test stands one in.
const doc = vi.hoisted(() => ({ editor: null as object | null, phase: "ready", unconfirmed: false, state: null as string | null, awaitingReply: false }));
vi.mock("@/components/editor/LocalDocument", () => ({
  useLocalEditorIfAny: () => doc.editor,
  useLocalSaveRead: () => ({ phase: doc.phase, state: doc.state, awaitingReply: doc.awaitingReply }),
  useLocalUnconfirmed: () => ({ unconfirmed: doc.unconfirmed }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; doc.editor = null; doc.phase = "ready"; doc.unconfirmed = false; doc.state = null; doc.awaitingReply = false; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

function fakePort(reads: ListRead[], writes: WriteResult[] = []) {
  const calls = { list: 0, add: [] as unknown[][], describe: [] as unknown[][] };
  const port: AttachmentsPort = {
    list: async () => { calls.list += 1; return reads[Math.min(calls.list - 1, reads.length - 1)]!; },
    add: async (...args) => { calls.add.push(args); return writes.shift() ?? { kind: "refused", reason: "failed" }; },
    describe: async (...args) => { calls.describe.push(args); return writes.shift() ?? { kind: "refused", reason: "failed" }; },
    file: async () => ({ kind: "unavailable" }),
  };
  return { port, calls };
}

const ready = (l: Listing): ListRead => ({ kind: "ready", listing: l });
const settle = async () => { for (let i = 0; i < 5; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

// ED-RAD-POPIS: the card is one row of the Rad tab; its list and form are in the dialog the row opens. mount() opens it
// (unless `open` is false) and returns the body, so the dialog is searched as well as the row.
async function mount(port: AttachmentsPort, readOnly = false, onSignedOut = () => {}, strict = false, open = true) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const card = h(AttachmentsCard, { assignmentId: ASSIGNMENT, readOnly, port, onSignedOut });
  await act(async () => { root?.render(strict ? h(StrictMode, null, card) : card); });
  await settle();
  if (open) await openRow();
  return document.body;
}
const openRow = async () => {
  const row = [...document.body.querySelectorAll("button")].find((b) => b.querySelector("b")?.textContent === t.title);
  if (row !== undefined && !row.disabled) { await act(async () => { row.click(); }); await settle(); }
};

const button = (host: HTMLElement, name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);
const field = (host: HTMLElement, label: string) => {
  const l = [...host.querySelectorAll("label")].find((x) => x.textContent?.trim().startsWith(label));
  const id = l?.getAttribute("for");
  return (id ? host.querySelector(`#${CSS.escape(id)}`) : l?.querySelector("input,textarea,select")) as HTMLInputElement | HTMLTextAreaElement | null;
};
const type = async (el: HTMLInputElement | HTMLTextAreaElement | null, value: string) => {
  if (el === null) throw new Error("no field");
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const click = async (b: HTMLButtonElement | undefined) => {
  if (b === undefined) throw new Error("no button");
  await act(async () => { b.click(); });
  await settle();
};
const submit = async (host: HTMLElement) => {
  await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await settle();
};

describe("Prilozi card", () => {
  it("lists the attachments with their reference and offers to add one", async () => {
    const { port } = fakePort([ready(listing())]);
    const host = await mount(port);
    expect(host.textContent).toContain("Ogledni skup podataka");
    expect(host.textContent).toContain("Horvat, A. (2026). Ogledni skup podataka [Skup podataka].");
    expect(host.textContent).toContain(t.inPackage);
    expect(button(host, t.add)).toBeDefined();
    expect(button(host, t.edit)).toBeDefined();
  });

  it("shows unavailable with a retry, not an empty list", async () => {
    const { port, calls } = fakePort([{ kind: "unavailable" }, ready(listing({}, []))]);
    const host = await mount(port);
    expect(host.textContent).toContain(t.unavailable);
    expect(host.textContent).not.toContain(t.empty);
    await click(button(host, t.retry));
    expect(calls.list).toBe(2);
    expect(host.textContent).toContain(t.empty);
  });

  it("hands a signed-out read to the sign-in", async () => {
    const signedOut = vi.fn();
    const { port } = fakePort([{ kind: "signedOut" }]);
    await mount(port, false, signedOut);
    expect(signedOut).toHaveBeenCalled();
  });

  it("uploads the chosen file as Base64 with the typed description", async () => {
    const { port, calls } = fakePort([ready(listing({}, [])), ready(listing())], [{ kind: "ok", attachment: attachment(), created: true }]);
    const host = await mount(port);
    await click(button(host, t.add));
    const input = host.querySelector("input[type=file]") as HTMLInputElement;
    const file = new File(["a,b"], "izmisljeni-skup.csv", { type: "text/csv" });
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await type(field(host, t.form.titleField), "Ogledni skup podataka");
    await type(field(host, t.form.authors), "Horvat, A.\nIstraživačka skupina");
    await type(field(host, t.form.year), "2026");
    await submit(host);
    expect(calls.add).toHaveLength(1);
    const [assignmentId, sent, description] = calls.add[0]!;
    expect(assignmentId).toBe(ASSIGNMENT);
    expect(sent).toEqual({ kind: "dataset", fileName: "izmisljeni-skup.csv", contentBase64: "YSxi" });
    expect(description).toMatchObject({ title: "Ogledni skup podataka", authors: ["Horvat, A.", "Istraživačka skupina"], year: 2026, includeInSubmission: true });
    expect(calls.list).toBe(2);
    expect(host.textContent).toContain(t.saved);
  });

  it("refuses a file of the wrong type before anything is sent", async () => {
    const { port, calls } = fakePort([ready(listing({}, []))]);
    const host = await mount(port);
    await click(button(host, t.add));
    const input = host.querySelector("input[type=file]") as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [new File(["<svg/>"], "slika.svg")], configurable: true });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await type(field(host, t.form.titleField), "Slika");
    await type(field(host, t.form.authors), "Horvat, A.");
    await submit(host);
    expect(calls.add).toHaveLength(0);
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.errors.type);
  });

  it("refuses 21 authors with a message and sends nothing", async () => {
    const { port, calls } = fakePort([ready(listing())]);
    const host = await mount(port);
    await click(button(host, t.edit));
    await type(field(host, t.form.authors), Array.from({ length: 21 }, (_, i) => `Autor ${i}, B.`).join("\n"));
    await submit(host);
    expect(calls.describe).toHaveLength(0);
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.errors.tooManyAuthors(21));
  });

  it("edits the description with the version it read; a conflict reloads the newest", async () => {
    const newer = attachment({ version: 2, description: { ...attachment().description, title: "Novi naslov" } });
    const { port, calls } = fakePort([ready(listing()), ready(listing({}, [newer]))], [{ kind: "refused", reason: "conflict" }]);
    const host = await mount(port);
    await click(button(host, t.edit));
    await type(field(host, t.form.titleField), "Moj naslov");
    await submit(host);
    expect(calls.describe[0]?.slice(0, 2)).toEqual([attachment().attachmentId, 1]);
    expect(calls.list).toBe(2);
    expect(host.textContent).toContain(t.errors.conflict);
    expect(host.textContent).toContain("Novi naslov");
  });

  it("keeps the form and says why when the server refuses the input", async () => {
    const { port } = fakePort([ready(listing())], [{ kind: "refused", reason: "invalid" }]);
    const host = await mount(port);
    await click(button(host, t.edit));
    await submit(host);
    expect(host.querySelector("form")).not.toBeNull();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.errors.invalid);
  });

  it("in strict mode a refusal still shows its message and frees the form", async () => {
    const { port } = fakePort([ready(listing())], [{ kind: "refused", reason: "invalid" }]);
    const host = await mount(port, false, () => {}, true);
    await click(button(host, t.edit));
    await submit(host);
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.errors.invalid);
    expect(button(host, t.form.cancel)?.disabled).toBe(false);
  });

  it("reads nothing while the card is off screen (hidden tab), and reads once it is shown", async () => {
    let fire: ((entries: { isIntersecting: boolean }[]) => void) | null = null;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) { fire = cb; }
      observe() {}
      disconnect() {}
    });
    const { port, calls } = fakePort([ready(listing())]);
    const host = await mount(port, false, () => {}, false, false);
    expect(calls.list).toBe(0);
    expect(host.querySelector("[data-research-attachments]")?.getAttribute("data-research-attachments")).toBe("waiting");
    await act(async () => { fire?.([{ isIntersecting: false }]); });
    await settle();
    expect(calls.list).toBe(0);
    await act(async () => { fire?.([{ isIntersecting: true }]); });
    await settle();
    expect(calls.list).toBe(1);
    await openRow();
    expect(host.textContent).toContain("Ogledni skup podataka");
  });

  it("is one row (icon, title, count, chevron) that opens the list in a dialog", async () => {
    const { port } = fakePort([ready(listing())]);
    const host = await mount(port, false, () => {}, false, false);
    const row = [...host.querySelectorAll("button")].find((b) => b.querySelector("b")?.textContent === t.title) as HTMLButtonElement;
    expect(row.querySelectorAll("svg")).toHaveLength(2);
    expect(row.querySelector("small")?.textContent).toBe(t.count(1, 50));
    expect(host.textContent).not.toContain("Horvat, A. (2026)");
    await openRow();
    expect(host.textContent).toContain("Horvat, A. (2026)");
  });

  it("only shows the package once a submission fixed it", async () => {
    const packaged = attachment({ description: { ...attachment().description, title: "U paketu" } });
    const { port } = fakePort([ready(listing({ state: "pending" }, [attachment(), packaged]))]);
    const host = await mount(port);
    expect(button(host, t.add)).toBeUndefined();
    expect(button(host, t.edit)).toBeUndefined();
    expect(host.textContent).toContain(t.package.readOnly);
  });

  it("is read-only in a submitted editor even before the package answers so", async () => {
    const { port } = fakePort([ready(listing())]);
    const host = await mount(port, true);
    expect(button(host, t.add)).toBeUndefined();
    expect(button(host, t.edit)).toBeUndefined();
    expect(button(host, t.copyReference)).toBeDefined();
  });

  it("offers no upload once the work has 50 attachments", async () => {
    const many = Array.from({ length: 50 }, (_, i) => attachment({ attachmentId: `33333333-3333-4333-8333-${String(i).padStart(12, "0")}` }));
    const { port } = fakePort([ready(listing({}, many))]);
    const host = await mount(port);
    expect(button(host, t.add)).toBeUndefined();
    expect(host.textContent).toContain(t.full);
  });

  it("copies the reference with the allowed words only", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    const { port } = fakePort([ready(listing())]);
    const host = await mount(port);
    await click(button(host, t.copyReference));
    expect(writeText).toHaveBeenCalledWith(attachment().citation.reference);
    expect(host.textContent).toContain("Kopirano u međuspremnik.");
  });
});

describe("attachment size limits", () => {
  const maxFile = 10 * 1024 ** 2;
  const withRoom = (remaining: number) => listing({}, Array.from({ length: 20 }, (_, i) =>
    attachment({ attachmentId: `sample-${i}`, byteSize: i === 0 ? maxFile - remaining : maxFile })));

  async function pick(host: HTMLElement, file: File) {
    const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  }

  it("uses the same units in the list, details and file input description", async () => {
    const { port } = fakePort([ready(listing({}, [attachment({ byteSize: maxFile })]))]);
    const host = await mount(port);
    const item = host.querySelector("[data-research-attachment]")!;
    expect(item.querySelector("p.meta")?.textContent).toContain("10,0 MiB");
    expect(item.querySelector("details")?.textContent).toContain("10,0 MiB");
    await click(button(host, t.add));
    const hintIds = host.querySelector("input[type=file]")!.getAttribute("aria-describedby")!;
    const hint = hintIds.split(" ").map(id => document.getElementById(id)?.textContent).join(" ");
    expect(hint).toContain("najviše 10 MiB po datoteci");
    expect(hint).toContain("preostalo 190 MiB od ukupno 200 MiB");
  });

  it("rejects one byte over 10 MiB before reading or sending", async () => {
    const { port, calls } = fakePort([ready(listing({}, []))]);
    const host = await mount(port);
    await click(button(host, t.add));
    expect(host.textContent).toContain("najviše 10 MiB po datoteci");
    const file = new File([new Uint8Array(maxFile + 1)], "velika.csv");
    const read = vi.spyOn(file, "arrayBuffer");
    await pick(host, file);
    await submit(host);
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Datoteka je veća od 10 MiB. Odaberite manju datoteku.");
    expect(read).not.toHaveBeenCalled();
    expect(calls.add).toHaveLength(0);
  });

  it("distinguishes insufficient space from a full package and accepts an exact fit", async () => {
    const { port, calls } = fakePort([ready(withRoom(3)), ready(withRoom(0))], [{ kind: "ok", attachment: attachment(), created: true }]);
    const host = await mount(port);
    await click(button(host, t.add));
    expect(host.textContent).toContain("Za priloge je preostalo 3 B od ukupno 200 MiB.");
    await type(field(host, t.form.titleField), "Ogledni skup");
    await type(field(host, t.form.authors), "Ogledna skupina");
    await pick(host, new File(["a,bc"], "skup.csv"));
    await submit(host);
    expect(host.querySelector("[role=alert]")?.textContent).toContain("preostalo 3 B od ukupno 200 MiB");
    expect(host.textContent).not.toContain(t.totalFull);
    expect(calls.add).toHaveLength(0);
    await pick(host, new File(["a,b"], "skup.csv"));
    expect(host.querySelector("[role=alert]")).toBeNull();
    await submit(host);
    expect(calls.add).toHaveLength(1);
    expect(host.textContent).toContain("Prilozi rada zajedno su dosegnuli 200 MiB.");
    expect(button(host, t.add)).toBeUndefined();
  });
});

// GR-85: on a slow connection the text goes first.
describe("Prilozi card: the text goes first", () => {
  const fill = async (host: HTMLElement) => {
    await click(button(host, t.add));
    const input = host.querySelector("input[type=file]") as HTMLInputElement;
    const file = new File(["a,b\n1,2\n"], "podaci.csv", { type: "text/csv" });
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await type(field(host, t.form.titleField), "Skup za probu");
    await type(field(host, t.form.authors), "Horvat, A.");
  };
  const rerender = async (port: AttachmentsPort) => {
    await act(async () => { root?.render(h(AttachmentsCard, { assignmentId: ASSIGNMENT, readOnly: false, port, onSignedOut: () => {} })); });
    await settle();
  };

  it("holds the file while the server has not confirmed the text, says both states, and sends it once it has", async () => {
    doc.editor = {}; doc.unconfirmed = true;
    const { port, calls } = fakePort([ready(listing())]);
    const host = await mount(port);
    await fill(host);
    await submit(host);
    expect(calls.add).toHaveLength(0);
    expect(host.textContent).toContain(t.form.textSending);
    expect(host.textContent).toContain(t.form.waiting);
    doc.unconfirmed = false;
    await rerender(port);
    expect(calls.add).toHaveLength(1);
    expect(host.textContent).not.toContain(t.form.textSending);
  });

  it("a form given up while it waits sends nothing", async () => {
    doc.editor = {}; doc.unconfirmed = true;
    const { port, calls } = fakePort([ready(listing())]);
    const host = await mount(port);
    await fill(host);
    await submit(host);
    await click(button(host, t.form.cancel));
    doc.unconfirmed = false;
    await rerender(port);
    expect(calls.add).toHaveLength(0);
  });

  it("a tab that does not write the work holds nothing back", async () => {
    doc.editor = {}; doc.phase = "blocked"; doc.unconfirmed = true;
    const { port, calls } = fakePort([ready(listing())]);
    const host = await mount(port);
    await fill(host);
    await submit(host);
    expect(calls.add).toHaveLength(1);
  });

  it("without a network says so and keeps the file for the text", async () => {
    doc.editor = {}; doc.unconfirmed = true; doc.state = "LOCAL_DURABLE";
    vi.stubGlobal("navigator", Object.create(navigator, { onLine: { value: false } }));
    const { port, calls } = fakePort([ready(listing())]);
    const host = await mount(port);
    await fill(host);
    await submit(host);
    expect(host.textContent).toContain(t.form.textOffline);
    expect(host.textContent).not.toContain(t.form.textSending);
    expect(button(host, t.form.sendAlone)).toBeUndefined();
    expect(calls.add).toHaveLength(0);
  });

  it("keeps waiting while an ERROR is still going to be retried", async () => {
    doc.editor = {}; doc.unconfirmed = true; doc.state = "ERROR"; doc.awaitingReply = true;
    const { port, calls } = fakePort([ready(listing())]);
    const host = await mount(port);
    await fill(host);
    await submit(host);
    expect(host.textContent).toContain(t.form.textSending);
    expect(calls.add).toHaveLength(0);
  });

  it.each([
    ["a text the server will not get", { phase: "ready", state: "ERROR" }, t.form.textStuck],
    ["a conflict", { phase: "ready", state: "CONFLICT" }, t.form.textConflict],
    ["a recovery", { phase: "recovery", state: "RECOVERY_REQUIRED" }, t.form.textStuck],
  ])("says it at once on %s and sends the attachment alone only when asked", async (_name, work, message) => {
    doc.editor = {}; doc.unconfirmed = true; doc.phase = work.phase; doc.state = work.state;
    const { port, calls } = fakePort([ready(listing())]);
    const host = await mount(port);
    await fill(host);
    await submit(host);
    expect(host.textContent).toContain(message);
    expect(host.textContent).not.toContain(t.form.textSending);
    expect(calls.add).toHaveLength(0);
    await click(button(host, t.form.sendAlone));
    expect(calls.add).toHaveLength(1);
  });

  it("never sends a queued file after a sign-out", async () => {
    doc.editor = {}; doc.unconfirmed = true;
    const { port, calls } = fakePort([ready(listing())]);
    const host = await mount(port);
    await fill(host);
    await submit(host);
    doc.phase = "signed-out";
    await rerender(port);
    expect(host.textContent).toContain(t.form.signedOut);
    expect(button(host, t.form.sendAlone)).toBeUndefined();
    await submit(host);
    expect(calls.add).toHaveLength(0);
  });

  it("does not send a queued file by itself once this tab stops writing the work", async () => {
    doc.editor = {}; doc.unconfirmed = true;
    const { port, calls } = fakePort([ready(listing())]);
    const host = await mount(port);
    await fill(host);
    await submit(host);
    doc.phase = "blocked";
    await rerender(port);
    expect(calls.add).toHaveLength(0);
    expect(button(host, t.form.sendAlone)).toBeDefined();
  });
});
