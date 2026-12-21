// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { hslHex, MARKER_PALETTE, safeMarker } from "./marker-palette";
import { MarkerPalette } from "./MarkerPalette";
import { dictationAvailable, readAloud, speechSupport, startDictation } from "./speech";
import { SpeechControls } from "./SpeechControls";

it("has 51 unique colours and accepts only palette values or hex", () => {
  expect(MARKER_PALETTE).toHaveLength(51);
  expect(new Set(MARKER_PALETTE.map((c) => c.id)).size).toBe(51);
  expect(safeMarker(MARKER_PALETTE[0]!.value)).toBe(MARKER_PALETTE[0]!.value);
  expect(safeMarker("#ffcc00")).toBe("#ffcc00");
  expect(safeMarker("red; background:url(x)")).toBeNull();
  expect(safeMarker(null)).toBeNull();
});

it("keeps every colour as lowercase hex, the only form the v4 highlight mark takes (ED-107)", () => {
  for (const color of MARKER_PALETTE) expect(color.value).toMatch(/^#[0-9a-f]{6}$/);
  expect(hslHex(0, 0, 100)).toBe("#ffffff");
  expect(hslHex(0, 100, 50)).toBe("#ff0000");
  expect(hslHex(120, 100, 25)).toBe("#008000");
  expect(safeMarker("#FFCC00")).toBe("#ffcc00");
  expect(safeMarker("hsl(54 90% 88%)")).toBeNull();
});

it("offers Druga boja… and says the marker is the student's own (ED-107)", () => {
  const html = renderToStaticMarkup(<MarkerPalette onPick={() => {}} onRemove={() => {}} current="#123456" />);
  expect(html).toContain("Druga boja…");
  expect(html).toContain('type="color"');
  expect(html).toContain('value="#123456"');
  expect(html).toContain("Marker je Vaše označavanje. Mentor ga ne vidi i ne ide u izvoz.");
  expect(renderToStaticMarkup(<MarkerPalette onPick={() => {}} onRemove={() => {}} />)).toContain('value="#ffd966"');
});

it("renders every colour with a name and the remove action", () => {
  const html = renderToStaticMarkup(<MarkerPalette onPick={() => {}} onRemove={() => {}} current={MARKER_PALETTE[1]!.value} />);
  expect(html.match(/<button/g)).toHaveLength(52);
  expect(html).toContain("Ukloni marker");
  expect(html).toContain('aria-pressed="true"');
});

it("detects reading support from the host", () => {
  expect(speechSupport({})).toEqual({ reading: false });
  expect(speechSupport({ speechSynthesis: { speak() {}, cancel() {} }, SpeechSynthesisUtterance: class {} as never })).toEqual({ reading: true });
});

/** A browser's recogniser: `local` = has processLocally, `answer` = what available() says. */
const recogniser = (local: boolean, answer?: () => Promise<string>) => {
  const made: any[] = [];
  class Fake { lang = ""; startedLocally: unknown; start = vi.fn(() => { this.startedLocally = (this as any).processLocally; }); stop = vi.fn(); constructor() { made.push(this); } }
  if (local) Object.defineProperty(Fake.prototype, "processLocally", { value: false, writable: true });
  const available = vi.fn(answer);
  if (answer) Object.assign(Fake, { available });
  return { host: { webkitSpeechRecognition: Fake as never }, made, available };
};

it("never starts dictation unless Croatian is recognised on the device", async () => {
  const yes = async () => "available";
  for (const { host, made } of [
    recogniser(false, yes), recogniser(true), recogniser(true, async () => "downloadable"), recogniser(true, async () => "downloading"),
    recogniser(true, async () => "unavailable"), recogniser(true, async () => { throw new Error("refused"); }),
  ]) {
    expect(await dictationAvailable(host)).toBe(false);
    expect(startDictation(() => {}, () => {}, host)).toBeNull();
    expect(made).toHaveLength(0);
  }
  const unchecked = recogniser(true, yes);
  expect(startDictation(() => {}, () => {}, unchecked.host)).toBeNull();
  expect(await dictationAvailable({})).toBe(false);
});

it("forgets a confirmation once Croatian stops being available", async () => {
  let answer = "available";
  const { host } = recogniser(true, async () => answer);
  expect(await dictationAvailable(host)).toBe(true);
  answer = "unavailable";
  expect(await dictationAvailable(host)).toBe(false);
  expect(startDictation(() => {}, () => {}, host)).toBeNull();
});

it("dictation runs on the device, passes final phrases only and reports a denied microphone", async () => {
  const { host, made, available } = recogniser(true, async () => "available");
  expect(await dictationAvailable(host)).toBe(true);
  expect(available).toHaveBeenCalledWith({ langs: ["hr-HR"], processLocally: true });
  const phrases: string[] = []; const ends: string[] = [];
  const stop = startDictation((p) => phrases.push(p), (r) => ends.push(r), host);
  const instance = made[0];
  expect(instance.lang).toBe("hr-HR");
  expect(instance.startedLocally).toBe(true);
  instance.onresult({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: "pol" } }, { isFinal: true, 0: { transcript: " ogledna rečenica " } }] });
  expect(phrases).toEqual(["ogledna rečenica"]);
  instance.onerror({ error: "not-allowed" }); instance.onend();
  expect(ends).toEqual(["denied"]);
  stop!(); expect(instance.stop).toHaveBeenCalled();
});

it("offers the toolbar's Diktiraj only when recognition is on the device", async () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  for (const [answer, offered] of [["downloadable", false], ["available", true]] as const) {
    vi.stubGlobal("webkitSpeechRecognition", recogniser(true, async () => answer).host.webkitSpeechRecognition);
    const seen: (string | null)[] = [];
    const root = createRoot(document.createElement("div"));
    await act(async () => {
      root.render(<SpeechControls reading={false} editable getText={() => ""} onPhrase={() => {}}
        renderDictation={(d) => { seen.push(d?.label ?? null); return null; }} />);
    });
    expect(seen.at(-1)).toBe(offered ? "Diktiraj" : null);
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});

it("reads aloud in Croatian and refuses empty text", () => {
  const spoken: any[] = []; const cancel = vi.fn();
  class U { lang = ""; onend = null; onerror = null; constructor(public text: string) {} }
  const host = { speechSynthesis: { speak: (u: unknown) => spoken.push(u), cancel }, SpeechSynthesisUtterance: U as never };
  expect(readAloud("  ", () => {}, host)).toBe(false);
  expect(readAloud("Ogledni odlomak.", () => {}, host)).toBe(true);
  expect(spoken[0]).toMatchObject({ text: "Ogledni odlomak.", lang: "hr-HR" });
  expect(cancel).toHaveBeenCalled();
});
