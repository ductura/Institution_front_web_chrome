// @vitest-environment jsdom
// ED-16 (NF2-P14): "Povijest i usporedba": names of the versions, the dialog's states and the one request.
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestWorkCompare, requestWorkHistory, WORK_HISTORY_EVENT, workHistoryOffered } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { HIDDEN_TIME } from "../../../../../../src/client/hidden-time";
import type { ComparisonApi } from "../../../../../../src/components/editor/diff/comparison-read.ts";
import { fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import type { TimeMachinePort, Version, VersionsRead } from "../../student/time-machine/model";
import { workHistoryHr as t } from "./messages.hr";
import { historyRows, refreshed, versionAt } from "./work-history";
import { WorkHistoryHost } from "./WorkHistoryHost";
import { WorkHistoryDialog } from "./WorkHistoryDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialog; the shared Dialog only needs the calls to exist.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

let host: HTMLDivElement | null = null;
const roots: Root[] = [];
afterEach(() => {
  act(() => { roots.splice(0).forEach((root) => root.unmount()); });
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  host = null;
});

async function mount(node: ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => { root.render(node); });
  return host;
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const ask = async () => {
  await act(async () => { requestWorkHistory(); });
  await act(async () => { await vi.dynamicImportSettled(); });
  await settle();
};
/** The newest copy, "Verzija 3" of the fake port. */
const copyButton = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('[aria-labelledby="work-history-copies"] li button');
const title3 = t.versionTitle("Verzija 3", t.day("2026-11-20T09:15:00.000Z"));
const noComparison = (async () => ({ ok: true, body: { versions: [], nextBeforeRevision: null } })) as unknown as ComparisonApi;
const version = (kind: Version["kind"], revision: number): Version => ({ kind, revision, savedMinute: "2026-11-20T09:15:00.000Z" });

describe("historyRows", () => {
  it("names submissions by their place and other versions by revision, newest first", () => {
    const rows = historyRows([version("submission", 2), version("checkpoint", 5), version("submission", 7), version("checkpoint", 1)]);
    expect(rows.map((r) => r.name)).toEqual(["Predaja 2", "Verzija 5", "Predaja 1", "Verzija 1"]);
    expect(rows[0]!.day).toBe(t.day("2026-11-20T09:15:00.000Z"));
  });

  it("says in words that the time of a submission is hidden", () => {
    expect(historyRows([{ ...version("submission", 2), savedMinute: null }])[0]!.day).toBe(HIDDEN_TIME);
  });

  it("shows the name of a saved point instead of its revision", () => {
    const rows = historyRows([{ ...version("checkpoint", 5), name: "Prije preslagivanja Analize" }, version("checkpoint", 3)]);
    expect(rows.map((r) => r.name)).toEqual(["Prije preslagivanja Analize", "Verzija 3"]);
  });

  it("names a submission by revision when older versions are not listed", () => {
    expect(historyRows([version("submission", 9)], true).map((r) => r.name)).toEqual(["Verzija 9"]);
  });
});

describe("versionAt (R-65)", () => {
  const at = (revision: number, savedMinute: string): Version => ({ kind: "checkpoint", revision, savedMinute });
  // 10:00 and 12:00 in Zagreb (UTC+1 in November).
  const list = [at(2, "2026-11-20T11:00:00.000Z"), at(1, "2026-11-20T09:00:00.000Z")];

  it("takes the newest version that already stood then, on the person's clock", () => {
    expect(versionAt(list, false, "2026-11-20T11:59")).toBe(1);
    expect(versionAt(list, false, "2026-11-20T12:00")).toBe(2);
    expect(versionAt(list, false, "2026-11-21T00:00")).toBe(2);
  });

  it("says whether there was none or it is among the versions not loaded yet", () => {
    expect(versionAt(list, false, "2026-11-20T09:59")).toBe("none");
    expect(versionAt(list, true, "2026-11-20T09:59")).toBe("older");
  });
});

describe("refreshed", () => {
  const page = (more: boolean, ...numbers: number[]) => ({ versions: numbers.map((n) => version("checkpoint", n)), more });
  const numbers = (list: { versions: readonly Version[] }) => list.versions.map((v) => v.revision);

  it("keeps the older pages under the first page read again", () => {
    const next = refreshed(page(false, 5, 4, 3, 2, 1), page(true, 6, 5, 4));
    expect(numbers(next)).toEqual([6, 5, 4, 3, 2, 1]);
    expect(next.more).toBe(false);
  });

  it("starts over when versions could be missing between the two, or when the first page is the whole list", () => {
    expect(refreshed(page(false, 3, 2, 1), page(true, 9, 8, 7))).toEqual(page(true, 9, 8, 7));
    expect(refreshed(page(true, 5, 4), page(false, 5, 4))).toEqual(page(false, 5, 4));
  });
});

describe("requestWorkHistory", () => {
  it("says whether a host took the request", () => {
    expect(requestWorkHistory()).toBe(false);
    const take = (e: Event) => e.preventDefault();
    document.addEventListener(WORK_HISTORY_EVENT, take);
    expect(requestWorkHistory()).toBe(true);
    document.removeEventListener(WORK_HISTORY_EVENT, take);
  });
});

describe("WorkHistoryHost", () => {
  it("opens on the request and lists the versions with the way to the comparison of sent ones", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ versions: [], nextBeforeRevision: null }));
    const port = fakeTimeMachinePort();
    const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port, client: noComparison }));
    expect(el.querySelector("dialog")).toBeNull();
    await ask();
    expect(el.querySelector("dialog h2")?.textContent).toBe(t.title);
    expect(el.textContent).toContain(t.listTitle);
    expect([...el.querySelectorAll("[data-work-history] li button")].map((b) => b.textContent))
      .toEqual([`Predaja 1${t.day("2026-11-19T10:00:00.000Z")}, ${t.sentMark}`, `Verzija 3${t.day("2026-11-20T09:15:00.000Z")}`, `Verzija 1${t.day("2026-11-18T08:30:00.000Z")}`]);
    // Each list stands under its own title: a copy was never sent.
    expect([...el.querySelectorAll("[data-work-history] section")].map((s) => [s.querySelector("h3")?.textContent, s.querySelectorAll("li").length]))
      .toEqual([[t.listTitle, 1], [t.copiesTitle, 2]]);
    // The two selects of a comparison stand in its own window; here a select only narrows the lists to a day.
    expect([...el.querySelectorAll("[data-work-history] select")].map((s) => s.closest("label")?.querySelector("span")?.textContent)).toEqual([t.dayFilter]);
    await act(async () => { [...el.querySelectorAll("button")].find((b) => b.textContent === t.compareVersions)!.click(); });
    await act(async () => { await vi.dynamicImportSettled(); });
    await settle();
    // The comparison is a window of its own and takes the place of the history.
    expect(el.querySelector("[data-work-history]")).toBeNull();
    expect(el.querySelectorAll("dialog[open]")).toHaveLength(1);
    // Without two sent versions there is nothing to choose: the reason is shown instead of the choices.
    expect(el.textContent).toContain("Za usporedbu su potrebne dvije poslane verzije.");
    expect(el.querySelector("select")).toBeNull();
    // Its way back to the history opens the list again.
    await act(async () => { [...el.querySelectorAll("button")].find((b) => b.textContent === t.title)!.click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(el.querySelector("[data-work-history]")?.textContent).toContain(t.listTitle);
  });

  it("opens the version that stood at the chosen date and time, or says why not (R-65)", async () => {
    const el = await mount(createElement(WorkHistoryDialog, { open: true, onClose: () => undefined, documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort(), onCompare: () => undefined }));
    await settle();
    const input = () => el.querySelector<HTMLInputElement>('input[type="datetime-local"]')!;
    const pick = async (value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), value);
        input().dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => { el.querySelector<HTMLButtonElement>('[data-version-at] button')!.click(); });
      await settle();
    };
    await pick("2026-11-01T00:00");
    expect(el.textContent).toContain(t.atNone);
    // 19 November 12:00 in Zagreb: the submission of 11:00 that day stood, the copy of the 20th did not exist yet.
    await pick("2026-11-19T12:00");
    expect(el.querySelector("dialog h2")?.textContent).toBe(t.versionTitle("Predaja 1", t.day("2026-11-19T10:00:00.000Z")));
  });

  it("loads the history on a direct link without another request", async () => {
    const previous = location.href;
    try {
      history.replaceState(null, "", "?povijest=1");
      const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort(), client: noComparison }));
      await act(async () => { await vi.dynamicImportSettled(); });
      await settle();
      expect(el.querySelector("dialog[open] h2")?.textContent).toBe(t.title);
      expect(el.querySelector("[data-work-history]")?.textContent).toContain(t.listTitle);
    } finally {
      history.replaceState(null, "", previous);
    }
  });

  it("shows one version only for reading and goes back to the list", async () => {
    const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort(), client: noComparison }));
    await ask();
    await act(async () => { copyButton(el)!.click(); });
    await settle();
    expect(el.querySelector("dialog h2")?.textContent).toBe(title3);
    expect(el.querySelector("[role=document]")?.getAttribute("aria-label")).toBe(t.readOnly("Verzija 3"));
    expect(el.querySelector("[data-version-text='3']")?.textContent).toContain("Ogledni odlomak verzije 3.");
    expect(el.querySelector("[data-work-history] a")?.getAttribute("href")).toBe("/r?iz=history&verzija=3");
    const back = [...el.querySelectorAll("button")].find((b) => b.textContent === t.back)!;
    await act(async () => { back.click(); });
    expect(el.querySelector("dialog h2")?.textContent).toBe(t.title);
  });

  it("returns directly to the list after opening version text from a comparison", async () => {
    const el = await mount(createElement(WorkHistoryDialog, {
      open: true, onClose: () => {}, documentId: "dok-1", replayHref: "/r",
      port: fakeTimeMachinePort(), onCompare: () => {},
      readCurrent: () => ({ nodes: [], sources: [] }),
    }));
    await settle();
    const click = async (label: string) => {
      const button = [...el.querySelectorAll("button")].find((item) => item.textContent === label)!;
      await act(async () => { button.click(); });
      await settle();
    };
    await act(async () => { copyButton(el)!.click(); });
    await settle();
    expect(el.querySelector("dialog h2")?.textContent).toBe(title3);
    expect(el.querySelector("[role=document]")?.getAttribute("aria-label")).toBe(t.compareCurrentTitle("Verzija 3"));
    expect(el.querySelector("[data-work-history] a")?.getAttribute("href")).toBe("/r?iz=history&verzija=3");
    await click(t.showText);
    expect(el.querySelector("dialog h2")?.textContent).toBe(title3);
    expect(el.querySelector("[role=document]")?.getAttribute("aria-label")).toBe(t.readOnly("Verzija 3"));
    expect(el.querySelector("[data-work-history] a")?.getAttribute("href")).toBe("/r?iz=history&verzija=3");
    await click(t.back);
    expect(el.querySelector("dialog h2")?.textContent).toBe(t.title);
    expect(el.querySelectorAll("[data-work-history] li button")).toHaveLength(3);
  });

  it("links a selected submission by its revision, not its order or timestamp", async () => {
    const port = fakeTimeMachinePort([version("submission", 17), version("checkpoint", 34)]);
    const read = vi.spyOn(port, "version");
    const el = await mount(createElement(WorkHistoryDialog, {
      open: true, onClose: () => {}, documentId: "dok-1", replayHref: "/r?iz=history", port, onCompare: () => {},
    }));
    await settle();
    expect(read).not.toHaveBeenCalled();
    await act(async () => { el.querySelector<HTMLButtonElement>("[data-work-history] li button")!.click(); });
    await settle();
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith("dok-1", 17);
    const link = el.querySelector("[data-work-history] a");
    expect(link?.textContent).toBe(t.replayVersion);
    expect(link?.getAttribute("href")).toBe("/r?iz=history&verzija=17");
  });

  it.each(["text", "comparison"])("withholds the version link when the %s read returns another revision", async mode => {
    const port = fakeTimeMachinePort();
    const mismatch = await port.version("dok-1", 1);
    vi.spyOn(port, "version").mockResolvedValue(mismatch);
    const el = await mount(createElement(WorkHistoryDialog, {
      open: true, onClose: () => {}, documentId: "dok-1", replayHref: "/r?iz=history", port, onCompare: () => {},
      ...(mode === "comparison" ? { readCurrent: () => ({ nodes: [], sources: [] }) } : {}),
    }));
    await settle();
    await act(async () => { copyButton(el)!.click(); });
    await settle();
    expect(el.querySelector("[role=alert]")?.textContent).toBe(mode === "comparison" ? t.compareCurrentFailed : t.textFailed);
    expect(el.querySelector("[data-work-history] a")).toBeNull();
  });

  it("ignores an earlier read of the same version after leaving and reopening its view", async () => {
    const port = fakeTimeMachinePort();
    const saved = await port.version("dok-1", 3);
    let finish!: (value: typeof saved) => void;
    vi.spyOn(port, "version").mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({ kind: "signedOut" });
    const el = await mount(createElement(WorkHistoryDialog, {
      open: true, onClose: () => {}, documentId: "dok-1", replayHref: "/r?iz=history", port, onCompare: () => {},
    }));
    await settle();
    const first = () => copyButton(el)!;
    await act(async () => { first().click(); });
    expect(el.querySelector("[data-work-history] a")).toBeNull();
    await act(async () => { [...el.querySelectorAll("button")].find(b => b.textContent === t.back)!.click(); });
    await act(async () => { first().click(); });
    await act(async () => { finish(saved); });
    expect(el.querySelector("[role=alert]")?.textContent).toBe(t.signedOut);
    expect(el.querySelector("[data-work-history] a")).toBeNull();
  });

  it("still offers replay when there are no versions yet", async () => {
    const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort([]), client: noComparison }));
    await ask();
    expect(el.querySelector("[role=status]")?.textContent).toBe(t.empty);
    expect(el.querySelector('[data-work-history] a[href="/r"]')?.textContent).toBe(t.replay);
  });

  it("says that no version was sent only when there is no older page that may hold one", async () => {
    const copies = [{ kind: "checkpoint" as const, revision: 31, savedMinute: "2026-11-02T10:00:00.000Z" }];
    const versions = vi.fn<TimeMachinePort["versions"]>().mockResolvedValue({ kind: "ready", versions: copies, more: true });
    const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: { ...fakeTimeMachinePort(), versions }, client: noComparison }));
    await ask();
    expect(el.querySelector("[data-older-versions]")?.textContent).toBe(t.more);
    expect(el.textContent).not.toContain(t.empty);
  });

  describe("older versions and the day", () => {
    const at = (kind: Version["kind"], revision: number, savedMinute: string): Version => ({ kind, revision, savedMinute });
    const first = async () => ({ kind: "ready" as const, versions: [at("checkpoint", 4, "2026-11-04T10:00:00.000Z")], more: true });
    const press = async (el: HTMLElement, label: string) => {
      await act(async () => { [...el.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); });
      await settle();
    };
    const names = (el: HTMLElement) => [...el.querySelectorAll("[data-work-history] li button")].map((b) => b.textContent);
    const choose = (el: HTMLElement, label: string) => act(async () => {
      const select = el.querySelector("select")!;
      select.value = [...select.options].find((o) => o.textContent === label)!.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const openWith = async (port: Partial<TimeMachinePort>) => {
      const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: { ...fakeTimeMachinePort(), versions: first, ...port }, client: noComparison }));
      await ask();
      return el;
    };

    it("reads older pages from the last loaded revision, also while a day is chosen, and says when all are there", async () => {
      const cursors: number[] = [];
      const el = await openWith({ older: async (_id, before) => {
        cursors.push(before);
        // Both instants fall on 2 November in UTC, on two days in Zagreb.
        return before === 4 ? { kind: "ready", more: true, versions: [at("submission", 3, "2026-11-02T23:00:00.000Z"), at("checkpoint", 2, "2026-11-02T22:59:00.000Z")] }
          : { kind: "ready", versions: [at("submission", 1, "2026-11-01T10:00:00.000Z")] };
      } });
      expect(el.querySelector("select")).toBeNull();
      await press(el, t.loadOlder);
      expect(names(el)).toHaveLength(3);
      await choose(el, "02.11.2026.");
      expect(names(el)).toEqual([expect.stringContaining("Verzija 2")]);
      expect(el.textContent).toContain(t.emptyDay);
      await choose(el, "03.11.2026.");
      expect(names(el)).toEqual([expect.stringContaining("Verzija 3")]);
      await press(el, t.loadOlder);
      expect(cursors).toEqual([4, 2]);
      // The place of a submission is counted over the whole list, not over the chosen day.
      expect(names(el)).toEqual([expect.stringContaining("Predaja 2")]);
      expect(el.querySelector("[data-older-versions]")).toBeNull();
      expect(document.activeElement?.textContent).toBe(t.allLoaded);
      await choose(el, t.allDays);
      expect(names(el)).toHaveLength(4);
    });

    it("keeps the list when an older page fails, asks again, and hides it once the session ended", async () => {
      let calls = 0;
      const el = await openWith({ older: async () => {
        if (++calls === 1) throw new Error("offline");
        return { kind: "signedOut" };
      } });
      await press(el, t.loadOlder);
      expect(el.querySelector("[data-work-history] [role=alert]")?.textContent).toBe(t.olderFailed);
      expect(names(el)).toHaveLength(1);
      await press(el, t.loadOlder);
      expect(el.querySelector("[role=alert]")?.textContent).toBe(t.signedOut);
      expect(names(el)).toHaveLength(0);
    });

    it("drops an older page that arrives after the window was opened again or for another work, and asks once at a time", async () => {
      const finish: ((read: VersionsRead) => void)[] = [];
      const older = vi.fn<NonNullable<TimeMachinePort["older"]>>(() => new Promise((resolve) => { finish.push(resolve); }));
      const port: TimeMachinePort = { ...fakeTimeMachinePort(), versions: first, older };
      const el = document.createElement("div");
      document.body.append(el);
      const root = createRoot(el);
      roots.push(root);
      const show = (documentId: string, open: boolean) => act(async () => {
        root.render(createElement(WorkHistoryDialog, { open, onClose: () => {}, documentId, replayHref: "/r", port, onCompare: () => {} }));
      });
      const late: VersionsRead = { kind: "ready", versions: [at("checkpoint", 1, "2026-11-01T10:00:00.000Z")] };
      await show("A", true);
      await press(el, t.loadOlder);
      await act(async () => { [...el.querySelectorAll<HTMLButtonElement>("[aria-disabled=true]")].forEach((b) => b.click()); });
      expect(older).toHaveBeenCalledTimes(1);
      await show("A", false);
      await show("A", true);
      await act(async () => { finish[0]!(late); });
      expect(names(el)).toHaveLength(1);
      await press(el, t.loadOlder);
      await show("B", true);
      await settle();
      await act(async () => { finish[1]!({ kind: "signedOut" }); });
      expect(names(el)).toHaveLength(1);
      expect(el.querySelector("[role=alert]")).toBeNull();
    });
  });

  it("does not offer replay after the session expires", async () => {
    const versions = vi.fn<TimeMachinePort["versions"]>().mockResolvedValue({ kind: "signedOut" });
    const el = await mount(createElement(WorkHistoryHost, {
      documentId: "dok-1", replayHref: "/r", port: { ...fakeTimeMachinePort(), versions }, client: noComparison,
    }));
    await ask();
    expect(el.querySelector("[role=alert]")?.textContent).toBe(t.signedOut);
    expect(el.querySelector("[data-work-history] a")).toBeNull();
  });

  it("keeps the local text safe when the list fails, and asks again on retry", async () => {
    const versions = vi.fn<TimeMachinePort["versions"]>().mockResolvedValueOnce({ kind: "unavailable" })
      .mockResolvedValue({ kind: "ready", versions: [] });
    const port = { ...fakeTimeMachinePort(), versions };
    const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port, client: noComparison }));
    await ask();
    expect(el.querySelector("[role=alert]")?.textContent).toBe(t.failed);
    expect(el.querySelector('[data-work-history] a[href="/r"]')?.textContent).toBe(t.replay);
    const retry = [...el.querySelectorAll("button")].find((b) => b.textContent === t.retry)!;
    await act(async () => { retry.click(); });
    await settle();
    expect(versions).toHaveBeenCalledTimes(2);
    expect(el.textContent).toContain(t.empty);
    expect(el.querySelectorAll('[data-work-history] a[href="/r"]')).toHaveLength(1);
  });

  it("does not take a request while the page has no document, and does not open later by itself", async () => {
    const el = await mount(createElement(WorkHistoryHost, { documentId: "", replayHref: "/r", port: fakeTimeMachinePort(), client: noComparison }));
    expect(workHistoryOffered()).toBe(false);
    let taken = true;
    await act(async () => { taken = requestWorkHistory(); });
    expect(taken).toBe(false);
    await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort(), client: noComparison }));
    expect(workHistoryOffered()).toBe(true);
    expect(el.querySelector("dialog")).toBeNull();
  });

  describe("Spremi točku", () => {
    const named = (revision: number, name: string): Version => ({ ...version("checkpoint", revision), name }) as Version;
    const typeName = async (el: HTMLElement, value: string) => {
      const input = el.querySelector<HTMLInputElement>("[data-save-point] input")!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => { el.querySelector<HTMLButtonElement>("[data-save-point] button[type=submit]")!.click(); });
      await settle();
    };

    it("is not offered unless the work may be written", async () => {
      const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort(), client: noComparison }));
      await ask();
      expect(el.querySelector("[data-save-point]")).toBeNull();
    });

    it("saves a named point and says so only when the list shows it", async () => {
      const versions = vi.fn<TimeMachinePort["versions"]>()
        .mockResolvedValueOnce({ kind: "ready", versions: [version("checkpoint", 2)] })
        .mockResolvedValue({ kind: "ready", versions: [named(3, "Moja točka"), version("checkpoint", 2)] });
      const save = vi.fn(async () => ({ kind: "saved", revision: 3 }) as const);
      const port = { ...fakeTimeMachinePort(), versions };
      const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port, client: noComparison, canSave: true, saveCheckpoint: save }));
      await ask();
      await typeName(el, " Moja točka ");
      expect(save).toHaveBeenCalledWith("dok-1", "Moja točka");
      expect(el.querySelector("[data-save-point] p")?.textContent).toBe(t.saved("Moja točka"));
      expect([...el.querySelectorAll("[data-work-history] li button")].map((b) => b.textContent?.startsWith("Moja točka"))).toEqual([true, false]);
    });

    it("stands as in the sample: name, save, the list of copies, then one note that says who else sees them", async () => {
      const el = await mount(createElement(WorkHistoryDialog, { open: true, onClose: () => {}, documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort(), onCompare: () => {}, canSave: true, readers: "own" }));
      await settle();
      const copies = el.querySelector("[data-save-point]")!;
      expect([...copies.children].map((c) => c.tagName)).toEqual(["H3", "FORM", "UL", "P"]);
      expect(copies.lastElementChild!.textContent).toBe("Vidi ih i nastavnik. Oporavak vraća samo tekst.");
      expect(el.querySelectorAll("[data-work-history] p")).toHaveLength(1);
    });

    it.each([
      ["a team's shared work", { state: "none", formation: "student_choice", openTeams: [], documentMode: "shared_document" }, t.copyInfo.team],
      ["a work without a team", { state: "disabled" }, t.copyInfo.own],
      ["a read that failed", null, t.copyInfo.unknown],
    ])("says who sees the copies of %s", async (_, body, said) => {
      vi.stubGlobal("fetch", async () => (body === null ? Response.json({ error: "unavailable" }, { status: 503 }) : Response.json(body)));
      const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", assignmentId: "11111111-1111-4111-8111-111111111111", replayHref: "/r", port: fakeTimeMachinePort(), client: noComparison, canSave: true }));
      await ask();
      await vi.waitFor(() => expect(el.querySelector("[data-save-point]")!.lastElementChild!.textContent).toBe(said));
    });

    it("does not claim a point that the list does not show (made after the submission)", async () => {
      const save = vi.fn(async () => ({ kind: "saved", revision: 9 }) as const);
      const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort(), client: noComparison, canSave: true, saveCheckpoint: save }));
      await ask();
      await typeName(el, "Nova");
      expect(el.querySelector("[data-save-point] p")?.textContent).toBe(t.savedHidden);
    });

    it("says nothing was saved when the server holds no saved revision", async () => {
      const save = vi.fn(async () => ({ kind: "noSavedRevision" }) as const);
      const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort(), client: noComparison, canSave: true, saveCheckpoint: save }));
      await ask();
      await typeName(el, "Nova");
      const note = el.querySelector("[data-save-point] p");
      expect(note?.textContent).toBe(t.nothingSaved);
      expect(note?.getAttribute("role")).toBe("alert");
    });
  });

  it("answers the request for the comparison with two choices of the sent versions, never a later one before an earlier one", async () => {
    const sent = (revision: number) => ({ kind: "submission", revision, savedMinute: "2026-11-20T09:15:00.000Z", afterDeadline: false });
    vi.stubGlobal("fetch", async () => Response.json({ versions: [sent(7), sent(5), sent(3)], nextBeforeRevision: null }));
    const calls: string[] = [];
    const client = (async (id: string, input: { query?: { from: string; to: string } }) => {
      expect(id).toBe("work.compare.get");
      calls.push(`${input.query!.from}>${input.query!.to}`);
      return { ok: true, body: { from: Number(input.query!.from), to: Number(input.query!.to), blocks: [] } };
    }) as unknown as ComparisonApi;
    const el = await mount(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort(), client }));
    await act(async () => { expect(requestWorkCompare()).toBe(true); });
    await act(async () => { await vi.dynamicImportSettled(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    const selects = [...el.querySelectorAll("select")];
    expect(selects).toHaveLength(2);
    expect([...el.querySelectorAll("label > span")].map((l) => l.textContent)).toEqual(["Prije", "Poslije"]);
    // The newest sent version has nothing after it, so it is not offered as the earlier one.
    expect([...selects[0]!.querySelectorAll("option")].map((o) => o.value)).toEqual(["3", "5"]);
    expect(calls).toEqual(["5>7"]);
    await act(async () => {
      const select = selects[0] as HTMLSelectElement;
      select.value = "3";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
    expect(calls).toEqual(["5>7", "3>7"]);
  });
});

it("closes the device preview when the current reader no longer owns that copy, even with the same id", async () => {
  const port = fakeTimeMachinePort();
  const copy = (text: string) => ({
    id: 1, at: "2026-12-01T10:00:00Z", keptByAuthor: false,
    document: JSON.stringify({ schemaVersion: 1, nodes: [{ type: "paragraph", id: "cccccccc-cccc-4ccc-8ccc-000000000001", children: [{ type: "text", text, marks: [] }] }] }),
  });
  const first = copy("Prvi primjer.");
  const second = copy("Drugi primjer.");
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  roots.push(root);
  const show = async (deviceCopies: typeof first[]) => {
    await act(async () => {
      root.render(createElement(WorkHistoryDialog, { open: true, onClose: () => {}, documentId: "rad", replayHref: "/r", port, onCompare: () => {}, deviceCopies }));
    });
  };
  const open = () => act(async () => { el.querySelector<HTMLButtonElement>("[data-device-copies] button")!.click(); });
  await show([first]);
  await open();
  expect(el.textContent).toContain("Prvi primjer.");
  await show([second]);
  expect(el.textContent).not.toContain("Prvi primjer.");
  await open();
  expect(el.textContent).toContain("Drugi primjer.");
  await show([]);
  expect(el.textContent).not.toContain("Drugi primjer.");
});
