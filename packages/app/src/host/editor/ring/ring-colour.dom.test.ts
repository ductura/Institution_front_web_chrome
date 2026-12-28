// @vitest-environment jsdom
import { expect, it } from "vitest";
import { loadPrefs, resetPrefs, sanitizePrefs, savePrefs, setLook } from "../toolbar/toolbar-prefs";
import { applyRingColour, ringColour, RING_COLOURS } from "./ring-colour";

it("keeps old toolbar settings, rejects unknown colours and resets a saved choice to black", () => {
  const old = { look: "icons", off: ["bold"], order: ["italic"] };
  expect(sanitizePrefs(old)).toEqual(old);
  expect(sanitizePrefs({ ...old, ringColour: "url(x)" })).toEqual(old);
  let value = "";
  const storage = { getItem: () => value, setItem: (_key: string, raw: string) => { value = raw; } };
  savePrefs(setLook({ ...sanitizePrefs(old), ringColour: "pine" }, "words"), storage);
  expect(loadPrefs(storage)).toEqual({ ...old, look: "words", ringColour: "pine" });
  savePrefs(resetPrefs(), storage);
  expect(ringColour(loadPrefs(storage).ringColour).id).toBe("black");
});

it("colours the portal and sheet together and restores page styles on unmount", () => {
  const root = document.createElement("div");
  root.style.setProperty("--kd", "navy");
  const restore = applyRingColour(root, "blue");
  expect(root.style.getPropertyValue("--k1")).toBe(ringColour("blue").part);
  expect(root.style.getPropertyValue("--kd")).toBe(ringColour("blue").dot);
  expect(root.style.getPropertyValue("--ring-shade")).toBe(ringColour("blue").dot);
  expect(root.style.getPropertyValue("--ring-shade-dark")).toBe(ringColour("blue").darkShade);
  restore!();
  applyRingColour(root, "black");
  expect(root.style.getPropertyValue("--kd")).toBe("navy");
  expect(root.style.getPropertyValue("--k1")).toBe("");
  expect(root.style.getPropertyValue("--ring-shade")).toBe("");
  expect(root.style.getPropertyValue("--ring-shade-dark")).toBe("");
});

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const luminance = (channels: number[]) => channels.reduce((sum, channel, index) => {
  const c = channel / 255;
  return sum + [0.2126, 0.7152, 0.0722][index]! * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
}, 0);
const ratio = (a: number[], b: number[]) => {
  const x = luminance(a) + 0.05, y = luminance(b) + 0.05;
  return Math.max(x / y, y / x);
};

it("keeps all 15 choices legible on both light and dark sheets", () => {
  expect(new Set(RING_COLOURS.map(c => c.id)).size).toBe(15);
  // ToolRing.module.css uses a fixed paper under the dot and fixed text, checked and hover colours.
  expect(ratio(rgb("#141413"), rgb("#f6f4ee"))).toBeGreaterThanOrEqual(4.5);
  for (const { id, part, dot, darkShade } of RING_COLOURS) {
    for (const ink of ["#f6f4ee", "#e6c488"]) expect(ratio(rgb(part), rgb(ink)), id).toBeGreaterThanOrEqual(4.5);
    expect(ratio(rgb(dot), rgb("#fffefa")), id).toBeGreaterThanOrEqual(3);
    const tint = rgb(id === "black" ? "#8f7a4c" : dot);
    // Paper and ink from work-experience.css, independently of the surrounding app theme.
    const lightShade = rgb("#fdfcf8").map((channel, i) => channel * 0.78 + tint[i]! * 0.22);
    expect(ratio(lightShade, rgb("#282824")), id).toBeGreaterThanOrEqual(4.5);
    expect(ratio(rgb(darkShade), rgb("#222323")), id).toBeGreaterThanOrEqual(3);
    expect(ratio(rgb(darkShade), rgb("#f3efe6")), id).toBeGreaterThanOrEqual(4.5);
  }
});
