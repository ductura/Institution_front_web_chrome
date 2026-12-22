// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readExchange, writeExchange, type PortfolioItem, type PrivateItem } from "@/client/studio-exchange";
import { StudentPortfolio, TeacherPortfolio } from "./PortfolioReflections";

vi.mock("@/client/studio-exchange", () => ({ readExchange: vi.fn(), writeExchange: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
HTMLDialogElement.prototype.close ??= function () { this.open = false; };

const example: PortfolioItem = {
  id: "ref1", lane: "portfolio", revision: 1, skill: "method", text: "Provjeri opažanja.",
  period: "Proljeće", feedback: "",
};
const personal: PrivateItem = {
  id: "personal1", lane: "private", revision: 1, skill: "method", text: "Moj privatni osvrt.", period: "Proljeće",
};
const read = vi.mocked(readExchange);
const write = vi.mocked(writeExchange);
const props = { documentId: "work1", current: () => true };
const select = () => ({ quote: "Primjer iz teksta.", sameParagraph: true });
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let rows: PortfolioItem[];
let privateRows: PrivateItem[];
let current: boolean;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  rows = [];
  privateRows = [];
  current = true;
  read.mockImplementation(async (_, lane) => ({
    kind: "ok", data: { items: lane === "private" ? privateRows : rows, candidates: [] },
  }));
  write.mockImplementation(async (_, command) => {
    if (command.lane === "private" && command.op === "create") {
      const { period, skill, text } = command;
      privateRows = [{ ...personal, period, skill, text }, ...privateRows];
    }
    return "ok";
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

const click = async (label: string) => {
  const button = [...host.querySelectorAll("button")].find(b => b.textContent === label);
  expect(button, label).toBeTruthy();
  await act(async () => { button!.click(); });
};
const fill = async (text: string, field = host.querySelector("textarea")!) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const mountTeacher = async () => {
  rows = [example];
  await act(async () => root.render(h(TeacherPortfolio, { ...props, current: () => current, title: "Rad", onClose: vi.fn() })));
};
const tick = () => act(async () => { await vi.advanceTimersByTimeAsync(5000); });

const changeWork = (value: string) => act(async () => {
  const work = host.querySelector("select")!;
  work.value = value;
  work.dispatchEvent(new Event("change", { bubbles: true }));
});
const fillTitle = (title: string) => act(async () => {
  const field = host.querySelector<HTMLInputElement>("input[placeholder='Upiši naslov.']")!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, title);
  field.dispatchEvent(new Event("input", { bubbles: true }));
});

describe("portfolio exchange", () => {
  it("only offers the current editor replay and never attaches it to another title", async () => {
    const replayHref = "/aplikacija/student/radni-prostor/task/reprodukcija";
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select, replayHref })));
    await click("Portfelj napretka");
    await click("Novi osvrt");
    const link = () => host.querySelector("a[data-student-replay=work]");
    expect(link()?.getAttribute("href")).toBe(replayHref + "?promjena=0");
    expect(link()?.getAttribute("target")).toBe("_blank");
    await changeWork("custom");
    expect(link()).toBeNull();
    await changeWork("current");
    expect(link()).not.toBeNull();
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    expect(link()).toBeNull();
  });

  it.each(["America/New_York", "Europe/London"])("dates a new reflection by the day in Zagreb on a device in %s", async (zone) => {
    const before = process.env.TZ;
    process.env.TZ = zone;
    try {
      vi.setSystemTime(new Date("2027-07-01T22:30:00Z")); // 00:30 on 2 July in Zagreb
      await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
      await click("Portfelj napretka");
      await click("Novi osvrt");
      await fill("Moj osvrt.");
      await click("Spremi osvrt");
      expect(write.mock.calls[0]?.[1]).toMatchObject({ op: "create", period: expect.stringMatching(/^0?2\. 0?7\. 2027\.$/) });
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });

  it("reuses another work by title and requires fresh consent for the new selection", async () => {
    rows = [example];
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    await click("Portfelj napretka");
    await click("Novi osvrt");
    const consent = () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    await act(async () => { consent().click(); });
    await changeWork("custom");
    expect(consent().checked).toBe(false);
    expect(host.textContent).not.toContain("Dodaj označeni primjer iz rada");
    await fill("Moja privatna bilješka.");
    await click("Spremi osvrt");
    expect(host.textContent).toContain("Unesi naslov rada.");
    await fillTitle("Izborni sustavi");
    await click("Spremi osvrt");
    expect(host.textContent).toContain("Radova: 2");
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]?.[1]).toEqual({
      lane: "private", op: "create", skill: "argument", period: expect.any(String),
      text: "Drugi rad · Izborni sustavi\n\nMoja privatna bilješka.",
    });
    await click("Novi osvrt");
    await changeWork("#Izborni sustavi");
    await fill("Moj osvrt.");
    await act(async () => { consent().click(); });
    expect(host.textContent).toContain("Naslov uz osvrt: Izborni sustavi");
    await click("Spremi osvrt");
    expect(write).toHaveBeenCalledTimes(2);
    expect(write.mock.calls[1]?.[1]).toEqual({
      lane: "portfolio", op: "create", skill: "argument", period: expect.any(String),
      text: "Drugi rad · Izborni sustavi\n\nMoj osvrt.",
    });
  });

  it("includes the title when checking the exchange length limit", async () => {
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    await click("Portfelj napretka");
    await click("Novi osvrt");
    await changeWork("custom");
    await fillTitle("Izborni sustavi");
    await fill("a".repeat(1800));
    await act(async () => { host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click(); });
    await click("Spremi osvrt");
    expect(host.textContent).toContain("Skrati naslov ili osvrt");
    expect(write).not.toHaveBeenCalled();
    expect(host.querySelector("textarea")?.value).toHaveLength(1800);
  });

  it("counts distinct shared works independently of the teacher skill filter and removes revoked titles", async () => {
    await mountTeacher();
    const text = "Drugi rad · Izborni sustavi\n\nMoja bilješka.";
    rows = [example, { ...example, id: "ref2", text }, { ...example, id: "ref3", text, skill: "data" }];
    await tick();
    expect(host.textContent).toContain("Radova: 2");
    await click("Tumačenje podataka1");
    expect(host.textContent).toContain("Radova: 2");
    expect([...host.querySelectorAll("h4")].map(el => el.textContent)).toEqual([
      "Rad", "Drugi rad · Izborni sustavi", "Drugi rad · Izborni sustavi",
    ]);
    rows = [example];
    await tick();
    expect(host.textContent).toContain("Radova: 1");
    expect(host.textContent).not.toContain("Izborni sustavi");
  });

  it("only sends the selected shared card and keeps a private copy without feedback on confirmed revocation", async () => {
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    expect(read).not.toHaveBeenCalled();
    await click("Portfelj napretka");
    await click("Novi osvrt");
    expect(host.querySelector<HTMLInputElement>("input[type=checkbox]")!.checked).toBe(false);
    await fill(example.text);
    await click("Spremi osvrt");
    await click("Prikaži mentoru");
    await click("Odustani");
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]?.[1]).toEqual({
      lane: "private", op: "create", skill: "argument", period: expect.any(String), text: example.text,
    });
    const saved = privateRows[0]!;
    await click("Prikaži mentoru");
    privateRows = [];
    rows = [{ ...saved, lane: "portfolio", revision: 3, feedback: "Navedi izvor." }];
    await click("Potvrdi dijeljenje");
    expect(write.mock.calls[1]?.[1]).toEqual({
      lane: "private", op: "share", id: saved.id, revision: 1,
    });
    expect(host.textContent).toContain("Navedi izvor.");
    await click("Sakrij od mentora");
    expect(write).toHaveBeenCalledTimes(2);
    rows = [];
    privateRows = [{ ...saved, revision: 4 }];
    await click("Potvrdi opoziv");
    expect(write.mock.calls[2]?.[1]).toEqual({ lane: "portfolio", op: "withdraw", id: saved.id, revision: 3 });
    expect(host.textContent).toContain(example.text);
    expect(host.textContent).not.toContain("Navedi izvor.");
    expect(host.textContent).toContain("Samo u studentskom prikazu");
  });

  it("offers a separately confirmed permanent revocation when all private slots are occupied", async () => {
    privateRows = Array.from({ length: 100 }, (_, i) => ({ ...personal, id: "card" + i }));
    rows = [example];
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    await click("Portfelj napretka");
    await click("Sakrij od mentora");
    expect(host.textContent).toContain("100 privatnih osvrta");
    expect(host.textContent).not.toContain("Potvrdi opoziv");
    await click("Opozovi i izbriši osvrt");
    expect(host.textContent).toContain("neće ostati privatna kopija");
    await click("Odustani");
    expect(write).not.toHaveBeenCalled();
    await click("Sakrij od mentora");
    await click("Opozovi i izbriši osvrt");
    expect(write).not.toHaveBeenCalled();
    rows = [];
    await click("Potvrdi trajno brisanje");
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0]?.[1]).toEqual({ lane: "portfolio", op: "revoke", id: example.id, revision: example.revision });
    expect(host.textContent).not.toContain(example.text);
    expect(host.querySelectorAll("article")).toHaveLength(100);
  });

  it("restores a saved private card after editor remount and requires confirmation before deleting", async () => {
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    await click("Portfelj napretka");
    await click("Novi osvrt");
    await fill(personal.text);
    await click("Spremi osvrt");
    expect(host.textContent).toContain("Privatni osvrt je spremljen.");
    await act(async () => root.render(null));
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    await click("Portfelj napretka");
    expect(host.textContent).toContain(personal.text);
    await click("Izbriši osvrt");
    await click("Odustani");
    expect(write).toHaveBeenCalledTimes(1);
    await click("Izbriši osvrt");
    privateRows = [];
    await click("Potvrdi brisanje");
    expect(write.mock.calls[1]?.[1]).toEqual({ lane: "private", op: "revoke", id: personal.id, revision: 1 });
    expect(host.textContent).not.toContain(personal.text);
    expect(host.textContent).toContain("Zabilježi prvi osvrt o radu.");
  });

  it("counts a manual refresh toward the next poll and still catches withdrawal within five seconds", async () => {
    await mountTeacher();
    await click("Ostavi komentar");
    await fill("Pitanje.");
    await act(async () => { await vi.advanceTimersByTimeAsync(4900); });
    await click("Osvježi");
    expect(read).toHaveBeenCalledTimes(2);
    expect(host.querySelector("textarea")?.value).toBe("Pitanje.");
    rows = [];
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(read).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(4900); });
    expect(read).toHaveBeenCalledTimes(3);
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.textContent).not.toContain(example.text);
  });

  it("rereads both student lists after a save without immediately polling them again", async () => {
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    await click("Portfelj napretka");
    await click("Novi osvrt");
    await fill(personal.text);
    await act(async () => { await vi.advanceTimersByTimeAsync(4900); });
    read.mockClear();
    await click("Spremi osvrt");
    expect(write).toHaveBeenCalledTimes(1);
    expect(read.mock.calls.map(call => call[1])).toEqual(["portfolio", "private"]);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(read).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(4900); });
    expect(read).toHaveBeenCalledTimes(4);
  });

  it("never reads the private lane in a teacher panel", async () => {
    privateRows = [personal];
    await mountTeacher();
    await tick();
    expect(read.mock.calls.map(call => call[1])).toEqual(["portfolio", "portfolio"]);
    expect(host.textContent).not.toContain(personal.text);
  });

  it("discards private cards and confirmations when a session ends or the document changes", async () => {
    privateRows = [personal];
    const access = { ...props, current: () => current, selection: select };
    await act(async () => root.render(h(StudentPortfolio, access)));
    await click("Portfelj napretka");
    await click("Prikaži mentoru");
    current = false;
    await click("Potvrdi dijeljenje");
    await tick();
    expect(write).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain(personal.text);
    current = true;
    privateRows = [];
    await act(async () => root.render(h(StudentPortfolio, { ...access, documentId: "work2" })));
    await click("Portfelj napretka");
    expect(host.textContent).not.toContain("Potvrdi dijeljenje");
    expect(host.textContent).not.toContain(personal.text);
  });

  it("ignores an older shared copy if a card has moved between reads", async () => {
    rows = [{ ...example, id: personal.id, feedback: "Stari komentar." }];
    privateRows = [{ ...personal, revision: 2 }];
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    await click("Portfelj napretka");
    expect(host.textContent).not.toContain("Stari komentar.");
    expect(host.textContent).toContain(personal.text);
    await click("Izbriši osvrt");
    privateRows = [{ ...personal, revision: 3 }];
    await tick();
    expect(host.textContent).not.toContain("Potvrdi brisanje");
    expect(write).not.toHaveBeenCalled();
  });

  it("ignores an earlier private response when returning to the tab", async () => {
    let finish!: (value: Awaited<ReturnType<typeof readExchange>>) => void;
    const pending = new Promise<Awaited<ReturnType<typeof readExchange>>>(resolve => { finish = resolve; });
    read.mockResolvedValueOnce({ kind: "ok", data: { items: [], candidates: [] } }).mockReturnValueOnce(pending);
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    await click("Portfelj napretka");
    for (const hidden of [true, false]) {
      vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    }
    expect(host.textContent).toContain("Zabilježi prvi osvrt o radu.");
    await act(async () => { finish({ kind: "ok", data: { items: [personal], candidates: [] } }); });
    expect(host.textContent).not.toContain(personal.text);
    expect(host.textContent).toContain("Zabilježi prvi osvrt o radu.");
    expect(write).not.toHaveBeenCalled();
  });

  it("retains the unsaved private text and identifies the limit on conflict", async () => {
    privateRows = Array.from({ length: 100 }, (_, i) => ({ ...personal, id: "card" + i }));
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    await click("Portfelj napretka");
    await click("Novi osvrt");
    await fill(personal.text);
    write.mockResolvedValueOnce("conflict");
    await click("Spremi osvrt");
    expect(host.textContent).toContain("100 privatnih osvrta");
    expect(host.querySelector("textarea")?.value).toBe(personal.text);
    expect(host.textContent).not.toContain("Privatni osvrt je spremljen.");
  });

  it("keeps the form after an unsuccessful explicit share", async () => {
    await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
    await click("Portfelj napretka");
    await click("Novi osvrt");
    await fill(example.text);
    await click("Dodaj označeni primjer iz rada");
    await act(async () => { host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click(); });
    write.mockResolvedValueOnce("unknown");
    await click("Spremi osvrt");
    expect(host.querySelector("textarea")!.value).toContain(select().quote);
    expect(host.textContent).toContain("Potvrda nije stigla.");
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("shows a revision change before publishing any more feedback", async () => {
    await mountTeacher();
    await click("Ostavi komentar");
    await fill("Moj komentar.");
    rows = [{ ...example, revision: 2, feedback: "Drugi komentar." }];
    await tick();
    expect(host.textContent).toContain("Drugi komentar.");
    expect(host.textContent).not.toContain("Spremi komentar");
    expect(write).not.toHaveBeenCalled();
    await click("Zadrži moj nacrt");
    await click("Spremi komentar");
    expect(write.mock.calls[0]?.[1]).toEqual({
      lane: "portfolio", op: "feedback", revision: 2, id: "ref1", text: "Moj komentar.",
    });
  });

  describe("on staging", () => {
    const dom = (globalThis as unknown as { jsdom: { reconfigure(options: { url: string }): void } }).jsdom;
    const original = location.href;
    beforeEach(() => { dom.reconfigure({ url: "https://ductura-staging.vercel.app" }); });
    afterEach(() => { dom.reconfigure({ url: original }); });

    it("resets the next poll after a refresh without extending idle access", async () => {
      await mountTeacher();
      await act(async () => { await vi.advanceTimersByTimeAsync(299_900); });
      read.mockClear();
      await click("Osvježi");
      expect(read).toHaveBeenCalledTimes(1);
      expect(host.textContent).toContain(example.text);
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      expect(host.textContent).not.toContain(example.text);
      await tick();
      expect(read).toHaveBeenCalledTimes(1);
    });

    async function idleStudent() {
      privateRows = [personal];
      await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
      await click("Portfelj napretka");
      await click("Novi osvrt");
      await fill("Moj novi osvrt.");
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(host.textContent).not.toContain(personal.text);
      const save = [...host.querySelectorAll("button")].find(b => b.textContent === "Spremi osvrt")!;
      expect(save.disabled).toBe(false);
      return save;
    }

    it("saves once on the first click even if the wake read started on pointer-down", async () => {
      const save = await idleStudent();
      let finish!: () => void;
      read.mockClear();
      read.mockImplementationOnce(() => new Promise<Awaited<ReturnType<typeof readExchange>>>(resolve => {
        finish = () => resolve({ kind: "ok", data: { items: [], candidates: [] } });
      }));
      await act(async () => { save.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
      expect(save.disabled).toBe(false);
      await act(async () => { save.click(); save.click(); });
      expect(read).toHaveBeenCalledTimes(2);
      expect(write).not.toHaveBeenCalled();
      await act(async () => { finish(); });
      expect(write).toHaveBeenCalledTimes(1);
      expect(write.mock.calls[0]?.[1]).toMatchObject({ lane: "private", op: "create", text: "Moj novi osvrt." });
      expect(host.textContent).toContain("Privatni osvrt je spremljen.");
    });

    it("releases a stalled wake check, ignores its late answer and allows a new explicit save", async () => {
      const save = await idleStudent();
      let finish!: () => void;
      read.mockImplementationOnce(() => new Promise<Awaited<ReturnType<typeof readExchange>>>(resolve => {
        finish = () => resolve({ kind: "ok", data: { items: [example], candidates: [] } });
      }));
      await act(async () => { save.click(); });
      await act(async () => { await vi.advanceTimersByTimeAsync(12_001); });
      expect(host.textContent).toContain("Osvrt nije poslan.");
      expect(host.querySelector("textarea")?.readOnly).toBe(false);
      expect(host.querySelector("textarea")?.value).toBe("Moj novi osvrt.");
      const cancel = [...host.querySelectorAll("button")].find(b => b.textContent === "Odustani");
      expect(cancel?.disabled).toBe(false);
      await click("Osvježi");
      await act(async () => { finish(); });
      expect(host.textContent).not.toContain(example.text);
      expect(write).not.toHaveBeenCalled();
      await click("Spremi osvrt");
      expect(write).toHaveBeenCalledTimes(1);
    });

    it("never saves on wake alone or after a failed private read", async () => {
      await idleStudent();
      await act(async () => { document.dispatchEvent(new Event("pointermove")); });
      expect(write).not.toHaveBeenCalled();
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      read.mockResolvedValueOnce({ kind: "ok", data: { items: [], candidates: [] } }).mockResolvedValueOnce({ kind: "denied" });
      await click("Spremi osvrt");
      await tick();
      expect(write).not.toHaveBeenCalled();
      expect(host.querySelector("textarea")?.value).toBe("Moj novi osvrt.");
    });

    it("cancels the pending save on hide even if access is restored later", async () => {
      const save = await idleStudent();
      let finish!: () => void;
      read.mockImplementationOnce(() => new Promise<Awaited<ReturnType<typeof readExchange>>>(resolve => {
        finish = () => resolve({ kind: "ok", data: { items: [], candidates: [] } });
      }));
      await act(async () => { save.click(); });
      for (const hidden of [true, false]) {
        vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
        await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
      }
      await act(async () => { finish(); });
      expect(write).not.toHaveBeenCalled();
      expect(save.disabled).toBe(false);
      expect(host.textContent).toContain("Osvrt nije spremljen");
      expect(host.textContent).toContain("ponovno odaberi „Spremi osvrt”");
      expect(host.querySelector("textarea")?.value).toBe("Moj novi osvrt.");
      await click("Spremi osvrt");
      expect(write).toHaveBeenCalledTimes(1);
      expect(host.textContent).not.toContain("Osvrt nije spremljen");
    });

    it("keeps a completed save acknowledged but the list retired until the next wake", async () => {
      await mountTeacher();
      await click("Ostavi komentar");
      await fill("Završena misao.");
      let finish!: () => void;
      write.mockImplementationOnce(() => new Promise<Awaited<ReturnType<typeof writeExchange>>>(resolve => {
        finish = () => resolve("ok");
      }));
      await click("Spremi komentar");
      read.mockClear();
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      await act(async () => { finish(); });
      await tick();
      expect(host.textContent).toContain("Komentar je dostupan studentu.");
      expect(host.textContent).toContain("Osvježavanje osvrta je pauzirano.");
      expect(host.textContent).not.toContain(example.text);
      expect(read).not.toHaveBeenCalled();
      rows = [];
      await act(async () => { document.dispatchEvent(new Event("pointermove")); });
      expect(read).toHaveBeenCalledTimes(1);
      expect(host.textContent).toContain("Nema podijeljenih osvrta.");
      expect(write).toHaveBeenCalledTimes(1);
    });

    it("coalesces a fast wake and the following Refresh click for both student lists", async () => {
      await idleStudent();
      read.mockClear();
      const button = [...host.querySelectorAll("button")].find(b => b.textContent === "Osvježi")!;
      await act(async () => { button.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
      expect(host.textContent).toContain(personal.text);
      await click("Osvježi");
      expect(read).toHaveBeenCalledTimes(2);
      expect(write).not.toHaveBeenCalled();
    });

    it("allows manual refresh to supersede a hung wake read and ignores the withdrawn card arriving late", async () => {
      await mountTeacher();
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      let finish!: () => void;
      read.mockClear();
      read.mockImplementationOnce(() => new Promise<Awaited<ReturnType<typeof readExchange>>>(resolve => {
        finish = () => resolve({ kind: "ok", data: { items: [example], candidates: [] } });
      }));
      const button = [...host.querySelectorAll("button")].find(b => b.textContent === "Osvježi")!;
      await act(async () => { button.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
      await click("Osvježi");
      expect(read).toHaveBeenCalledTimes(1);
      expect(host.textContent).toContain("ponovno odaberi Osvježi");
      await tick();
      expect(read).toHaveBeenCalledTimes(1);
      rows = [];
      await click("Osvježi");
      expect(read).toHaveBeenCalledTimes(2);
      expect(host.textContent).toContain("Nema podijeljenih osvrta.");
      await act(async () => { finish(); });
      expect(host.textContent).not.toContain(example.text);
      expect(host.textContent).toContain("Nema podijeljenih osvrta.");
      expect(write).not.toHaveBeenCalled();
    });

    it.each(["pointerdown", "Enter", " ", "detached"])("asks for another explicit action when %s wakes an expired card", async key => {
      privateRows = [personal];
      await act(async () => root.render(h(StudentPortfolio, { ...props, selection: select })));
      await click("Portfelj napretka");
      await click("Izbriši osvrt");
      const button = [...host.querySelectorAll("button")].find(b => b.textContent === "Potvrdi brisanje")!;
      const now = performance.now();
      vi.spyOn(performance, "now").mockReturnValue(now + 300_001);
      let finish!: () => void;
      read.mockImplementationOnce(() => new Promise<Awaited<ReturnType<typeof readExchange>>>(resolve => {
        finish = () => resolve({ kind: "ok", data: { items: [], candidates: [] } });
      }));
      button.focus();
      // Simulate a retired node that cannot receive React capture.
      if (key === "detached") document.addEventListener("pointerdown", e => e.stopPropagation(), { capture: true, once: true });
      const event = key === "pointerdown" || key === "detached"
        ? new Event("pointerdown", { bubbles: true, cancelable: true })
        : new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      await act(async () => { button.dispatchEvent(event); });
      if (key !== "detached") expect(event.defaultPrevented).toBe(true);
      expect(button.isConnected).toBe(false);
      expect(host.textContent).not.toContain("Popis je osvježen.");
      await act(async () => { finish(); });
      expect(host.textContent).toContain("Ponovno odaberi željenu radnju ako je još dostupna.");
      await act(async () => { button.click(); });
      expect(write).not.toHaveBeenCalled();
      await click("Odustani");
      expect(host.textContent).not.toContain("Ponovno odaberi željenu radnju");
      expect(write).not.toHaveBeenCalled();
    });

    it("preserves focus before the first edit of existing feedback but drops it on withdrawal", async () => {
      rows = [{ ...example, feedback: "Postojeći komentar." }];
      await act(async () => root.render(h(TeacherPortfolio, { ...props, title: "Rad", onClose: vi.fn() })));
      await click("Uredi komentar");
      const field = host.querySelector("textarea")!;
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(document.activeElement).toBe(field);
      expect(field.value).toBe("Postojeći komentar.");
      expect(host.textContent).not.toContain(example.text);
      expect(host.textContent).not.toContain("Spremi komentar");
      await fill("Postojeći komentar. D");
      expect(document.activeElement).toBe(field);
      expect(field.value).toBe("Postojeći komentar. D");
      rows = [];
      await tick();
      expect(host.querySelector("textarea")).toBeNull();
      expect(write).not.toHaveBeenCalled();
    });

    it("allows local cancellation of a held draft while the wake read is stalled", async () => {
      await mountTeacher();
      await click("Ostavi komentar");
      await fill("Moj nacrt");
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      read.mockImplementationOnce(() => new Promise<Awaited<ReturnType<typeof readExchange>>>(() => {}));
      const cancel = [...host.querySelectorAll("button")].find(b => b.textContent === "Odustani")!;
      await act(async () => { cancel.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
      await act(async () => { cancel.click(); });
      expect(host.querySelector("textarea")).toBeNull();
      expect(write).not.toHaveBeenCalled();
      await click("Osvježi");
      await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
      await click("Osvježi");
      expect(host.querySelector("textarea")).toBeNull();
      expect(host.textContent).toContain("Ostavi komentar");
    });

    it("keeps typing in the focused comment when another edited draft returns", async () => {
      rows = [example, { ...example, id: "ref2", text: "Drugi osvrt." }];
      await act(async () => root.render(h(TeacherPortfolio, { ...props, current: () => current, title: "Rad", onClose: vi.fn() })));
      await click("Ostavi komentar");
      await fill("Prvi nacrt");
      await click("Ostavi komentar");
      const first = host.querySelector("textarea")!;
      const second = host.querySelectorAll("textarea")[1]!;
      expect(document.activeElement).toBe(second);
      await fill("Drugi nacrt", second);
      first.focus();
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(second.isConnected).toBe(false);
      await act(async () => { first.dispatchEvent(new KeyboardEvent("keydown", { key: "!", bubbles: true })); });
      expect(document.activeElement).toBe(first);
      await fill("Prvi nacrt!", document.activeElement as HTMLTextAreaElement);
      expect(first.value).toBe("Prvi nacrt!");
      expect(host.querySelectorAll("textarea")[1]?.value).toBe("Drugi nacrt");
    });

    it("keeps the first keystroke during a slow resume but requires the latest feedback revision", async () => {
      await mountTeacher();
      await click("Ostavi komentar");
      await fill("Moj nacrt");
      const field = host.querySelector("textarea")!;
      expect(document.activeElement).toBe(field);
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(document.activeElement).toBe(field);
      expect(host.textContent).not.toContain(example.text);
      expect(host.textContent).not.toContain("Spremi komentar");
      let finish!: () => void;
      read.mockImplementationOnce(() => new Promise<Awaited<ReturnType<typeof readExchange>>>(resolve => {
        const updated = { ...example, revision: 2, feedback: "Novi komentar." };
        finish = () => resolve({ kind: "ok", data: { items: [updated], candidates: [] } });
      }));
      await act(async () => { field.dispatchEvent(new KeyboardEvent("keydown", { key: "!", bubbles: true })); });
      expect(document.activeElement).toBe(field);
      await fill("Moj nacrt!");
      expect(host.textContent).not.toContain("Spremi komentar");
      await act(async () => { finish(); });
      expect(document.activeElement).toBe(field);
      expect(field.value).toBe("Moj nacrt!");
      expect(host.textContent).toContain("Novi komentar.");
      expect(host.textContent).not.toContain("Spremi komentar");
      expect(write).not.toHaveBeenCalled();
      await click("Zadrži moj nacrt");
      await click("Spremi komentar");
      expect(write.mock.calls[0]?.[1]).toMatchObject({ text: "Moj nacrt!", revision: 2, id: example.id });
    });

    it("clears even a focused draft when hidden during idle, then respects withdrawal", async () => {
      await mountTeacher();
      await click("Ostavi komentar");
      await fill("Nacrt");
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(host.querySelector("textarea")?.value).toBe("Nacrt");
      const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
      expect(host.querySelector("textarea")).toBeNull();
      rows = [];
      hidden.mockReturnValue(false);
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
      expect(host.querySelector("textarea")).toBeNull();
      expect(host.textContent).not.toContain(example.text);
      expect(write).not.toHaveBeenCalled();
    });

    it("explains an idle pause and shows no withdrawn card or draft on resume", async () => {
      await mountTeacher();
      await click("Ostavi komentar");
      await fill("Nedovršena misao.");
      host.querySelector("textarea")!.blur();
      await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
      expect(host.textContent).toContain("Osvježavanje osvrta je pauzirano.");
      expect(host.textContent).not.toContain("Učitavam osvrte");
      expect(host.textContent).not.toContain(example.text);
      expect(host.querySelector("textarea")).toBeNull();
      read.mockClear();
      rows = [];
      await tick();
      expect(read).not.toHaveBeenCalled();
      await act(async () => { document.dispatchEvent(new Event("keydown")); });
      expect(read).toHaveBeenCalledTimes(1);
      expect(host.textContent).toContain("Nema podijeljenih osvrta.");
      expect(host.querySelector("textarea")).toBeNull();
      expect(write).not.toHaveBeenCalled();
    });

    it("ignores late responses after hiding and restores only a verified draft", async () => {
      await mountTeacher();
      await click("Ostavi komentar");
      await fill("Zadrži moj tekst.");
      let finish!: () => void;
      read.mockImplementationOnce(() => new Promise<Awaited<ReturnType<typeof readExchange>>>(resolve => {
        finish = () => resolve({ kind: "ok", data: { items: [example], candidates: [] } });
      }));
      await tick();
      const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
      await act(async () => { finish(); });
      expect(host.textContent).not.toContain(example.text);
      expect(host.querySelector("textarea")).toBeNull();
      rows = [{ ...example, revision: 2, feedback: "Nova verzija." }];
      hidden.mockReturnValue(false);
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
      expect(host.textContent).toContain("Nova verzija.");
      expect(host.querySelector("textarea")?.value).toBe("Zadrži moj tekst.");
      expect(host.textContent).not.toContain("Spremi komentar");
      expect(write).not.toHaveBeenCalled();
    });
  });

  it("only restores a typed draft after the same shared reflection is verified again", async () => {
    await mountTeacher();
    await click("Ostavi komentar");
    await fill("Moja nedovršena misao.");
    const visibility = async (hidden: boolean) => {
      vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    };
    await visibility(true);
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.textContent).not.toContain(example.text);
    await visibility(false);
    expect(host.querySelector("textarea")?.value).toBe("Moja nedovršena misao.");
    await visibility(true);
    rows = [];
    await visibility(false);
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.textContent).toContain("Nema podijeljenih osvrta.");
    expect(write).not.toHaveBeenCalled();
  });

  it("removes a revoked reflection and unsent feedback after a refresh", async () => {
    await mountTeacher();
    await click("Ostavi komentar");
    await fill("Pitanje.");
    rows = [];
    await tick();
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.textContent).not.toContain(example.text);
    expect(host.textContent).toContain("Nema podijeljenih osvrta.");
    expect(write).not.toHaveBeenCalled();
  });

  it("clears unverified content on read failure and prevents late writes", async () => {
    await mountTeacher();
    await click("Ostavi komentar");
    await fill("Pitanje.");
    current = false;
    await click("Spremi komentar");
    expect(write).not.toHaveBeenCalled();
    current = true;
    read.mockResolvedValueOnce({ kind: "denied" });
    await tick();
    expect(host.textContent).not.toContain(example.text);
    expect(host.textContent).toContain("Pristup portfelju više nije dostupan.");
  });
});
