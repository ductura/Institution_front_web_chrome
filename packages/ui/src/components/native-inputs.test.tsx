// @vitest-environment jsdom
// File and date/time fields in Croatian (POPR-UNOSI): label, keyboard, Croatian words, ISO value unchanged.
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DateTimeInput } from "./DateTimeInput";
import { HR_FILE_LABELS } from "./FileInput";
import { formatHrValue, parseHrValue } from "./hr-datetime";
import { TextField } from "./TextField";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("hr date and time text", () => {
  it("formats the ISO value with 24 h and no AM/PM", () => {
    expect(formatHrValue("date", "2026-11-05")).toBe("5. 11. 2026.");
    expect(formatHrValue("time", "14:30")).toBe("14:30");
    expect(formatHrValue("datetime-local", "2026-11-05T14:30")).toBe("5. 11. 2026. 14:30");
    expect(formatHrValue("datetime-local", "")).toBe("");
  });
  it("parses typed text to the ISO value, empty to empty, nonsense to null", () => {
    expect(parseHrValue("date", "05.11.2026.")).toBe("2026-11-05");
    expect(parseHrValue("date", "31. 2. 2026.")).toBeNull();
    expect(parseHrValue("time", "9:05")).toBe("09:05");
    expect(parseHrValue("time", "24:00")).toBeNull();
    expect(parseHrValue("time", "10:00 AM")).toBeNull();
    expect(parseHrValue("datetime-local", "5. 11. 2026. 14:30")).toBe("2026-11-05T14:30");
    expect(parseHrValue("datetime-local", "5. 11. 2026., 14.30")).toBe("2026-11-05T14:30");
    expect(parseHrValue("datetime-local", "5. 11. 2026.")).toBeNull();
    expect(parseHrValue("date", "  ")).toBe("");
  });
});

describe("TextField type=file", () => {
  it("keeps a labelled native file input and shows the Croatian button and status", () => {
    const m = renderToStaticMarkup(<TextField label="Datoteka izvoza" type="file" accept=".csv" hint="Do 2 MB." />);
    const id = /<input[^>]*type="file"[^>]*\sid="([^"]+)"|<input[^>]*\sid="([^"]+)"[^>]*type="file"/.exec(m);
    const fieldId = id?.[1] ?? id?.[2];
    expect(fieldId).toBeTruthy();
    expect(m).toContain(`for="${fieldId}"`);
    expect(m).toContain("Odaberite datoteku");
    expect(m).toContain("Datoteka nije odabrana");
    expect(m).toMatch(/aria-live="polite"/);
    expect(m).toMatch(new RegExp(`aria-describedby="[^"]*${fieldId}-status`));
    expect(m).not.toMatch(/Choose File|No file chosen/);
  });
  it("counts files with the right Croatian form", () => {
    expect(HR_FILE_LABELS.many(2)).toBe("Odabrano: 2 datoteke");
    expect(HR_FILE_LABELS.many(5)).toBe("Odabrano: 5 datoteka");
    expect(HR_FILE_LABELS.many(21)).toBe("Odabrano: 21 datoteka");
    expect(HR_FILE_LABELS.many(12)).toBe("Odabrano: 12 datoteka");
  });
});

