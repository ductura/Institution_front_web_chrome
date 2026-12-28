import { describe, expect, it } from "vitest";
import { markedParts } from "./marked";

const shown = (name: string, query: string) => markedParts(name, query).map(({ text, hit }) => (hit ? `[${text}]` : text)).join("");

describe("markedParts", () => {
  it.each([
    ["Fusnota", "fus", "[Fus]nota"], ["Čuvari šuma", "cuv", "[Čuv]ari šuma"], ["Uvoz izvora", "izv", "Uvoz [izv]ora"],
    ["Đački popis", "djacki", "Đački popis"], ["Popis", "zzz", "Popis"], ["Popis", "", "Popis"], ["Velika i mala slova", "mala vel", "[Vel]ika i [mala] slova"],
    // The start of a word goes before letters in the middle of another.
    ["Tablica i list", "li", "Tablica i [li]st"],
  ])("%s for %s", (name, query, expected) => { expect(shown(name, query)).toBe(expected); });
});
