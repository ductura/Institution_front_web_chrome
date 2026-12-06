// ED-44 (P2-16): Prikaz gets the prototype's "Ljuska" and lists its "Prikaz" group, disabled until the host has it.
import { describe, expect, it } from "vitest";

import { currentShell, setShell, shellItems } from "./view-menu";

const rootWith = (theme: string | null) => {
  const attrs = new Map<string, string>(theme === null ? [] : [["data-theme", theme]]);
  return {
    getAttribute: (name: string) => attrs.get(name) ?? null,
    setAttribute: (name: string, value: string) => void attrs.set(name, value),
  };
};

const memory = () => {
  const kept = new Map<string, string>();
  return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};

describe("Prikaz: Ljuska", () => {
  it("ticks the shell's theme the page carries", () => {
    expect(shellItems("dark").map((i) => i.label)).toEqual(["✓ Tamna", "Svijetla"]);
    expect(shellItems("light").map((i) => i.label)).toEqual(["Tamna", "✓ Svijetla"]);
  });

  it("reads the theme from <html>, else from the browser, else dark", () => {
    const store = memory();
    store.setItem("ductura.theme", "light");
    expect(currentShell(rootWith("light"), () => undefined)).toBe("light");
    expect(currentShell(rootWith(null), () => store)).toBe("light");
    expect(currentShell(rootWith(null), () => { throw new Error("blocked"); })).toBe("dark");
    expect(currentShell(null, () => undefined)).toBe("dark");
  });

  it("puts the choice on <html> and keeps it in the browser", () => {
    const root = rootWith("dark");
    const store = memory();
    expect(setShell(root, () => store, "light")).toBe("light");
    expect(root.getAttribute("data-theme")).toBe("light");
    expect(store.kept.get("ductura.theme")).toBe("light");
  });

  it("still changes the page when the browser keeps nothing", () => {
    const root = rootWith("dark");
    expect(setShell(root, () => { throw new Error("blocked"); }, "light")).toBe("light");
    expect(root.getAttribute("data-theme")).toBe("light");
  });
});

describe("Prikaz: Struktura rada i Čisti tekst (EDI-R17)", () => {
  it("lists them in the prototype's order: Sadržaj na listu, Struktura rada, Način fokusa, Čisti tekst", async () => {
    const { viewItems } = await import("./view-menu");
    expect(viewItems(false).map((i) => [i.id, i.label, i.disabled])).toEqual([
      ["viewToc", "Sadržaj na listu", undefined], ["structure", "Struktura rada", undefined],
      ["viewFocus", "Način fokusa", undefined], ["cleanText", "Čisti tekst", undefined],
    ]);
    // The label flips with the state, as the prototype's t2Clean does; no tick.
    expect(viewItems(true)[3]?.label).toBe("Prikaži savjete");
  });

  it("names the keys of Struktura rada and Čisti tekst beside them, as the prototype's Prikaz does (ED-CIJELI)", async () => {
    const { viewItems } = await import("./view-menu");
    const hints = Object.fromEntries(viewItems(false).map((i) => [i.id, i.hint]));
    expect(hints.structure).toBe("Ctrl+\\");
    expect(hints.cleanText).toBe("Ctrl+Alt+H");
    expect(hints.viewFocus).toBe("Ctrl+.");
  });

  it("offers the sheet as Bijeli and Tamni, the kept one ticked", async () => {
    const { sheetItems } = await import("./view-menu");
    expect(sheetItems("light").map((i) => [i.id, i.label])).toEqual([["light", "✓ Bijeli"], ["dark", "Tamni"]]);
    expect(sheetItems("dark").map((i) => i.label)).toEqual(["Bijeli", "✓ Tamni"]);
  });

  it("ticks Sadržaj na listu only while the box is on the sheet (ED-71)", async () => {
    const { viewItems } = await import("./view-menu");
    expect(viewItems(false, true)[0]?.label).toBe("✓ Sadržaj na listu");
    expect(viewItems(false, false)[0]?.label).toBe("Sadržaj na listu");
  });

  it("ticks Tipografija dok tipkam while it is on (ED-99)", async () => {
    const { typoItem } = await import("./view-menu");
    expect(typoItem(true)).toEqual({ id: "viewTypo", label: "✓ Tipografija dok tipkam" });
    expect(typoItem(false)).toEqual({ id: "viewTypo", label: "Tipografija dok tipkam" });
  });

  it("keeps Čisti tekst on <html> and in the browser; blocked storage still changes the page", async () => {
    const { readClean, setClean, CLEAN_KEY } = await import("./view-menu");
    const root = rootWith(null);
    const store = memory();
    expect(readClean(root, () => store)).toBe(false);
    expect(setClean(root, () => store, true)).toBe(true);
    expect(root.getAttribute("data-clean-text")).toBe("on");
    expect(store.kept.get(CLEAN_KEY)).toBe("on");
    expect(readClean(rootWith(null), () => store)).toBe(true);
    const blocked = () => { throw new Error("blocked"); };
    setClean(root, blocked, false);
    expect(root.getAttribute("data-clean-text")).toBe("off");
    expect(readClean(rootWith(null), blocked)).toBe(false);
  });
});
