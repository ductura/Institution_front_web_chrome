import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { claimDevice, deviceOwner } from "./device-forget";
import { followLogoutNatively, forgetAfterLogout, forgetOnDevice, signOutHere } from "./logout-request";
import { forgetSourcePdfs, keepSourcePdf, readSourcePdf, SOURCE_PDF_DB } from "./source-pdf-store";

// ED-POB-109: the PDFs attached to sources leave the device with the person, and the next person never gets one.
const ANA = "a".repeat(64);
const IVA = "b".repeat(64);
const pdf = () => new File(["%PDF-1.4 ogledni"], "ogledni.pdf", { type: "application/pdf" });

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    get length() { return data.size; },
  };
}

/** The keys left on the disk, whoever is signed in. Waits for a deletion asked before it, as every open does. */
function onDisk(): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(SOURCE_PDF_DB, 1);
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => { open.result.createObjectStore("files"); };
    open.onsuccess = () => {
      const keys = open.result.transaction("files").objectStore("files").getAllKeys();
      keys.onsuccess = () => { open.result.close(); resolve(keys.result); };
    };
  });
}

const signOutWith = (reached: boolean) =>
  signOutHere(null, { post: async () => reached, store: null, jar: null, announce: () => {}, forget: forgetOnDevice });

beforeEach(async () => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("sessionStorage", memoryStorage());
  claimDevice(ANA);
  expect(await keepSourcePdf(ANA, "w1", "s1", pdf())).toBe(true);
  expect(await onDisk()).toEqual([[ANA, "w1", "s1"]]);
});
afterEach(async () => {
  await forgetSourcePdfs();
  vi.unstubAllGlobals();
});

describe("PDFs of sources at the sign-out", () => {
  it("are deleted from the disk by a confirmed sign-out", async () => {
    expect(await signOutWith(true)).toBe(true);
    expect(await onDisk()).toEqual([]);
    claimDevice(ANA);
    expect(await readSourcePdf(ANA, "w1", "s1")).toBeNull();
  });

  it("are deleted by the native follow-up too, asked before the page leaves", async () => {
    const remove = vi.spyOn(indexedDB, "deleteDatabase");
    let askedFirst = false;
    const createElement = () => ({ submit: () => { askedFirst = remove.mock.calls.length > 0; } });
    vi.stubGlobal("document", { body: { append: () => undefined }, createElement });
    followLogoutNatively();
    remove.mockRestore();
    expect(askedFirst).toBe(true);
    expect(await onDisk()).toEqual([]);
  });

  it("stay for the person when the route did not confirm the sign-out: they are still signed in", async () => {
    expect(await signOutWith(false)).toBe(false);
    expect(await onDisk()).toEqual([[ANA, "w1", "s1"]]);
    expect((await readSourcePdf(ANA, "w1", "s1"))?.name).toBe("ogledni.pdf");
  });

  it("are deleted also when a later step of the clearing throws", async () => {
    vi.stubGlobal("navigator", { get serviceWorker() { throw new Error("security"); } });
    vi.stubGlobal("localStorage", { get length() { throw new Error("storage"); }, getItem() { throw new Error("storage"); } });
    forgetAfterLogout();
    expect(await onDisk()).toEqual([]);
  });

  it("never reach the next person when the browser closed before the deletion, and go at their first read", async () => {
    // The route ended the session, but nothing on the device was cleared: the mark is still the first person's.
    expect(deviceOwner()).toBe(ANA);
    claimDevice(IVA);
    expect(await readSourcePdf(IVA, "w1", "s1")).toBeNull();
    expect(await onDisk()).toEqual([]);
    claimDevice(ANA);
    expect(await readSourcePdf(ANA, "w1", "s1")).toBeNull();
  });

  it("never reach the next person when the browser refused the deletion", async () => {
    const refused = vi.spyOn(indexedDB, "deleteDatabase").mockImplementation(() => { throw new Error("security"); });
    expect(await signOutWith(true)).toBe(true);
    refused.mockRestore();
    expect(await onDisk()).toEqual([[ANA, "w1", "s1"]]);
    claimDevice(IVA);
    expect(await readSourcePdf(IVA, "w1", "s1")).toBeNull();
    expect(await onDisk()).toEqual([]);
  });

  it("a file being attached at the click is not written after the sign-out", async () => {
    const attaching = keepSourcePdf(ANA, "w1", "s2", pdf());
    expect(await signOutWith(true)).toBe(true);
    await attaching;
    expect(await onDisk()).toEqual([]);
  });

  it("the next person's own file survives the end of the previous person's sign-out", async () => {
    await signOutWith(true);
    claimDevice(IVA);
    expect(await keepSourcePdf(IVA, "w9", "s9", pdf())).toBe(true);
    expect(await onDisk()).toEqual([[IVA, "w9", "s9"]]);
    expect((await readSourcePdf(IVA, "w9", "s9"))?.name).toBe("ogledni.pdf");
  });
});
