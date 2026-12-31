import { expect, it } from "vitest";

import { captionAndSource } from "./caption-source";

it.each([
  ["Ogledni vrt. Izvor: izrada autora", "Ogledni vrt", "izrada autora"],
  ["Ogledni vrt (izvor: izrada autora)", "Ogledni vrt", "izrada autora"],
  ["Izvor: DZS (2025)", "", "DZS (2025)"],
  ["Ogledni vrt - Izvor : ogledni arhiv.", "Ogledni vrt", "ogledni arhiv."],
])("splits %s", (text, title, source) => {
  expect(captionAndSource(text)).toEqual({ title, source });
});

it.each(["Ogledni vrt", "Praizvor: vrelo rijeke", "Vrt, izvor:"])("leaves %s whole", (text) => {
  expect(captionAndSource(text)).toEqual({ title: text, source: "" });
});
