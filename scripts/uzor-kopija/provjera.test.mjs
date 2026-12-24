// Svaki zaslon upisan u repo mora biti kako piše u njegovu opisu.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { nadjiZaslone, provjeri } from "./kopija.mjs";

const ovdje = dirname(fileURLToPath(import.meta.url)), korijen = join(ovdje, "..", "..");

test("upisani zasloni prolaze --provjeri", (t) => {
  const zasloni = nadjiZaslone(korijen);
  t.diagnostic(`upisanih zaslona: ${zasloni.length}`);
  for (const zaslon of zasloni) assert.deepEqual(provjeri(korijen, zaslon).greske, [], zaslon);
});

test("--provjeri bez ijednog zaslona ne prolazi, a neispravan zaslon se nađe", () => {
  const k = mkdtempSync(join(tmpdir(), "uzor-provjera-"));
  const pokreni = () => spawnSync(process.execPath, [join(ovdje, "cli.mjs"), "--provjeri", "--korijen", k], { encoding: "utf8" });
  try {
    const prazno = pokreni();
    assert.equal(prazno.status, 1);
    assert.match(prazno.stderr, /ništa nije provjereno/);
    mkdirSync(join(k, "docs/uzori/z"), { recursive: true });
    writeFileSync(join(k, "docs/uzori/z/uzor.json"), "{}");
    assert.deepEqual(nadjiZaslone(k), ["z"]);
    assert.equal(pokreni().status, 1);
  } finally { rmSync(k, { recursive: true, force: true }); }
});
