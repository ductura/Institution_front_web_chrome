import { expect, it } from "vitest";

import { EXIT_COPY_KEY_PREFIX } from "@/client/device-forget";

import { dropExpiredExitCopies, EXIT_COPY_PREFIX, EXIT_COPY_TTL_MS, hasExitCopies, keepExitCopy, readExitCopies } from "./recovery";

function storage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    key: (i) => Array.from(data.keys())[i] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: (key) => { data.delete(key); },
    clear: () => data.clear(),
  };
}

it("only offers copies to the matching journal scope and keeps successive text backups", () => {
  const store = storage();
  expect(hasExitCopies(store, "demo-student-a", 30)).toBe(false);
  const assignmentId = "izmisljeni-rad";
  const first = { assignmentId, at: 10, text: "Prva ogledna verzija" };
  const second = { assignmentId, at: 20, text: "Druga ogledna verzija" };
  expect(keepExitCopy(store, "demo-student-a", first)).toBe(true);
  expect(keepExitCopy(store, "demo-student-a", second)).toBe(true);
  expect(hasExitCopies(store, "demo-student-a", 30)).toBe(true);
  // SIG-ODJAVA-WEB: another scope's copies never count for this one.
  expect(hasExitCopies(store, "demo-student-b", 30)).toBe(false);
  expect(hasExitCopies(store, "demo-student", 30)).toBe(false);
  expect(readExitCopies(store, "demo-student", 30)).toEqual([]);
  expect(readExitCopies(store, "demo-student-b", 30)).toEqual([]);
  expect(readExitCopies(store, "demo-student-a", 30).map(({ copy }) => copy)).toEqual([second, first]);
});

it("an existing journal needs only a recovery link and repeat sign-outs refresh it", () => {
  const store = storage();
  const copy = { assignmentId: "izmisljeni-rad", at: 10, text: null };
  keepExitCopy(store, "demo-student-a", copy);
  keepExitCopy(store, "demo-student-a", { ...copy, at: 20 });
  expect(readExitCopies(store, "demo-student-a", 30).map(({ copy }) => copy)).toEqual([{ ...copy, at: 20 }]);
});

it("ED-POB-09: when storage is full a new text backup can replace expired copies only", () => {
  const store = storage();
  const at = Date.now();
  const scope = "demo-student-a";
  const copy = { assignmentId: "rad-a", at, text: "Zadnji odlomak" };
  const old = { ...copy, at: at - EXIT_COPY_TTL_MS - 1, text: "Istekla kopija" };
  const live = { ...copy, at: at - 1, text: "Prethodni odlomak" };
  keepExitCopy(store, scope, old);
  keepExitCopy(store, scope, live);
  const write = store.setItem;
  store.setItem = (key, value) => {
    if (store.length >= 2) throw new DOMException("Full", "QuotaExceededError");
    write(key, value);
  };
  expect(keepExitCopy(store, scope, copy)).toBe(true);
  expect(keepExitCopy(store, scope, { ...copy, text: "Još jedan odlomak" })).toBe(false);
  expect(readExitCopies(store, scope, at).map(({ copy }) => copy)).toEqual([copy, live]);
});

it("reports unavailable or full storage and ignores damaged copies", () => {
  const copy = { assignmentId: "izmisljeni-rad", at: 10, text: "Ogledni tekst" };
  const store = storage();
  store.setItem("ductura:editor-exit:demo-student-a:bad", "{");
  store.setItem("ductura:editor-exit:demo-student-a:invalid", '{"assignmentId":"izmisljeni-rad","at":1e20,"text":null}');
  expect(readExitCopies(store, "demo-student-a")).toEqual([]);
  expect(keepExitCopy(null, "demo-student-a", copy)).toBe(false);
  store.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  expect(keepExitCopy(store, "demo-student-a", copy)).toBe(false);
});

it("SIG-ODJAVA-WEB: a copy stays readable for its full seven days and goes at the first read after them", () => {
  const store = storage();
  const at = Date.UTC(2026, 11, 1, 9);
  const copy = { assignmentId: "izmisljeni-rad", at, text: "Ogledni tekst" };
  keepExitCopy(store, "demo-student-a", copy);
  expect(readExitCopies(store, "demo-student-a", at + EXIT_COPY_TTL_MS).map(({ copy }) => copy)).toEqual([copy]);
  expect(hasExitCopies(store, "demo-student-a", at + EXIT_COPY_TTL_MS)).toBe(true);
  expect(store.length).toBe(1);
  expect(readExitCopies(store, "demo-student-a", at + EXIT_COPY_TTL_MS + 1)).toEqual([]);
  expect(store.length).toBe(0);
  expect(EXIT_COPY_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
});

it("SIG-ODJAVA-WEB: expired copies of any scope are dropped, live and damaged ones are left and counted", () => {
  const store = storage();
  const now = Date.UTC(2026, 11, 9, 9);
  keepExitCopy(store, "demo-student-a", { assignmentId: "rad-a", at: now - EXIT_COPY_TTL_MS - 1, text: "Stari ogledni tekst" });
  keepExitCopy(store, "demo-student-b", { assignmentId: "rad-b", at: now - EXIT_COPY_TTL_MS - 1, text: null });
  keepExitCopy(store, "demo-student-b", { assignmentId: "rad-c", at: now - 1, text: "Svjež ogledni tekst" });
  // A copy dated ahead of this device's clock is never lost early.
  keepExitCopy(store, "demo-student-c", { assignmentId: "rad-d", at: now + 60_000, text: null });
  store.setItem(`${EXIT_COPY_PREFIX}demo-student-a:bad`, "{");
  store.setItem("ductura.theme", "dark");
  expect(dropExpiredExitCopies(store, now)).toBe(3);
  expect(readExitCopies(store, "demo-student-a", now)).toEqual([]);
  expect(readExitCopies(store, "demo-student-b", now).map(({ copy }) => copy.assignmentId)).toEqual(["rad-c"]);
  expect(readExitCopies(store, "demo-student-c", now)).toHaveLength(1);
  expect(store.getItem("ductura.theme")).toBe("dark");
  expect(dropExpiredExitCopies(storage(), now)).toBe(0);
});

it("the copies use the prefix the sign-out keeps on the device", () => {
  expect(EXIT_COPY_PREFIX).toBe(EXIT_COPY_KEY_PREFIX);
});
