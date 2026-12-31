// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { claimDevice, forgetPersonOnDevice } from "@/client/device-forget";
import { PhotoNotes } from "./PhotoNotes";
import { photoNotesHr as t } from "./photo-messages.hr";
import { devicePhotoStore, PhotoOwnerUnknown, type PhotoNote } from "./photo-store";

const A = "a".repeat(64);
const B = "b".repeat(64);

/** The few IndexedDB calls the store makes, answered from a map that outlives every opening. */
function fakeIndexedDb() {
  const rows = new Map<string, { id: string }>();
  const later = (f: () => void) => { setTimeout(f, 0); };
  const transaction = () => {
    const tx = {
      oncomplete: null as null | (() => void),
      objectStore: () => ({
        getAll: () => ({ result: [...rows.values()] }),
        get: (id: string) => ({ result: rows.get(id) }),
        put: (row: { id: string }) => { rows.set(row.id, row); return { result: row.id }; },
        delete: (id: string) => { rows.delete(id); return { result: undefined }; },
      }),
    };
    later(() => tx.oncomplete?.());
    return tx;
  };
  const open = () => {
    const request = { result: { transaction, close: () => {} }, onsuccess: null as null | (() => void) };
    later(() => request.onsuccess?.());
    return request;
  };
  return { rows, open };
}

const note = (id: string): PhotoNote =>
  ({ id, documentId: "d1", at: "2026-01-01T00:00:00Z", image: new Blob(), note: id, done: false });
let db: ReturnType<typeof fakeIndexedDb>;

beforeEach(() => {
  db = fakeIndexedDb();
  localStorage.clear();
  vi.stubGlobal("indexedDB", db);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe("devicePhotoStore", () => {
  it("shows a person's photos only to that person, across sign-out and another sign-in", async () => {
    claimDevice(A);
    await devicePhotoStore().put(note("od-a"));
    forgetPersonOnDevice();
    await expect(devicePhotoStore().list("d1")).rejects.toBeInstanceOf(PhotoOwnerUnknown);

    claimDevice(B);
    const asB = devicePhotoStore();
    expect(await asB.list("d1")).toEqual([]);
    await asB.remove("od-a");
    await asB.put(note("od-b"));

    forgetPersonOnDevice();
    claimDevice(A);
    expect(await devicePhotoStore().list("d1")).toEqual([note("od-a")]);
  });

  it("writes nothing for a panel opened before the person changed", async () => {
    claimDevice(A);
    const opened = devicePhotoStore();
    forgetPersonOnDevice();
    claimDevice(B);
    await expect(opened.put(note("kasno"))).rejects.toBeInstanceOf(PhotoOwnerUnknown);
    expect(db.rows.size).toBe(0);
  });

  it("tells the student when the person is not known", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    await act(async () => root.render(<PhotoNotes documentId="d1" />));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.noOwner);
    act(() => root.unmount());
    host.remove();
  });
});
