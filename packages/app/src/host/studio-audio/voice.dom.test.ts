// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AudioItem, ExchangeCommand } from "@/client/studio-exchange";
import { isClip } from "@/client/audio-check";
import { StudioRecorder } from "../teacher/n06/StudioRecorder";
import { TeacherAudio } from "./TeacherAudio";
import { StudentAudio } from "./StudentAudio";

const read = vi.hoisted(() => vi.fn());
const write = vi.hoisted(() => vi.fn());
vi.mock("@/client/studio-exchange", () => ({ readExchange: read, writeExchange: write }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
HTMLDialogElement.prototype.close ??= function () { this.open = false; };

const clip = { nodeId: "p1", quote: "Primjer", note: "Privatna napomena", audio: "data:audio/wav;base64,UklGRjAwMDBXQVZF" };
const saved: AudioItem = { ...clip, id: "sample", revision: 1, lane: "audio", own: true };
const props = { documentId: "doc1", current: () => true };
let host: HTMLDivElement;
let root: Root;

function feed(...items: AudioItem[]) {
  read.mockResolvedValue({ kind: "ok", data: { items, candidates: [] } });
}
beforeEach(() => {
  read.mockReset();
  write.mockReset();
  feed();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function button(label: string) {
  return [...host.querySelectorAll("button")].find(b => b.textContent === label);
}
async function press(label: string) {
  const b = button(label);
  if (!b) throw new Error("Missing button " + label);
  await act(async () => b.click());
}

it("checks canonical bytes, their signature and length before sharing", () => {
  expect(isClip(clip.audio)).toBe(true);
  expect(isClip(clip.audio.replace("wav", "mp4"))).toBe(false);
  expect(isClip(clip.audio + "=")).toBe(false);
  expect(isClip(clip.audio + "A".repeat(413336))).toBe(false);
});

it.each([false, true])("confirms audio and separately opts in to a transcript (%s)", async include => {
  const verify = vi.fn(() => true);
  write.mockImplementation(async (_id: string, command: ExchangeCommand) => {
    if (command.lane === "audio" && command.op === "create") feed({ ...saved, note: command.note });
    else feed();
    return "ok";
  });
  await act(async () => root.render(h(TeacherAudio, { ...props, initial: clip, onClose: vi.fn(), verify })));
  const text = host.querySelector<HTMLInputElement>("input")!;
  expect(text.checked).toBe(false);
  if (include) act(() => text.click());
  expect(write).not.toHaveBeenCalled();
  await press("Podijeli sa studentom");
  expect(verify).toHaveBeenLastCalledWith(clip.nodeId, clip.quote);
  expect(write.mock.calls[0]?.[1]).toEqual({ lane: "audio", op: "create", ...clip, note: include ? clip.note : "" });
  expect(button("Podijeli sa studentom")).toBeUndefined();
  await press("Opozovi pristup");
  await press("Odustani");
  expect(write).toHaveBeenCalledTimes(1);
  await press("Opozovi pristup");
  await press("Potvrdi opoziv");
  expect(write.mock.calls[1]?.[1]).toEqual({ lane: "audio", op: "revoke", id: saved.id, revision: 1 });
  expect(host.textContent).not.toContain(clip.note);
});

it("rechecks the original passage at publication and keeps the recording private when it changes", async () => {
  await act(async () => root.render(h(TeacherAudio, { ...props, initial: clip, onClose: vi.fn(), verify: () => false })));
  await press("Podijeli sa studentom");
  expect(host.textContent).toContain("Odlomak se promijenio.");
  expect(write).not.toHaveBeenCalled();
});

it("requests student audio only on demand and verifies access again before playing", async () => {
  feed({ ...saved, own: false });
  const decode = vi.fn();
  const close = vi.fn();
  vi.stubGlobal("AudioContext", class { resume = vi.fn(); decodeAudioData = decode; close = close; });
  await act(async () => root.render(h(StudentAudio, { ...props, onSessionEnd: vi.fn() })));
  expect(read).not.toHaveBeenCalled();
  await press("Glasovne bilješke");
  expect(host.textContent).toContain(clip.note);
  expect(button("Opozovi pristup")).toBeUndefined();
  feed();
  await press("Preslušaj");
  expect(decode).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
  expect(host.textContent).not.toContain(clip.note);
  expect(write).not.toHaveBeenCalled();
});

it("does not start capture on mount and ignores late permission after cancelling", async () => {
  const done = vi.fn(), stop = vi.fn();
  let resolve!: (stream: unknown) => void;
  const getUserMedia = vi.fn(() => new Promise(r => { resolve = r; }));
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("MediaRecorder", class {});
  await act(async () => root.render(h(StudioRecorder, { close: done })));
  expect(getUserMedia).not.toHaveBeenCalled();
  await press("Pokreni snimanje");
  await press("Odustani");
  await act(async () => resolve({ getTracks: () => [{ stop }] }));
  expect(stop).toHaveBeenCalledOnce();
  expect(done).toHaveBeenCalledExactlyOnceWith(null);
});

it.each(["revoked", "denied", "offline"])("polling drops the entire student card and stops playback when %s", async outcome => {
  vi.useFakeTimers();
  const close = vi.fn(), start = vi.fn();
  vi.stubGlobal("AudioContext", class {
    resume = vi.fn();
    decodeAudioData = vi.fn(async () => ({}));
    createBufferSource = () => ({ connect: vi.fn(), start });
    close = close;
  });
  feed({ ...saved, own: false });
  await act(async () => root.render(h(StudentAudio, { ...props, onSessionEnd: vi.fn() })));
  await press("Glasovne bilješke");
  await press("Preslušaj");
  expect(start).toHaveBeenCalledOnce();
  expect(host.textContent).toContain(clip.note);
  expect(host.textContent).toContain(clip.quote);
  await act(async () => vi.advanceTimersByTimeAsync(5000).then(() => undefined));
  expect(close).not.toHaveBeenCalled();
  if (outcome === "revoked") feed();
  if (outcome === "denied") read.mockResolvedValue({ kind: "denied" });
  if (outcome === "offline") read.mockRejectedValue(new Error("offline"));
  await act(async () => vi.advanceTimersByTimeAsync(5000).then(() => undefined));
  expect(close).toHaveBeenCalledOnce();
  expect(host.textContent).not.toContain(clip.note);
  expect(host.textContent).not.toContain(clip.quote);
  expect(button("Preslušaj")).toBeUndefined();
  if (outcome !== "revoked") expect(host.querySelector('[role="alert"]')).not.toBeNull();
  await press("Zatvori");
  read.mockClear();
  await act(async () => vi.advanceTimersByTimeAsync(10000).then(() => undefined));
  expect(read).not.toHaveBeenCalled();
});

it("hides immediately, discards late results, pauses polling, and rechecks on visibility", async () => {
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  try {
    feed({ ...saved, own: false });
    await act(async () => root.render(h(StudentAudio, { ...props, onSessionEnd: vi.fn() })));
    await press("Glasovne bilješke");
    let late!: (data: unknown) => void;
    read.mockImplementationOnce(() => new Promise(resolve => { late = resolve; }));
    await act(async () => vi.advanceTimersByTimeAsync(5000).then(() => undefined));
    hidden.mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(host.textContent).not.toContain(clip.note);
    expect(host.textContent).not.toContain(clip.quote);
    await act(async () => vi.advanceTimersByTimeAsync(15000).then(() => undefined));
    expect(read).toHaveBeenCalledTimes(2);
    feed();
    hidden.mockReturnValue(false);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(read).toHaveBeenCalledTimes(3);
    await act(async () => late({ kind: "ok", data: { items: [saved], candidates: [] } }));
    expect(host.textContent).toContain("Nema podijeljenih snimki.");
    expect(host.textContent).not.toContain(clip.note);
    expect(host.textContent).not.toContain(clip.quote);
  } finally { hidden.mockRestore(); }
});

it("explains the shared work limit after a create conflict even with no visible recordings", async () => {
  write.mockResolvedValue("conflict");
  await act(async () => root.render(h(TeacherAudio, { ...props, initial: clip, onClose: vi.fn(), verify: () => true })));
  await press("Podijeli sa studentom");
  expect(host.textContent).toContain("svi nastavnici zajedno");
  expect(host.textContent).toContain("najviše pet snimki");
  expect(button("Podijeli sa studentom")?.disabled).toBe(true);
});
