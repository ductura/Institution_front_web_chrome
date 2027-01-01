// @vitest-environment jsdom
// IDN-16: the note form and the track in the English interface. A file of its own, so the English words are not
// loaded yet. Invented data only.
import { act, createElement, Fragment } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "../../../../i18n/LocaleProvider";
import { storeLocale, type LocaleCall } from "../../../../i18n/interface-locale";
import NoteForm from "./NoteForm";
import Track from "./Track";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const call = (async () => ({ ok: true, status: 200, body: { locale: "en" } })) as unknown as LocaleCall;
const SESSION = { from: "2026-10-28T08:50:00Z", to: "2026-10-28T09:50:00Z" };
const PASTE = { at: { from: "2026-10-28T09:00:00Z", to: "2026-10-28T09:05:00Z" }, characters: 900 };

describe("the summary's note form and track in English", () => {
  it("writes the fields, the note's error and the sessions in English", async () => {
    storeLocale(window.localStorage, "en");
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const onAdd = vi.fn();
    await act(async () => {
      root.render(createElement(LocaleProvider, { call, children: createElement(Fragment, null,
        createElement(NoteForm, { online: true, onAdd, onAdded: () => undefined, onCancel: () => undefined }),
        createElement(Track, { input: { sessions: [SESSION], pastes: [PASTE], gaps: [] } })) }));
    });
    await act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((done) => setTimeout(done, 0)); });
    await act(async () => { await vi.dynamicImportSettled(); });
    await act(async () => { host.querySelector("form")!.requestSubmit(); });

    const text = host.textContent ?? "";
    expect(text).toContain("Note on the work (optional)");
    expect(text).toContain("Write a note or cancel.");
    expect(text).toContain("How the work came about");
    expect(text).toContain("Paste above the threshold");
    expect(host.querySelector("button[aria-label]")!.getAttribute("aria-label")).toMatch(/^Session 1: .+ to .+, 1 h 00 min$/);
    expect(host.querySelector("[title]")!.getAttribute("title")).toContain("segment around");
    expect(onAdd).not.toHaveBeenCalled();
    act(() => root.unmount());
    host.remove();
  });
});
