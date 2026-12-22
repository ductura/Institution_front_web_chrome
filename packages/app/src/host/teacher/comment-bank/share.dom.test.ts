// @vitest-environment jsdom
// Sharing a bank entry with a course (ARH-E7) on the bank page, and its marks on the work's card and in the picker. Data is invented.
import { act, createElement as h, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { HostContext, type HostValue } from "../../context";
import BankPage from "../comment-bank-page/BankPage";
import { bankPageMessages as page } from "../comment-bank-page/messages.hr";
import { bankHasRoom } from "../comment-bank-page/model";
import BankPicker from "./BankPicker";
import CommentBank from "./CommentBank";
import { fakeCommentBankPort, fakeDraftCommentsPort } from "./fake-port";
import { commentBankMessages as t } from "./messages.hr";
import { entryStart, type BankEntry, type BankInput, type CommentBankPort, type DraftAnchor, type ShareCoursesRead } from "./model";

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
  await click(pageRow(body), name);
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

/** The fake answers without sharing; a server that knows it names it on every entry. */
const naming = (port: CommentBankPort): CommentBankPort => ({
  ...port,
  read: async () => {
    const answer = await port.read();
    return answer.kind === "ready" ? { kind: "ready", entries: answer.entries.map((e) => ({ sharedCourseId: null, mine: true, ...e })) } : answer;
  },
});
const alertIn = (scope: ParentNode) => scope.querySelector('[role="alert"][data-testid="banka-poruka"]')?.textContent;
const focusedIn = (body: string) => (pageRow(body).contains(document.activeElement) ? document.activeElement?.textContent : null);

describe("what the bank page says about a failed sharing, and where", () => {
  const many = [OWN, ...Array.from({ length: 24 }, (_, i): BankEntry => ({ ...base, id: `m${i}`, body: `Ogledni unos ${i + 1}.`, sharedCourseId: null, mine: true }))];
  const LAST = many[24]!;

  it.each([["rejected", undefined], ["unknown", page.unknownShare]] as const)("says a %s sharing in the row itself and keeps the choice", async (kind, said) => {
    await showPage({ ...bank(many).port, update: async () => ({ kind }) });
    await click(pageRow(LAST.body), t.share);
    await choose("k1");
    await click(pageRow(LAST.body), t.shareConfirm);
    expect(alertIn(pageRow(LAST.body))).toBeTruthy();
    if (said) expect(alertIn(pageRow(LAST.body))).toBe(said);
    expect(alertIn(pageRow(LAST.body))).not.toContain("skic");
    expect(document.body.querySelectorAll('[data-testid="banka-poruka"]')).toHaveLength(1);
    expect(share()!.value).toBe("k1");
    expect(document.activeElement).toBe(share());
  });

  it("says a failed stop in the row and returns to its button", async () => {
    await showPage({ ...bank([OWN, SHARED]).port, update: async () => ({ kind: "unknown" }) });
    await click(pageRow(SHARED.body), t.shareStop);
    expect(alertIn(pageRow(SHARED.body))).toBe(page.unknownShare);
    expect(focusedIn(SHARED.body)).toBe(t.shareStop);
  });

  it("says it above the list when the search hides the row", async () => {
    await showPage({ ...bank([OTHERS, SHARED]).port, update: async () => ({ kind: "unknown" }) });
    await click(pageRow(SHARED.body), t.shareStop);
    const search = document.body.querySelector<HTMLInputElement>('input[type="search"], input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, OTHERS.body);
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(document.body.querySelectorAll('[data-testid="banka-unos"]')).toHaveLength(1);
    expect(alertIn(pageRow(OTHERS.body))).toBeUndefined();
    expect(alertIn(document.body)).toBe(page.unknownShare);
  });

  it("says an entry that is gone at the next row, and at the title when none is left", async () => {
    await showPage({ ...bank([OWN, SHARED]).port, update: async () => ({ kind: "gone" }) });
    await click(pageRow(SHARED.body), t.shareStop);
    expect(alertIn(pageRow(OWN.body))).toBe(page.goneFor(entryStart(SHARED.body)));
    expect(focusedIn(OWN.body)).toBe(OWN.body);
    await click(pageRow(OWN.body), t.share);
    await choose("k1");
    await click(pageRow(OWN.body), t.shareConfirm);
    expect(alertIn(document.body)).toBe(page.goneFor(entryStart(OWN.body)));
    expect(document.activeElement?.tagName).toBe("H1");
  });
});

describe("the first entry of an empty bank", () => {
  const addFirst = async () => { await click(document.body, page.add); await write("Prvi unos."); await click(document.body, page.saveEntry); };

  it("can be shared at once when the server's next answer names sharing", async () => {
    await showPage(naming(bank([]).port));
    expect(document.body.textContent).toContain(page.lead);
    await addFirst();
    expect(buttons(pageRow("Prvi unos."), t.share)).toHaveLength(1);
    expect(document.body.textContent).toContain(page.leadSharing);
  });

  it("offers no sharing when the next answer does not name it", async () => {
    const { port, asked } = bank([]);
    await showPage(port);
    await addFirst();
    expect(buttons(pageRow("Prvi unos."), t.share)).toHaveLength(0);
    expect(document.body.textContent).toContain(page.lead);
    expect(asked.courses).toBe(0);
  });

  it("keeps the saved entry when the second read fails", async () => {
    const { port } = bank([]);
    let reads = 0;
    await showPage({ ...port, read: async () => (reads++ === 0 ? port.read() : { kind: "unavailable" }) });
    await addFirst();
    expect(pageRow("Prvi unos.")).toBeTruthy();
    expect(reads).toBe(2);
  });
});

describe("where the focus goes on the bank page", () => {
  it("returns to the sharing button of the row after cancel, share and stop", async () => {
    await showPage(bank([OWN, SHARED]).port);
    await click(pageRow(OWN.body), t.share);
    await click(pageRow(OWN.body), t.cancel);
    expect(focusedIn(OWN.body)).toBe(t.share);
    await click(pageRow(OWN.body), t.share);
    await choose("k1");
    await click(pageRow(OWN.body), t.shareConfirm);
    expect(focusedIn(OWN.body)).toBe(t.shareStop);
    await click(pageRow(OWN.body), t.shareStop);
    expect(focusedIn(OWN.body)).toBe(t.share);
  });

  it("goes to the row after an edit is saved or given up", async () => {
    await showPage(bank([OWN, SHARED]).port);
    await chooseInMenu(SHARED.body, page.edit);
    await click(pageRow(SHARED.body), page.cancel);
    expect(focusedIn(SHARED.body)).toBe(SHARED.body);
    await chooseInMenu(SHARED.body, page.edit);
    await write("Izmijenjeni unos.");
    await click(document.body, page.saveEntry);
    expect(focusedIn("Izmijenjeni unos.")).toBe("Izmijenjeni unos.");
  });

  it("goes to the neighbour after a removal, and to the title after the last one", async () => {
    await showPage(bank([OWN, SHARED]).port);
    await chooseInMenu(SHARED.body, page.remove);
    await click(document.body, page.confirmRemove);
    expect(focusedIn(OWN.body)).toBe(OWN.body);
    await chooseInMenu(OWN.body, page.remove);
    await click(document.body, page.confirmRemove);
    expect(document.activeElement?.tagName).toBe("H1");
  });
});

describe("one write at a time, and nothing left from the last one", () => {
  it("sends one change for two clicks before the buttons re-render", async () => {
    const { port, sent } = bank([SHARED]);
    await showPage(port);
    const [stop] = buttons(pageRow(SHARED.body), t.shareStop);
    await act(async () => { stop!.click(); stop!.click(); });
    expect(sent).toHaveLength(1);
  });

  it("drops the refused course when the same course is sent again", async () => {
    let answer: (value: { kind: "unknown" }) => void = () => undefined;
    let calls = 0;
    await showPage({ ...bank([OWN]).port, update: () => (calls++ === 0 ? Promise.resolve({ kind: "courseNotTaught" }) : new Promise((done) => { answer = done; })) });
    await click(pageRow(OWN.body), t.share);
    await choose("k2");
    await click(pageRow(OWN.body), t.shareConfirm);
    expect(share()!.getAttribute("aria-invalid")).toBe("true");
    await click(pageRow(OWN.body), t.shareConfirm);
    expect(calls).toBe(2);
    expect(share()!.hasAttribute("aria-invalid")).toBe(false);
    await act(async () => { answer({ kind: "unknown" }); });
    expect(share()!.hasAttribute("aria-invalid")).toBe(false);
    expect(alertIn(pageRow(OWN.body))).toBe(page.unknownShare);
  });

  it("counts only the teacher's own entries towards the limit", async () => {
    const own = (n: number) => Array.from({ length: n }, (_, i): BankEntry => ({ ...base, id: `p${i}`, body: `Ogledni unos ${i}.`, sharedCourseId: null, mine: true }));
    const others = Array.from({ length: 5 }, (_, i): BankEntry => ({ ...OTHERS, id: `t${i}` }));
    expect(bankHasRoom([...own(199), ...others])).toBe(true);
    expect(bankHasRoom([...own(200), ...others])).toBe(false);
    await showPage(bank([...own(199), OTHERS]).port);
    expect(buttons(document.body, page.add)).toHaveLength(1);
    expect(document.body.querySelector('[data-testid="banka-broj"]')?.textContent).toContain("199 od 200");
  });
});

describe("the courses and the names", () => {
  it("reads the courses again when a choice opens, and keeps the earlier list if that fails", async () => {
    const { port } = bank([OWN]);
    const answers: ShareCoursesRead[] = [{ kind: "unavailable" }, COURSES, { kind: "unavailable" }];
    let asked = 0;
    await showPage({ ...port, courses: async () => answers[asked++]! });
    expect(asked).toBe(1);
    await click(pageRow(OWN.body), t.share);
    expect(asked).toBe(2);
    expect(share()!.options).toHaveLength(3);
    await click(pageRow(OWN.body), t.cancel);
    await click(pageRow(OWN.body), t.share);
    expect(asked).toBe(3);
    expect(share()!.options).toHaveLength(3);
  });

  it("says that a course is no longer taught only when the courses were read", async () => {
    const left: BankEntry = { ...SHARED, sharedCourseId: "k9" };
    await showPage(bank([left]).port);
    expect(pageRow(left.body).textContent).toContain(inLine(t.sharedNotTaught));
    act(() => root?.unmount());
    document.body.innerHTML = "";
    await showPage(bank([left], { kind: "unavailable" }).port);
    expect(pageRow(left.body).textContent).not.toContain(inLine(t.sharedNotTaught));
  });

  it("names the row's actions with the start of its text", async () => {
    const long = "Navedite izvor ove tvrdnje, i to s brojem stranice na kojoj se ona nalazi.";
    await showPage(bank([{ ...OWN, body: long }, SHARED]).port);
    const start = entryStart(long);
    expect(start.length).toBeLessThanOrEqual(41);
    expect(long.startsWith(start.slice(0, -1))).toBe(true);
    expect(start.endsWith("…")).toBe(true);
    const name = (body: string, label: string) => buttons(pageRow(body), label)[0]!.getAttribute("aria-label");
    expect(name(long, page.more)).toBe(page.moreFor(start));
    expect(name(long, t.share)).toBe(`${t.share}: ${start}`);
    expect(name(SHARED.body, t.shareStop)).toBe(`${t.shareStop}: ${SHARED.body}`);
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
