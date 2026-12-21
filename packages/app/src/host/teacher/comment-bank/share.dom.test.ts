// @vitest-environment jsdom
// Sharing a bank entry with a course (ARH-E7) on the bank page, and its marks on the work's card and in the picker. Data is invented.
import { act, createElement as h, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { HostContext, type HostValue } from "../../context";
import BankPage from "../comment-bank-page/BankPage";
import { bankPageMessages as page } from "../comment-bank-page/messages.hr";
import BankPicker from "./BankPicker";
import CommentBank from "./CommentBank";
import { fakeCommentBankPort, fakeDraftCommentsPort } from "./fake-port";
import { commentBankMessages as t } from "./messages.hr";
import type { BankEntry, BankInput, CommentBankPort, DraftAnchor, ShareCoursesRead } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const HOST = { base: "/aplikacija", page: { path: "/nastavnik/banka-komentara" }, role: "teacher" } as unknown as HostValue;
const COURSES: ShareCoursesRead = { kind: "ready", courses: [{ id: "k1", label: "Ogledni kolegij (2026./2027.)" }, { id: "k2", label: "Drugi kolegij (2026./2027.)" }] };
const ANCHOR: DraftAnchor = { nodeId: "n", quote: "q", prefix: "", suffix: "", startHint: 0, endHint: 1 };
const base = { kind: "must", title: "Obavezno", label: null, category: null } as const;
const OWN: BankEntry = { ...base, id: "o1", body: "Moj unos.", sharedCourseId: null, mine: true };
const SHARED: BankEntry = { ...base, id: "o2", body: "Moj podijeljeni unos.", sharedCourseId: "k1", mine: true };
const OTHERS: BankEntry = { ...base, id: "x1", body: "Unos kolegice.", sharedCourseId: "k2", mine: false };

/** The bank with its courses, and a log of what was sent and how often the courses were asked for. */
function bank(entries?: readonly BankEntry[], courses: ShareCoursesRead = COURSES) {
  const inner = fakeCommentBankPort(entries);
  const sent: BankInput[] = [];
  const asked = { courses: 0 };
  const port: CommentBankPort = {
    ...inner,
    save: async (input) => { sent.push(input); return inner.save(input); },
    update: async (id, input) => { sent.push(input); return inner.update(id, input); },
    courses: async () => { asked.courses += 1; return courses; },
  };
  return { port, sent, asked };
}

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const show = async (element: ReactElement) => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => { root!.render(h(HostContext.Provider, { value: HOST }, element)); });
};
const showPage = (port: CommentBankPort) => show(h(BankPage, { port }));
const showCard = (port: CommentBankPort, onInsert?: (text: string) => void) =>
  show(h(CommentBank, { assignmentId: "d1", drafts: fakeDraftCommentsPort(), bank: port, anchor: ANCHOR, onInsert }));
