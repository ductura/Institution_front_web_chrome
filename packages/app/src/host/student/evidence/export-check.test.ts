import { describe, expect, it } from "vitest";

import { checkEvidenceExport } from "./export-check";
import { MAX_EXPORT_ZIP_ENTRIES, readStoredZip } from "./export-zip";
import { exportFixture, storedZip } from "./export.fixture";
import { sha256Hex } from "./log-crypto";

// NF-S-EVID-IZVOZ-WEB: the browser's check of a downloaded evidence export, over invented exports in the server's form.
const encoder = new TextEncoder();
const rezip = (files: Map<string, Uint8Array>) =>
  storedZip(["manifest.json", ...[...files.keys()].filter((n) => n !== "manifest.json").sort()].map((name) => ({ name, data: files.get(name)! })));

describe("readStoredZip", () => {
  it("allows all metadata alongside 10 000 segments and receipts", () => {
    expect(MAX_EXPORT_ZIP_ENTRIES).toBe(2 * 10_000 + 5 + 1 + 1);
  });

  it("refuses more files than the caller's format holds", () => {
    const zip = storedZip(["a.json", "b.json", "c.json"].map((name) => ({ name, data: encoder.encode(name) })));
    expect(readStoredZip(zip, 3)?.size).toBe(3);
    expect(readStoredZip(zip, 2)).toBeNull();
  });

  it("refuses entries that share bytes of the archive", () => {
    const data = encoder.encode("{}");
    const header = 30 + "b.json".length;
    const inner = storedZip([{ name: "b.json", data }]).slice(0, header + data.length);
    const zip = storedZip([{ name: "a.json", data: inner }, { name: "b.json", data }]);
    expect(readStoredZip(zip)?.size).toBe(2);
    // The second file now names the copy of itself inside the first one: every size and CRC-32 still agrees.
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    const second = view.getUint32(zip.byteLength - 6, true) + 46 + "a.json".length;
    view.setUint32(second + 42, header, true);
    expect(readStoredZip(zip)).toBeNull();
  });

  it("reads every file of the server's stored ZIP by name", async () => {
    const { files, zip } = await exportFixture();
    const read = readStoredZip(zip);
    expect([...read!.keys()].sort()).toEqual([...files.keys()].sort());
    for (const [name, data] of files) expect(read!.get(name)).toEqual(data);
  });

  it("refuses compression, a folder, a name twice, a broken CRC and bytes after the end record", async () => {
    const data = encoder.encode("{}");
    expect(readStoredZip(storedZip([{ name: "a.json", data }], 8))).toBeNull();
    expect(readStoredZip(storedZip([{ name: "mapa/a.json", data }]))).toBeNull();
    expect(readStoredZip(storedZip([{ name: "a.json", data }, { name: "a.json", data }]))).toBeNull();
    const zip = storedZip([{ name: "a.json", data }]);
    const broken = zip.slice();
    const at = 30 + "a.json".length;
    broken[at] = broken[at]! ^ 0xff;
    expect(readStoredZip(broken)).toBeNull();
    expect(readStoredZip(new Uint8Array([...zip, 0]))).toBeNull();
    expect(readStoredZip(encoder.encode("nije zip"))).toBeNull();
    expect(readStoredZip(zip)?.get("a.json")).toEqual(data);
  });

  it("refuses local flags that differ from the central directory, even when the rest holds", async () => {
    const { zip } = await exportFixture();
    expect(new DataView(zip.buffer, zip.byteOffset).getUint16(6, true)).toBe(0x0800);
    for (const flags of [0x0801, 0x0808, 0x0000]) {
      const changed = zip.slice();
      new DataView(changed.buffer).setUint16(6, flags, true);
      expect(readStoredZip(changed)).toBeNull();
      expect((await checkEvidenceExport(changed)).kind).toBe("notExport");
    }
  });
});

