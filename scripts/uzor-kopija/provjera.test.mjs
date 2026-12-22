// Svaki zaslon upisan u repo mora biti kako piše u njegovu opisu.
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { nadjiZaslone, provjeri } from "./kopija.mjs";

const korijen = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("upisani zasloni prolaze --provjeri", () => {
  for (const zaslon of nadjiZaslone(korijen)) assert.deepEqual(provjeri(korijen, zaslon).greske, [], zaslon);
});
