import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { izGradnje } from "./gradnja.mjs";

const izvor = (d) => ({ popis: async (m) => Object.keys(d).filter((p) => p === m || p.startsWith(`${m}/`)), citaj: async (p) => Buffer.from(d[p]) });
const C = "0".repeat(40), D = "1".repeat(40);
const gradi = (skripta, dodatno = {}) => izGradnje({ skripta: "p/g.cjs", ulazi: ["p"], ...dodatno }, { repo: "a/b", commit: C }, (repo, commit) => (commit === C ? izvor({ "p/g.cjs": skripta, "p/ulaz.txt": "u" }) : izvor({ "w/x.txt": "web" })));

test("skripta prototipa slaže izlaz iz oba izvora, a okolina je prazna", async () => {
  process.env.UZOR_PROBA_TAJNA = "x";
  try {
    const g = await gradi("const fs=require('fs'),p=require('path');fs.mkdirSync(p.join(__dirname,'dist'));fs.writeFileSync(p.join(__dirname,'dist/i.txt'),fs.readFileSync(p.join(__dirname,'ulaz.txt'),'utf8')+fs.readFileSync(p.join(process.argv[2],'w/x.txt'),'utf8')+String(process.env.UZOR_PROBA_TAJNA));", { argumenti: ["{web}"], drugi: { web: { repo: "a/c", commit: D, ulazi: ["w"] } } });
    try {
      assert.deepEqual(await g.popis("p/dist"), ["p/dist/i.txt"]);
      assert.equal((await g.citaj("p/dist/i.txt")).toString(), "uwebundefined");
    } finally { g.zatvori(); }
    await assert.rejects(g.citaj("p/dist/i.txt"), /ENOENT/);
  } finally { delete process.env.UZOR_PROBA_TAJNA; }
});

test("skripta ne može čitati ni pisati izvan privremene mape", async () => {
  const vani = mkdtempSync(join(tmpdir(), "uzor-vani-"));
  try {
    writeFileSync(join(vani, "t.txt"), "t");
    await assert.rejects(gradi(`require('fs').readFileSync(${JSON.stringify(join(vani, "t.txt"))})`), /nije uspjela[\s\S]*(ERR_ACCESS_DENIED|restricted)/);
    await assert.rejects(gradi(`require('fs').writeFileSync(${JSON.stringify(join(vani, "n.txt"))}, '')`), /nije uspjela/);
    assert.equal(existsSync(join(vani, "n.txt")), false);
  } finally { rmSync(vani, { recursive: true, force: true }); }
});

test("ulaz kojeg nema u izvoru je greška", async () => {
  await assert.rejects(gradi("", { ulazi: ["nema"] }), /nema „nema”/);
});

test("ime ili putanja izvan privremene mape odbija se prije pisanja", async () => {
  const trag = join(tmpdir(), "uzor-izlaz-proba");
  rmSync(trag, { recursive: true, force: true });
  const drugi = (ime, ulazi = ["w"]) => ({ drugi: { [ime]: { repo: "a/c", commit: D, ulazi } } });
  for (const d of [drugi("../uzor-izlaz-proba"), drugi("../../x"), drugi("izvor"), drugi("web", ["../x"]), { ulazi: ["/etc"] }, { skripta: "../g.cjs" }, { argumenti: [1] }, { nepoznato: 1 }]) await assert.rejects(gradi("", d), /gradnja/);
  assert.equal(existsSync(trag), false);
  // I kad izvor sam vrati putanju koja izlazi iz mape.
  const los = { popis: async () => ["../../uzor-izlaz-proba/x"], citaj: async () => Buffer.from("x") };
  await assert.rejects(izGradnje({ skripta: "p/g.cjs", ulazi: ["p"] }, { repo: "a/b", commit: C }, () => los), /izlazi iz privremene mape/);
  assert.equal(existsSync(trag), false);
});