const buttons = (scope: ParentNode, name: string) => [...scope.querySelectorAll("button")].filter((b) => b.textContent === name);
const click = async (scope: ParentNode, name: string) => {
  const [button] = buttons(scope, name);
  if (!button) throw new Error(`no button ${name}`);
  await act(async () => { button.click(); });
};
const row = (selector: string, body: string) => {
  const found = [...document.body.querySelectorAll<HTMLElement>(selector)].find((el) => el.textContent?.includes(body));
  if (!found) throw new Error(`no row ${body}`);
  return found;
};
const chooseInMenu = async (body: string, name: string) => {
  await click(pageRow(body), page.more);
  const item = [...document.querySelectorAll('[role="menuitem"]')].find((i) => i.textContent === name);
  await act(async () => { (item as HTMLElement).click(); });
};
const pageRow = (body: string) => row('[data-testid="banka-unos"]', body);
/** The page continues its meta line after a comma, in lower case. */
const inLine = (line: string) => `, ${line.charAt(0).toLowerCase()}${line.slice(1)}`;
const share = () => document.body.querySelector<HTMLSelectElement>('select[name="share"]');
const choose = async (value: string) => {
  await act(async () => { share()!.value = value; share()!.dispatchEvent(new Event("change", { bubbles: true })); });
};
const write = async (value: string) => {
  const area = document.body.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

describe("sharing on the bank page", () => {
  it("stays as before while the server does not answer with sharing", async () => {
    const { port, sent, asked } = bank();
    await showPage(port);
    expect(document.body.textContent).toContain(page.lead);
    expect(buttons(document.body, t.share)).toHaveLength(0);
    await click(document.body, page.add);
    expect(share()).toBeNull();
    await write("Novi unos.");
    await click(document.body, page.saveEntry);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toHaveProperty("sharedCourseId");
    expect(asked.courses).toBe(0);
  });

  it("is off for a new entry, which is saved without naming sharing", async () => {
    const { port, sent } = bank([OWN]);
    await showPage(port);
    expect(document.body.textContent).toContain(page.leadSharing);
    await click(document.body, page.add);
    expect(share()).toBeNull();
    await write("Nepodijeljeni unos.");
    await click(document.body, page.saveEntry);
    expect(sent[0]).not.toHaveProperty("sharedCourseId");
    expect(buttons(pageRow("Nepodijeljeni unos."), t.share)).toHaveLength(1);
  });

  it("shares from the row: offers only the teacher's courses, says who will see it, sends only after a choice", async () => {
    const { port, sent } = bank([OWN]);
    await showPage(port);
    const open = () => buttons(pageRow(OWN.body), t.share)[0]!;
    expect(open().getAttribute("aria-expanded")).toBe("false");
    expect(share()).toBeNull();
    await act(async () => { open().click(); });
    expect(open().getAttribute("aria-expanded")).toBe("true");
    expect(pageRow(OWN.body).contains(share())).toBe(true);
    expect(share()!.value).toBe("");
    expect([...share()!.options].map((o) => o.textContent)).toEqual([t.sharePick, ...(COURSES.kind === "ready" ? COURSES.courses.map((c) => c.label) : [])]);
    expect(document.getElementById(share()!.getAttribute("aria-describedby")!.split(" ")[0]!)?.textContent).toBe(t.shareHint);
    expect(buttons(pageRow(OWN.body), t.shareConfirm)[0]!.disabled).toBe(true);
    await click(pageRow(OWN.body), t.cancel);
    expect(share()).toBeNull();
    expect(sent).toEqual([]);
    await click(pageRow(OWN.body), t.share);
    await choose("k2");
    await click(pageRow(OWN.body), t.shareConfirm);
    expect(sent).toEqual([{ text: OWN.body, kind: "must", label: null, category: null, sharedCourseId: "k2" }]);
    expect(share()).toBeNull();
    expect(pageRow(OWN.body).textContent).toContain(inLine(t.sharedWith("Drugi kolegij (2026./2027.)")));
  });

  it("stops sharing with null in one click, and an edit names nothing and keeps the mark", async () => {
    const { port, sent } = bank([SHARED]);
    await showPage(port);
    const mark = inLine(t.sharedWith("Ogledni kolegij (2026./2027.)"));
    await chooseInMenu(SHARED.body, page.edit);
    await write("Izmijenjeni unos.");
    await click(document.body, page.saveEntry);
    expect(sent[0]).not.toHaveProperty("sharedCourseId");
    expect(pageRow("Izmijenjeni unos.").textContent).toContain(mark);
    await click(pageRow("Izmijenjeni unos."), t.shareStop);
    expect(sent[1]).toMatchObject({ text: "Izmijenjeni unos.", sharedCourseId: null });
    expect(pageRow("Izmijenjeni unos.").textContent).not.toContain(inLine(t.sharedWith(null)));
    expect(buttons(pageRow("Izmijenjeni unos."), t.share)).toHaveLength(1);
  });

  it("keeps a text being written while sharing stops in another row", async () => {
    await showPage(bank([OWN, SHARED]).port);
    await click(document.body, page.add);
    await write("Još nespremljeni tekst.");
    await click(pageRow(SHARED.body), t.shareStop);
    expect(buttons(pageRow(SHARED.body), t.share)).toHaveLength(1);
    expect(document.body.querySelector("textarea")?.value).toBe("Još nespremljeni tekst.");
  });

  it("marks another teacher's entry, offers no change to it and does not count it", async () => {
    await showPage(bank([OWN, OTHERS]).port);
    const others = pageRow(OTHERS.body);
    expect(others.textContent).toContain(inLine(t.fromColleague("Drugi kolegij (2026./2027.)")));
    expect(others.querySelectorAll("button")).toHaveLength(0);
    expect(buttons(pageRow(OWN.body), page.more)).toHaveLength(1);
    expect(document.body.querySelector('[data-testid="banka-broj"]')?.textContent).toContain("1 od 200");
  });

  it("says before removing a shared entry that the course's teachers lose it too", async () => {
    await showPage(bank([OWN, SHARED]).port);
    await chooseInMenu(OWN.body, page.remove);
    expect(document.body.textContent).not.toContain(page.confirmShared);
    await click(document.body, page.cancel);
    await chooseInMenu(SHARED.body, page.remove);
    expect(document.body.textContent).toContain(page.confirmShared);
  });

  it("says at the choice that the course is not taught, keeps the entry, and clears it for another course", async () => {
    const { port } = bank([OWN]);
    await showPage({ ...port, update: async () => ({ kind: "courseNotTaught" }) });
    await click(pageRow(OWN.body), t.share);
    await choose("k2");
    await click(pageRow(OWN.body), t.shareConfirm);
    const note = () => document.getElementById(share()!.getAttribute("aria-describedby")!.split(" ")[0]!)?.textContent;
    expect(note()).toBe(t.shareNotTaught);
    expect(share()!.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(share());
    expect(document.body.querySelector('[data-testid="banka-poruka"]')).toBeNull();
    expect(document.body.textContent).not.toContain(t.bankFull);
    await choose("k1");
    expect(note()).toBe(t.shareHint);
    expect(share()!.hasAttribute("aria-invalid")).toBe(false);
  });

  it("says when the courses cannot be read, shares nothing then, and still lets sharing stop", async () => {
    const { port, sent } = bank([OWN, SHARED], { kind: "unavailable" });
    await showPage(port);
    await click(pageRow(OWN.body), t.share);
    expect([...share()!.options].map((o) => o.textContent)).toEqual([t.sharePick]);
    expect(pageRow(OWN.body).textContent).toContain(t.shareCoursesUnavailable);
    expect(buttons(pageRow(OWN.body), t.shareConfirm)[0]!.disabled).toBe(true);
    await click(pageRow(SHARED.body), t.shareStop);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ sharedCourseId: null });
  });
});

