// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { CURRENT_KEY } from "@/client/session-marks";
import { forgetTabData, REVISION_NOTES_KEY } from "@/client/tab-data";
import { noteDraft } from "./pending-note";

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

it("restores only the same item and round, discards sent drafts and clears all notes at logout", () => {
  localStorage.setItem(CURRENT_KEY, JSON.stringify({ tag: "session-a", at: 1 }));
  const first = noteDraft("item/1", "session-a");
  expect(first.write("Nedostaje godina.")).toBe(true);
  expect(noteDraft("item/1", "session-a").read()).toBe("Nedostaje godina.");
  expect(noteDraft("item/2", "session-a").read()).toBe("");
  noteDraft("other/1", "session-a").write("Izvor");
  first.write("");
  expect(noteDraft("item/1", "session-a").read()).toBe("");
  expect(noteDraft("other/1", "session-a").read()).toBe("Izvor");
  forgetTabData();
  expect(sessionStorage.getItem(REVISION_NOTES_KEY)).toBeNull();
});

it("never restores or writes another session's drafts", () => {
  expect(noteDraft("i", null).write("Bez sesije")).toBe(false);
  localStorage.setItem(CURRENT_KEY, JSON.stringify({ tag: "session-a", at: 1 }));
  const old = noteDraft("i", "session-a");
  old.write("Skica");
  localStorage.setItem(CURRENT_KEY, JSON.stringify({ tag: "session-b", at: 2 }));
  expect(noteDraft("i", "session-b").read()).toBe("");
  expect(old.write("Kasna izmjena")).toBe(false);
  expect(old.read()).toBe("");
});
