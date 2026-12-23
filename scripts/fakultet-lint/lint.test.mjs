import assert from "node:assert/strict";
import { test } from "node:test";
import { bezKomentara, lintIzvor, provjeri, uzorakFakulteta } from "./lint.mjs";

const uzorak = uzorakFakulteta([{ id: "u", units: [
  { id: "fpzg", name: "Fakultet političkih znanosti" }, { id: "fer", name: "Fakultet elektrotehnike i računarstva" }, { id: "grad", name: "Građevinski fakultet" },
] }]);
const nadeno = (src) => lintIzvor(src, uzorak).map((n) => n.nadeno);

test("catches the id, the profile, the acronym and the name of any faculty, not of one", () => {
  assert.deepEqual(nadeno('const a = "fpzg";\nconst b = "fer-diplomski";\nconst c = "po uputama FER-a";\nconst d = "Građevinski fakultet";'),
    ["fpzg", "fer", "FER", "Građevinski fakultet"]);
  assert.equal(nadeno('"Smjernice Fakulteta političkih znanosti"').length, 1);
});

test("leaves ordinary words, longer words and comments", () => {
  assert.deepEqual(nadeno('// FPZG je primjer\nconst a = "grad"; /* FER */\nconst b = "FERIT";\nconst c = "transfer";'), []);
});

test("a comment marker inside a string hides nothing after it", () => {
  assert.deepEqual(nadeno('const a = "https://primjer.hr"; const b = "fpzg";'), ["fpzg"]);
  assert.equal(bezKomentara("a\n/* b\nc */\nd").split("\n").length, 4);
});

const nalaz = (datoteka) => ({ datoteka, line: 1, nadeno: "fpzg", tekst: "" });
const iznimka = { datoteka: "a.ts", broj: 1, razlog: "Dovoljno dug razlog.", zadatak: "FAK-4" };

test("a new finding fails, also in a file that already has an exception", () => {
  assert.equal(provjeri([nalaz("b.ts")], []).novi.length, 1);
  assert.equal(provjeri([nalaz("a.ts"), nalaz("a.ts")], [iznimka]).novi.length, 2);
  assert.deepEqual(provjeri([nalaz("a.ts")], [iznimka]), { greske: [], novi: [] });
});

test("an exception needs a reason and a task, and goes away with its finding", () => {
  assert.equal(provjeri([], [iznimka]).greske.length, 1);
  assert.equal(provjeri([nalaz("a.ts")], [{ ...iznimka, razlog: "" }]).greske.length, 1);
  assert.equal(provjeri([nalaz("a.ts")], [{ ...iznimka, zadatak: undefined }]).greske.length, 1);
});
