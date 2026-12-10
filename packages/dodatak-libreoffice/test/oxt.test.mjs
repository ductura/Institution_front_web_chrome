// PROC-DODATAK-LO: the built .oxt holds exactly the extension, with the texts of
// messages.hr.ts, and every text the Python code asks for exists (and none is unused).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

import { dodatakLibreofficeMessages as poruke } from "../messages.hr.ts";

const paket = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Reads a zip through its central directory: name -> bytes. */
function procitajZip(arhiva) {
  const kraj = arhiva.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(kraj >= 0, "end of central directory");
  let pomak = arhiva.readUInt32LE(kraj + 16);
  const datoteke = new Map();
  for (let i = 0; i < arhiva.readUInt16LE(kraj + 10); i++) {
    assert.equal(arhiva.readUInt32LE(pomak), 0x02014b50);
    const sazeto = arhiva.readUInt32LE(pomak + 20);
    const duljinaImena = arhiva.readUInt16LE(pomak + 28);
    const dodatno = arhiva.readUInt16LE(pomak + 30) + arhiva.readUInt16LE(pomak + 32);
    const lokalni = arhiva.readUInt32LE(pomak + 42);
    const ime = arhiva.toString("utf8", pomak + 46, pomak + 46 + duljinaImena);
    const pocetak = lokalni + 30 + arhiva.readUInt16LE(lokalni + 26) + arhiva.readUInt16LE(lokalni + 28);
    datoteke.set(ime, inflateRawSync(arhiva.subarray(pocetak, pocetak + sazeto)));
    pomak += 46 + duljinaImena + dodatno;
  }
  return datoteke;
}

function izgradi() {
  const mapa = mkdtempSync(join(tmpdir(), "ductura-oxt-"));
  try {
    const izlaz = execFileSync("python3", ["-I", "-B", join(paket, "scripts", "build_oxt.py"), "--out", mapa], {
      encoding: "utf8",
    });
    const [put, sazetak] = izlaz.trim().split("\n");
    return { put, sha256: sazetak, datoteke: procitajZip(readFileSync(put)) };
  } finally {
    rmSync(mapa, { recursive: true, force: true });
  }
}

const OCEKIVANE = [
  "Addons.xcu",
  "META-INF/manifest.xml",
  "ProtocolHandler.xcu",
  "description.xml",
  "description/opis.hr.txt",
  "ductura_dodatak.py",
  "pythonpath/ductura_lo/__init__.py",
  "pythonpath/ductura_lo/kod.py",
  "pythonpath/ductura_lo/okolina.py",
  "pythonpath/ductura_lo/pohrana.py",
  "pythonpath/ductura_lo/posluzitelj.py",
  "pythonpath/ductura_lo/tekst.py",
  "pythonpath/ductura_lo/tekstovi.json",
  "pythonpath/ductura_lo/uno_most.py",
  "pythonpath/ductura_lo/veza.py",
];

test("the .oxt holds exactly the extension and is the same for the same sources", () => {
  const prva = izgradi();
  assert.deepEqual([...prva.datoteke.keys()], OCEKIVANE);
  assert.equal(izgradi().sha256, prva.sha256);
  assert.match(prva.put, /ductura-libreoffice-0\.1\.0\.oxt$/);
});

test("the manifest registers the component and both configuration files", () => {
  const { datoteke } = izgradi();
  const manifest = datoteke.get("META-INF/manifest.xml").toString("utf8");
  const unosi = [...manifest.matchAll(/manifest:media-type="([^"]+)" manifest:full-path="([^"]+)"/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(unosi, [
    ["ductura_dodatak.py", "application/vnd.sun.star.uno-component;type=Python"],
    ["ProtocolHandler.xcu", "application/vnd.sun.star.configuration-data"],
    ["Addons.xcu", "application/vnd.sun.star.configuration-data"],
  ]);
  for (const [put] of unosi) assert.ok(datoteke.has(put), put);
});

test("the templates get the texts of messages.hr.ts and nothing is left unfilled", () => {
  const { datoteke } = izgradi();
  for (const ime of ["Addons.xcu", "description.xml"]) {
    const tekst = datoteke.get(ime).toString("utf8");
    assert.doesNotMatch(tekst, /\{\{/, ime);
  }
  const addons = datoteke.get("Addons.xcu").toString("utf8");
  assert.ok(addons.includes(`<value>${poruke["stanje.nepovezano"]}</value>`));
  assert.ok(addons.includes("<value>org.ductura.dodatak:stanje</value>"));
  assert.ok(addons.includes("<value>com.sun.star.text.TextDocument</value>"), "Writer only");
  assert.doesNotMatch(addons, /ImageIdentifier/, "no image, so the text is the indicator");
  assert.ok(datoteke.get("description.xml").toString("utf8").includes('<version value="0.1.0"/>'));
  assert.equal(datoteke.get("description/opis.hr.txt").toString("utf8"), poruke.opis + "\n");
  assert.deepEqual(JSON.parse(datoteke.get("pythonpath/ductura_lo/tekstovi.json").toString("utf8")), poruke);
});

test("every text the Python code asks for exists, and every text is used", () => {
  const izvor = (ime) => readFileSync(join(paket, "oxt", ime), "utf8");
  const okolina = izvor("pythonpath/ductura_lo/okolina.py") + izvor("pythonpath/ductura_lo/uno_most.py");
  const veza = izvor("pythonpath/ductura_lo/veza.py");
  const vrijednosti = (razred) => {
    const tijelo = veza.split(`class ${razred}(enum.Enum):`)[1].split("\n\n")[0];
    return [...tijelo.matchAll(/= "([A-Za-z]+)"/g)].map((m) => m[1]);
  };
  const trazeno = new Set([
    // Literal keys; "stanje." and "uparivanje." are prefixes completed by an enum value below.
    ...[...okolina.matchAll(/_t\("([A-Za-z.]+)"/g)].map((m) => m[1]).filter((k) => !k.endsWith(".")),
    ...vrijednosti("Stanje").map((v) => `stanje.${v}`),
    ...vrijednosti("Uparivanje").map((v) => `uparivanje.${v}`),
    "opis", // description/opis.hr.txt
    "stanje.nepovezano", // Addons.xcu
  ]);
  assert.ok(okolina.includes('self._t("stanje." + self.dodatak.stanje('), "state texts are read by value");
  assert.ok(okolina.includes('self._t("uparivanje." + ishod.value'), "pairing texts are read by value");
  assert.deepEqual([...trazeno].filter((k) => !(k in poruke)), [], "texts the code asks for");
  assert.deepEqual(Object.keys(poruke).filter((k) => !trazeno.has(k)), [], "texts nothing uses");
});
