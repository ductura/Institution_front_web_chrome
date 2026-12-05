import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPoller, REFRESH_MS } from "./poller";

/** A tab whose visibility the test sets. */
function tab() {
  const target = new EventTarget();
  const state = { hidden: false };
  return {
    get hidden() { return state.hidden; },
    addEventListener: vi.fn((type: string, listener: EventListener) => target.addEventListener(type, listener)),
    removeEventListener: vi.fn((type: string, listener: EventListener) => target.removeEventListener(type, listener)),
    set(hidden: boolean) { state.hidden = hidden; target.dispatchEvent(new Event("visibilitychange")); },
  };
}

/** A read the test resolves by hand, to keep one under way. */
function pending() {
  const resolvers: ((value: string) => void)[] = [];
  const read = vi.fn(() => new Promise<string>((resolve) => { resolvers.push(resolve); }));
  return { read, finish: async (value = "ok") => { resolvers.shift()?.(value); await vi.advanceTimersByTimeAsync(0); } };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("osvježavanje svakih 15 s", () => {
  it("čita odmah, pa svakih 15 s nakon završenog čitanja", async () => {
    const visibility = tab();
    const read = vi.fn(async () => "ok");
    const onResult = vi.fn();
    const poller = createPoller({ read, onResult, visibility });
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(REFRESH_MS - 1);
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(read).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
    expect(read).toHaveBeenCalledTimes(5);
    expect(onResult).toHaveBeenCalledTimes(5);
    poller.stop();
  });

  it("nikad ne preklapa čitanja: spori odgovor odgađa idući, a gumb se pridružuje čitanju u tijeku", async () => {
    const visibility = tab();
    const { read, finish } = pending();
    const poller = createPoller({ read, onResult: vi.fn(), visibility });
    poller.start();
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 4);
    expect(read).toHaveBeenCalledTimes(1);
    const first = poller.refresh();
    const second = poller.refresh();
    expect(first).toBe(second);
    expect(read).toHaveBeenCalledTimes(1);
    await finish();
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(read).toHaveBeenCalledTimes(2);
    await finish();
    poller.stop();
  });

  it("gumb Osvježi čita odmah i ponovno broji 15 s od svog čitanja", async () => {
    const visibility = tab();
    const read = vi.fn(async () => "ok");
    const poller = createPoller({ read, onResult: vi.fn(), visibility });
    poller.start();
    await vi.advanceTimersByTimeAsync(10_000);
    await poller.refresh();
    expect(read).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(REFRESH_MS - 1);
    expect(read).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(read).toHaveBeenCalledTimes(3);
    poller.stop();
  });

  it("skrivena kartica gasi interval; vidljiva čita odmah i nastavlja", async () => {
    const visibility = tab();
    const read = vi.fn(async () => "ok");
    const poller = createPoller({ read, onResult: vi.fn(), visibility });
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    visibility.set(true);
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 10);
    expect(read).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    visibility.set(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(read).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(read).toHaveBeenCalledTimes(3);
    poller.stop();
  });

  it("ne čita dok je kartica skrivena pri pokretanju", async () => {
    const visibility = tab();
    visibility.set(true);
    const read = vi.fn(async () => "ok");
    createPoller({ read, onResult: vi.fn(), visibility }).start();
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 2);
    expect(read).not.toHaveBeenCalled();
  });

  it("zaustavljanje čisti tajmer i slušatelja, a zakašnjeli odgovor se ne prikazuje", async () => {
    const visibility = tab();
    const { read, finish } = pending();
    const onResult = vi.fn();
    const poller = createPoller({ read, onResult, visibility });
    poller.start();
    poller.stop();
    expect(visibility.removeEventListener).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    await finish();
    expect(onResult).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    visibility.set(false);
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("odbijanje zaustavlja interval do ručnog osvježavanja", async () => {
    const visibility = tab();
    let answer = "denied";
    const read = vi.fn(async () => answer);
    const poller = createPoller({ read, onResult: vi.fn(), keepGoing: (r) => r !== "denied", visibility });
    poller.start();
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
    expect(read).toHaveBeenCalledTimes(1);
    answer = "ok";
    await poller.refresh();
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(read).toHaveBeenCalledTimes(3);
    poller.stop();
  });
});