describe("in a browser DOM", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const mount = async (node: React.ReactNode) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(node); });
    return host;
  };
  const type = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("file: the chosen name replaces the empty text, the caller's handler still gets the files", async () => {
    const seen = vi.fn();
    const host = await mount(<TextField label="Dokument" type="file" onChange={(e) => seen(e.target.files?.[0]?.name)} />);
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(host.querySelector("label")!.getAttribute("for")).toBe(input.id);
    const file = new File(["x"], "izmisljeni-rad.docx");
    await act(async () => {
      Object.defineProperty(input, "files", { value: [file], configurable: true });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(seen).toHaveBeenCalledWith("izmisljeni-rad.docx");
    expect(host.textContent).toContain("izmisljeni-rad.docx");
    expect(host.textContent).not.toContain("Datoteka nije odabrana");
  });

  it("file: the button opens the picker and the input is the only tab stop", async () => {
    const host = await mount(<TextField label="Dokument" type="file" />);
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    const click = vi.spyOn(input, "click");
    await act(async () => { host.querySelector<HTMLElement>('[aria-hidden="true"]')!.click(); });
    expect(click).toHaveBeenCalled();
    expect(input.tabIndex).toBe(0);
    expect(input.disabled).toBe(false);
  });

  it("datetime: shows Croatian text with 24 h, keeps the ISO value in the native twin and reports it to onChange", async () => {
    const seen: string[] = [];
    function Probe() {
      const [v, setV] = useState("2026-12-15T09:05");
      return <TextField label="Rok" type="datetime-local" name="rok" value={v} onChange={(e) => { seen.push(e.target.value); setV(e.target.value); }} />;
    }
    const host = await mount(<Probe />);
    const visible = host.querySelector<HTMLInputElement>('input[type="text"]')!;
    const twin = host.querySelector<HTMLInputElement>('input[type="datetime-local"]')!;
    expect(host.querySelector("label")!.getAttribute("for")).toBe(visible.id);
    expect(visible.value).toBe("15. 12. 2026. 09:05");
    expect(visible.placeholder).toBe("dd. mm. gggg. hh:mm");
    expect(twin.name).toBe("rok");
    expect(twin.getAttribute("aria-hidden")).toBe("true");
    expect(twin.tabIndex).toBe(-1);
    await type(visible, "20. 1. 2027. 16:45");
    expect(seen).toEqual(["2027-01-20T16:45"]);
    expect(twin.value).toBe("2027-01-20T16:45");
    // an outside change (a twin edited by a test or a reset) reaches the visible text
    await type(twin, "2027-02-01T08:00");
    expect(visible.value).toBe("1. 2. 2027. 08:00");
  });

  it("date: wrong text is reported on leaving the field, announced, and sends no value", async () => {
    const seen: string[] = [];
    const host = await mount(<TextField label="Datum" type="date" defaultValue="2026-11-05" name="datum" onChange={(e) => seen.push(e.target.value)} />);
    const visible = host.querySelector<HTMLInputElement>('input[type="text"]')!;
    const twin = host.querySelector<HTMLInputElement>('input[type="date"]')!;
    expect(visible.value).toBe("5. 11. 2026.");
    expect(twin.value).toBe("2026-11-05");
    await type(visible, "31. 2. 2026.");
    await act(async () => { visible.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    expect(visible.getAttribute("aria-invalid")).toBe("true");
    expect(host.querySelector('[role="alert"]')!.textContent).toBe("Upišite datum u obliku 5. 11. 2026.");
    expect(visible.getAttribute("aria-describedby")).toContain(host.querySelector('[role="alert"]')!.id);
    expect(twin.value).toBe("");
    expect(seen).toEqual([""]);
  });

  it("time: 24 h text, no AM/PM anywhere", async () => {
    const host = await mount(<DateTimeInput type="time" value="14:30" aria-label="Vrijeme" onChange={() => undefined} />);
    expect(host.querySelector<HTMLInputElement>('input[type="text"]')!.value).toBe("14:30");
    expect(host.textContent).not.toMatch(/AM|PM/);
  });

  const frame = async () => { await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(null))); }); };
  const press = async (el: Element, key: string) => { await act(async () => { el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); }); await frame(); };
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  const opener = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('button[aria-label="Odaberite datum"]')!;
  const day = (host: HTMLElement, iso: string) => host.querySelector<HTMLButtonElement>(`[data-day="${iso}"]`)!;

  it("calendar: the button opens a Croatian month grid, choosing a day fills the text and the ISO twin", async () => {
    const seen: string[] = [];
    const host = await mount(<TextField label="Rok" type="date" name="rok" defaultValue="2026-11-05" onChange={(e) => seen.push(e.target.value)} />);
    const button = opener(host);
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    await click(button);
    await frame();
    const dialog = host.querySelector('[role="dialog"]')!;
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-controls")).toBe(dialog.id);
    expect(dialog.textContent).toContain("studeni 2026.");
    expect(dialog.querySelector('[aria-label="Prethodni mjesec"]')).not.toBeNull();
    expect(dialog.querySelector('[aria-label="Sljedeći mjesec"]')).not.toBeNull();
    expect(dialog.querySelector("th")!.textContent).toBe("pon");
    expect(day(host, "2026-11-20").getAttribute("aria-label")).toBe("20. studenoga 2026.");
    expect(day(host, "2026-11-05").getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(day(host, "2026-11-05"));
    await click(day(host, "2026-11-20"));
    const visible = host.querySelector<HTMLInputElement>('input[type="text"]')!;
    expect(visible.value).toBe("20. 11. 2026.");
    expect(host.querySelector<HTMLInputElement>('input[type="date"]')!.value).toBe("2026-11-20");
    expect(seen).toEqual(["2026-11-20"]);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("calendar: keyboard moves, PageDown changes month, Enter chooses, Escape closes and returns focus", async () => {
    const host = await mount(<TextField label="Rok" type="date" defaultValue="2026-11-05" />);
    const button = opener(host);
    await click(button);
    await frame();
    await press(day(host, "2026-11-05"), "ArrowRight");
    expect(document.activeElement).toBe(day(host, "2026-11-06"));
    await press(day(host, "2026-11-06"), "ArrowDown");
    expect(document.activeElement).toBe(day(host, "2026-11-13"));
    await press(day(host, "2026-11-13"), "PageDown");
    expect(document.activeElement).toBe(day(host, "2026-12-13"));
    expect(host.querySelector('[role="dialog"]')!.textContent).toContain("prosinac 2026.");
    await press(day(host, "2026-12-13"), "Home");
    expect(document.activeElement).toBe(day(host, "2026-12-07"));
    await click(document.activeElement!);
    expect(host.querySelector<HTMLInputElement>('input[type="date"]')!.value).toBe("2026-12-07");
    await click(button);
    await frame();
    await press(document.activeElement!, "Escape");
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(host.querySelector<HTMLInputElement>('input[type="date"]')!.value).toBe("2026-12-07");
  });

  it("calendar: min and max disable the days outside the range", async () => {
    const host = await mount(<TextField label="Rok" type="date" defaultValue="2026-11-10" min="2026-11-08" max="2026-11-20" />);
    await click(opener(host));
    await frame();
    expect(day(host, "2026-11-07").disabled).toBe(true);
    expect(day(host, "2026-11-08").disabled).toBe(false);
    expect(day(host, "2026-11-20").disabled).toBe(false);
    expect(day(host, "2026-11-21").disabled).toBe(true);
    await click(day(host, "2026-11-21"));
    expect(host.querySelector<HTMLInputElement>('input[type="date"]')!.value).toBe("2026-11-10");
  });

  it("calendar of datetime-local: the chosen day keeps the typed time; min and max use their date part", async () => {
    const host = await mount(<TextField label="Rok" type="datetime-local" defaultValue="2026-12-15T09:05" min="2026-12-01T08:00" max="2026-12-31T20:00" />);
    await click(opener(host));
    await frame();
    expect(day(host, "2026-11-30")).toBeNull();
    expect(day(host, "2026-12-01").disabled).toBe(false);
    await click(day(host, "2026-12-24"));
    expect(host.querySelector<HTMLInputElement>('input[type="text"]')!.value).toBe("24. 12. 2026. 09:05");
    expect(host.querySelector<HTMLInputElement>('input[type="datetime-local"]')!.value).toBe("2026-12-24T09:05");
  });

  it("calendar of datetime-local: without a time only the date is filled in, no 00:00 is invented, and the cursor goes to the field", async () => {
    const host = await mount(<TextField label="Rok" type="datetime-local" name="rok" />);
    await click(opener(host));
    await frame();
    await click(host.querySelector<HTMLElement>('[role="dialog"] button[data-day]:not([disabled])')!);
    const visible = host.querySelector<HTMLInputElement>('input[type="text"]')!;
    expect(visible.value).toMatch(/^\d{1,2}\. \d{1,2}\. \d{4}\. $/);
    expect(host.querySelector<HTMLInputElement>('input[type="datetime-local"]')!.value).toBe("");
    expect(document.activeElement).toBe(visible);
    await type(visible, `${visible.value}18:15`);
    expect(host.querySelector<HTMLInputElement>('input[type="datetime-local"]')!.value).toMatch(/T18:15$/);
  });

  it.each(["America/New_York", "Europe/London", "Pacific/Auckland"])("an empty field opens on today in Zagreb on a device in %s", async (zone) => {
    const before = process.env.TZ;
    process.env.TZ = zone;
    const instant = zone === "Pacific/Auckland" ? "2027-07-01T13:00:00Z" : "2027-07-01T22:30:00Z"; // 1 July 15:00, 2 July 00:30 in Zagreb
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(instant) });
    try {
      const host = await mount(<TextField label="Rok" type="date" />);
      await click(opener(host));
      await frame();
      expect((document.activeElement as HTMLElement).dataset.day).toBe(zone === "Pacific/Auckland" ? "2027-07-01" : "2027-07-02");
    } finally {
      vi.useRealTimers();
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });

  it("time has no calendar button", async () => {
    const host = await mount(<TextField label="Sat" type="time" defaultValue="14:30" />);
    expect(opener(host)).toBeNull();
  });

  it("calendar: no axe violation, closed and open", async () => {
    const host = await mount(<TextField label="Rok" type="datetime-local" defaultValue="2026-12-15T09:05" hint="Do kraja mjeseca." />);
    const rules = { "color-contrast": { enabled: false }, region: { enabled: false } };
    expect((await axe.run(host, { rules })).violations).toEqual([]);
    await click(opener(host));
    await frame();
    expect((await axe.run(host, { rules })).violations).toEqual([]);
  });
});


it("keeps a date field explicitly valid while describing its format", () => {
  const html = renderToStaticMarkup(<TextField type="date" label="Rok" aria-invalid="false" aria-describedby="pravila" />);
  expect(html).toContain('aria-invalid="false"');
  expect(html).toContain('aria-describedby="pravila ');
});