describe("shared entries on the work's card and in the picker", () => {
  it("lets another teacher's entry be inserted from the card but not changed", async () => {
    const inserted: string[] = [];
    await showCard(bank([OWN, OTHERS]).port, (text) => { inserted.push(text); });
    const others = row("li", OTHERS.body);
    expect(others.textContent).toContain(t.fromColleague("Drugi kolegij (2026./2027.)"));
    expect([...buttons(others, t.share), ...buttons(others, t.shareStop), ...buttons(others, t.edit), ...buttons(others, t.remove)]).toHaveLength(0);
    expect(buttons(row("li", OWN.body), t.edit)).toHaveLength(1);
    await act(async () => { buttons(others, t.insert)[0]!.click(); });
    expect(inserted).toEqual([OTHERS.body]);
  });

  it("offers no sharing on the card, and an edit there names nothing and keeps the mark", async () => {
    const { port, sent } = bank([OWN, SHARED]);
    await showCard(port);
    expect([...buttons(document.body, t.share), ...buttons(document.body, t.shareStop)]).toHaveLength(0);
    await click(row("li", SHARED.body), t.edit);
    await write("Izmijenjeni unos.");
    await click(document.body, t.saveEntry);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toHaveProperty("sharedCourseId");
    expect(row("li", "Izmijenjeni unos.").textContent).toContain(t.sharedWith("Ogledni kolegij (2026./2027.)"));
  });

  it("marks another teacher's entry in the picker and inserts it", async () => {
    const written: string[] = [];
    await show(h(BankPicker, { value: "", limit: 2000, onChange: (value: string) => { written.push(value); }, port: bank([OTHERS]).port }));
    await click(document.body, t.pickerOpen);
    expect(document.body.textContent).toContain(t.fromColleague("Drugi kolegij (2026./2027.)"));
    await click(document.body, t.pickerInsert);
    expect(written).toEqual([OTHERS.body]);
  });
});
