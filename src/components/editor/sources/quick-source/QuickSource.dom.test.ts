// @vitest-environment jsdom
// ED-CIJELI (C-44): a scanned ISBN is already in the identifier field. The value is invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AUTO_PAUSE_MS, readyByItself, type LocalRead, type LookupAnswer } from "./lookup";
import { QuickSource, type QuickSourceProps } from "./QuickSource";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });

it("starts with the given identifier", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(createElement(QuickSource, { onClose: () => {}, onSubmit: () => {}, initialIdentifier: "9780000000002" })); });
  expect(host.querySelector("input")?.value).toBe("9780000000002");
});

it("starts with the author and year of a citation typed as text (r.524)", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(createElement(QuickSource, { onClose: () => {}, onSubmit: () => {}, prefill: { author: "Oglednić", year: 2020 } })); });
  const values = [...host.querySelectorAll("input")].map((i) => i.value);
  expect(values).toContain("Oglednić");
  expect(values).toContain("2020");
});

describe("ED-POB-105: without the button", () => {
  const book = { type: "book" as const, authors: [{ kind: "person" as const, family: "Horvat", given: "Ivana" }], title: "Ogledna knjiga", year: 2021, place: "Zagreb", publisher: "Ogled" };
  async function open(props: Partial<QuickSourceProps>) {
    vi.useFakeTimers();
    const lookup = vi.fn(async (): Promise<LookupAnswer> => ({ status: "found", draft: book }));
    const search = vi.fn(async () => [{ draft: book }]);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(createElement(QuickSource, { onClose: () => {}, onSubmit: () => {}, lookup, search, auto: true, ...props })); });
    const type = (input: HTMLInputElement, value: string) => act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    return { lookup, search, type, field: host.querySelector("input") as HTMLInputElement, status: () => host.querySelector("[role=status]")?.textContent,
      title: () => host.querySelector("input[name=title]") as HTMLInputElement, wait: (ms = AUTO_PAUSE_MS) => act(async () => { await vi.advanceTimersByTimeAsync(ms); }) };
  }

  it("offers a local journal check only when adding an article, without requiring a lookup", async () => {
    const o = await open({});
    const form = o.title().form!;
    const select = form.querySelector("select")!;
    const change = (type: string) => act(() => {
      select.value = type;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(form.textContent).not.toContain("bez recenzije");
    change("article");
    const journal = form.querySelector<HTMLInputElement>("input[name=journal]")!;
    const note = document.getElementById(journal.getAttribute("aria-describedby")!)!;
    expect(note.textContent).toContain("uredništvo");
    expect(note.textContent).toContain("bez recenzije");
    expect(note.textContent).toContain("knjižničara");
    expect(note.textContent).toContain("je li članak povučen");
    expect(form.querySelector<HTMLButtonElement>("button[type=submit]")!.disabled).toBe(false);
    change("book");
    expect(form.textContent).not.toContain("bez recenzije");
    await o.wait();
    expect(o.lookup).not.toHaveBeenCalled();
    expect(o.search).not.toHaveBeenCalled();
  });

  it("asks once the student stops typing, and only for the last entry", async () => {
    const o = await open({});
    await o.type(o.field, "ogledna knj");
    await o.wait(AUTO_PAUSE_MS - 1);
    await o.type(o.field, "ogledna knjiga");
    await o.wait(AUTO_PAUSE_MS - 1);
    expect(o.search).not.toHaveBeenCalled();
    await o.wait(1);
    expect(o.search.mock.calls).toEqual([["ogledna knjiga"]]);
    expect(o.title().value).toBe("Ogledna knjiga");
  });

  it("never replaces what the student wrote into the form by hand", async () => {
    const o = await open({});
    await o.type(o.field, "10.1234/izmisljeno.7");
    await o.type(o.title(), "Moj naslov");
    await o.wait();
    await o.type(o.field, "10.1234/izmisljeno.8");
    await o.wait();
    expect(o.lookup).not.toHaveBeenCalled();
    expect(o.title().value).toBe("Moj naslov");
  });

  it("keeps the form when the student starts on it while the answer is on its way", async () => {
    let answer!: (value: LookupAnswer) => void;
    const o = await open({ lookup: () => new Promise((resolve) => { answer = resolve; }) });
    await o.type(o.field, "10.1234/izmisljeno.7");
    await o.wait();
    await o.type(o.title(), "Moj naslov");
    await act(async () => answer({ status: "found", draft: book }));
    expect(o.title().value).toBe("Moj naslov");
  });

  it("sends nothing when the entry was read on the device", async () => {
    const readLocally = async (): Promise<LocalRead> => ({ kind: "reference", draft: book });
    const o = await open({ readLocally });
    await o.type(o.field, "Horvat, I. (2021). Ogledna knjiga. Zagreb: Ogled.");
    await o.wait();
    expect(o.title().value).toBe("Ogledna knjiga");
    expect(o.status()).toContain("pročitani iz reference");
    expect(o.lookup).not.toHaveBeenCalled();
    expect(o.search).not.toHaveBeenCalled();
  });

  it("does not send a sentence of the work by itself", async () => {
    const o = await open({ auto: false, initialIdentifier: "Vrt u gradu smanjuje buku." });
    await o.type(o.field, "Vrt u gradu smanjuje buku");
    await o.wait(5000);
    expect(o.search).not.toHaveBeenCalled();
  });

  it("looks a scanned ISBN up at once", async () => {
    const o = await open({ initialIdentifier: "9783161484100" });
    await o.wait(0);
    expect(o.lookup).toHaveBeenCalledTimes(1);
  });

  it("knows which entries are complete", () => {
    for (const text of ["10.1234/x.1", "978-3-16-148410-0", "https://primjer.invalid/a", "ogledni vrt"]) expect(readyByItself(text), text).toBe(true);
    for (const text of ["", "vrt", "kompostiranje", "10.12", "https://", "978-3-16", "vrt u"]) expect(readyByItself(text), text).toBe(false);
  });
});