describe("checkEvidenceExport", () => {
  it("verifies an intact export and names its SHA-256 and segment count", async () => {
    const { zip } = await exportFixture();
    expect(await checkEvidenceExport(zip)).toEqual({ kind: "verified", sha256: await sha256Hex(zip), segments: 2 });
  });

  it("verifies a record with no confirmed segment yet", async () => {
    const { zip } = await exportFixture({ segments: 0 });
    expect(await checkEvidenceExport(zip)).toMatchObject({ kind: "verified", segments: 0 });
  });

  it("finds a changed segment through the manifest", async () => {
    const { files } = await exportFixture();
    const segment = files.get("odsjecak-00001.json")!.slice();
    segment[segment.length - 3] = segment[segment.length - 3]! ^ 0x01;
    files.set("odsjecak-00001.json", segment);
    expect(await checkEvidenceExport(rezip(files))).toMatchObject({ kind: "problem", part: "files" });
  });

  it("finds a file the manifest does not list, and one it lists that is not there", async () => {
    const extra = (await exportFixture()).files;
    extra.set("dodatak.txt", encoder.encode("x"));
    expect(await checkEvidenceExport(rezip(extra))).toMatchObject({ kind: "problem", part: "files" });
    const missing = (await exportFixture()).files;
    missing.delete("napomene.json");
    expect(await checkEvidenceExport(rezip(missing))).toMatchObject({ kind: "problem", part: "files" });
  });

  it("finds a receipt whose signature does not hold, or whose key is revoked", async () => {
    expect(await checkEvidenceExport((await exportFixture({ breakSignature: true })).zip)).toMatchObject({ kind: "problem", part: "receipt" });
    expect(await checkEvidenceExport((await exportFixture({ revoked: true })).zip)).toMatchObject({ kind: "problem", part: "receipt" });
  });

  it("finds a signed receipt that names another segment", async () => {
    expect(await checkEvidenceExport((await exportFixture({ unbound: true })).zip)).toMatchObject({ kind: "problem", part: "binding" });
  });

  it("does not take an export that does not say it is no submission", async () => {
    expect(await checkEvidenceExport((await exportFixture({ submission: true })).zip)).toMatchObject({ kind: "problem", part: "submission" });
  });

  it("finds a chain package that leads to another head", async () => {
    const { files } = await exportFixture();
    const chain = JSON.parse(new TextDecoder().decode(files.get("paket.json"))) as { segments: string[]; receipts: string[] };
    chain.segments = chain.segments.slice(0, 1);
    chain.receipts = chain.receipts.slice(0, 1);
    // The manifest is rewritten too, so only the chain is wrong.
    const { canonicalizeJcs } = await import("@/domain/forensics/jcs");
    files.set("paket.json", encoder.encode(canonicalizeJcs(chain as never)));
    const manifest = JSON.parse(new TextDecoder().decode(files.get("manifest.json"))) as { files: { name: string; sha256: string; bytes: number }[] };
    for (const line of manifest.files) {
      const data = files.get(line.name)!;
      line.sha256 = await sha256Hex(data);
      line.bytes = data.byteLength;
    }
    files.set("manifest.json", encoder.encode(canonicalizeJcs(manifest as never)));
    expect(await checkEvidenceExport(rezip(files))).toMatchObject({ kind: "problem", part: "chain" });
  });

  it("verifies an export whose chain package names a starting document that is there", async () => {
    expect(await checkEvidenceExport((await exportFixture({ initialDocument: "present" })).zip)).toMatchObject({ kind: "verified", segments: 2 });
  });

  it("finds a starting document the chain package names but the export leaves out, or that is not JCS", async () => {
    // The manifest is consistent in both: only the starting document is missing or malformed.
    expect(await checkEvidenceExport((await exportFixture({ initialDocument: "missing" })).zip)).toMatchObject({ kind: "problem", part: "files" });
    expect(await checkEvidenceExport((await exportFixture({ initialDocument: "notJcs" })).zip)).toMatchObject({ kind: "problem", part: "chain" });
  });

  it("finds a starting document in the export that the chain package does not name", async () => {
    const { files } = await exportFixture({ initialDocument: "present" });
    const chain = JSON.parse(new TextDecoder().decode(files.get("paket.json"))) as { initialDocument: string | null };
    chain.initialDocument = null;
    const { canonicalizeJcs } = await import("@/domain/forensics/jcs");
    files.set("paket.json", encoder.encode(canonicalizeJcs(chain as never)));
    const manifest = JSON.parse(new TextDecoder().decode(files.get("manifest.json"))) as { files: { name: string; sha256: string; bytes: number }[] };
    for (const line of manifest.files) {
      const data = files.get(line.name)!;
      line.sha256 = await sha256Hex(data);
      line.bytes = data.byteLength;
    }
    files.set("manifest.json", encoder.encode(canonicalizeJcs(manifest as never)));
    expect(await checkEvidenceExport(rezip(files))).toMatchObject({ kind: "problem", part: "chain" });
  });

  it("says a file that is no export is no export, and a browser without Ed25519 cannot check", async () => {
    expect(await checkEvidenceExport(encoder.encode("PK nije izvoz"))).toEqual({ kind: "notExport" });
    expect(await checkEvidenceExport(storedZip([{ name: "a.json", data: encoder.encode("{}") }]))).toEqual({ kind: "notExport" });
    const { zip } = await exportFixture();
    expect(await checkEvidenceExport(zip, async () => false)).toEqual({ kind: "unsupported" });
  });
});

describe("an optional event-disputes file", () => {
  const format = "ductura.event-disputes.v1";
  const first = { id: "00000000-0000-4000-8000-000000000001", eventId: "pastes/0", kind: "dispute",
    text: "Ogledni privatni prigovor", createdAt: "2026-12-09T09:15:00.000Z" };
  const last = { ...first, kind: "amendment", id: "00000000-0000-4000-8000-000000000002",
    eventId: "summary/v1/2/sessions", text: "😀".repeat(1000) };

  it("accepts both kinds in the same minute without returning private content or a count", async () => {
    const { zip, files } = await exportFixture({ initialDocument: "present", disputes: { format, records: [first, last] } });
    expect(await checkEvidenceExport(zip)).toEqual({ kind: "verified", segments: 2, sha256: await sha256Hex(zip) });
    files.delete("prigovori.json");
    expect(await checkEvidenceExport(rezip(files))).toMatchObject({ kind: "problem", part: "files" });
  });

  it.each([
    null, { format, records: [] }, { format: "other", records: [first] }, { format, records: [first], extra: 1 },
    { format, records: [first, first] }, { format, records: [null] },
    { format, records: [first, { ...last, createdAt: "2026-12-09T09:14:00.000Z" }] },
    ...[{ id: "abc" }, { actor: "ana" }, { kind: "resolved" }, { text: " " }, { text: last.text + "x" },
      { eventId: " " }, { createdAt: "2026-12-09T09:15:12.000Z" }, { createdAt: "2026-02-31T09:15:00.000Z" }]
      .map(change => ({ format, records: [{ ...first, ...change }] })),
  ])("refuses malformed records even with a matching file list (%#)", async disputes => {
    const { zip } = await exportFixture({ segments: 0, disputes });
    expect(await checkEvidenceExport(zip)).toEqual({ kind: "problem", part: "disputes", sha256: await sha256Hex(zip) });
  });
});
