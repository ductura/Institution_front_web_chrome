// WEB-PRILOZI-ISTR: the contract's answer, the checks of the form and the bytes as Base64.
import { describe as group, expect, it } from "vitest";

import { attachment, listing, wireListing } from "./fixtures";
import {
  LIMITS, base64Of, bytesOf, describe, draftOf, editable, fileProblem, parseAttachment, parseListing, sha256Hex, sizeHr, totalBytes, type Draft,
} from "./model";

const draft = (over: Partial<Draft> = {}): Draft => ({ ...draftOf(null), title: "Upitnik", authors: "Horvat, A.", ...over });

group("parseListing", () => {
  it("reads the contract's answer, the package included", () => {
    const l = listing({ state: "confirmed", submittedAt: "2026-12-02T09:00:00Z", manifestSha256: "a".repeat(64), attachments: [attachment()] });
    expect(parseListing(wireListing(l))).toEqual(l);
  });
  it("refuses an answer that is not the contract's (never an empty list)", () => {
    expect(parseListing({})).toBeNull();
    expect(parseListing({ attachments: [], submission: { state: "sent", submittedAt: null, manifestSha256: null, attachments: [] } })).toBeNull();
    expect(parseListing({ attachments: [{ ...attachment(), sha256: "xyz" }], submission: listing().submission })).toBeNull();
    expect(parseListing({ attachments: [], submission: { ...listing().submission, manifestSha256: "short" } })).toBeNull();
    expect(parseAttachment({ ...attachment(), kind: "image" })).toBeNull();
    expect(parseAttachment({ ...attachment(), description: { ...attachment().description, authors: [] } })).toBeNull();
  });
  it("is editable only while no submission has fixed the package", () => {
    expect(editable(listing())).toBe(true);
    expect(editable(listing({ state: "pending" }))).toBe(false);
    expect(editable(listing({ state: "confirmed" }))).toBe(false);
  });
});

group("fileProblem", () => {
  it("names what is wrong before the file is read", () => {
    expect(fileProblem(null)).toBe("noFile");
    expect(fileProblem({ name: "skup.csv", size: 0 })).toBe("emptyFile");
    expect(fileProblem({ name: "skup.csv", size: LIMITS.bytes + 1 })).toBe("tooLarge");
    expect(fileProblem({ name: "slika.svg", size: 10 })).toBe("type");
    expect(fileProblem({ name: "bez-nastavka", size: 10 })).toBe("type");
    expect(fileProblem({ name: "a/b.csv", size: 10 })).toBe("fileName");
    expect(fileProblem({ name: `${"x".repeat(252)}.csv`, size: 10 })).toBe("fileName");
  });
  it("accepts every type of the server's list at the exact bound", () => {
    for (const name of ["a.CSV", "b.tsv", "c.txt", "d.py", "e.R", "f.do", "g.sps", "h.sql", "i.md", "j.json", "k.pdf", "l.zip", "m.xlsx", "n.ods", "o.docx"]) {
      expect(fileProblem({ name, size: LIMITS.bytes })).toBeNull();
    }
  });
});

group("describe", () => {
  it("keeps a comma in an author's name and an organisation as author, with the edge characters", () => {
    const out = describe(draft({ authors: "Horvat, A.\n\n  Istraživačka skupina {Demo} \\ ~ and  \nBabić, D." }));
    expect(out).toEqual({ ok: true, value: expect.objectContaining({ authors: ["Horvat, A.", "Istraživačka skupina {Demo} \\ ~ and", "Babić, D."] }) });
  });
  it("takes exactly 20 authors and refuses 21 without cutting", () => {
    const names = (n: number) => Array.from({ length: n }, (_, i) => `Autor ${i + 1}, A.`).join("\n");
    const twenty = describe(draft({ authors: names(20) }));
    expect(twenty.ok && twenty.value.authors.length).toBe(20);
    expect(describe(draft({ authors: names(21) }))).toEqual({ ok: false, problem: { field: "tooManyAuthors", count: 21 } });
  });
  it("turns blank optional fields into null and a year into a number", () => {
    const out = describe(draft({ year: " 2026 ", versionLabel: "  ", license: "", description: "Kratko." }));
    expect(out).toEqual({ ok: true, value: { title: "Upitnik", authors: ["Horvat, A."], year: 2026, versionLabel: null, description: "Kratko.", license: null, includeInSubmission: true } });
    expect(describe(draft({ year: "" }))).toEqual({ ok: true, value: expect.objectContaining({ year: null }) });
  });
  it("refuses bad and edge input", () => {
    expect(describe(draft({ title: "   " }))).toEqual({ ok: false, problem: { field: "title" } });
    expect(describe(draft({ title: "x".repeat(301) }))).toEqual({ ok: false, problem: { field: "title" } });
    expect(describe(draft({ title: "x".repeat(300) })).ok).toBe(true);
    expect(describe(draft({ authors: " \n " }))).toEqual({ ok: false, problem: { field: "authors" } });
    expect(describe(draft({ authors: "y".repeat(201) }))).toEqual({ ok: false, problem: { field: "author" } });
    expect(describe(draft({ year: "1899" }))).toEqual({ ok: false, problem: { field: "year" } });
    expect(describe(draft({ year: "2101" }))).toEqual({ ok: false, problem: { field: "year" } });
    expect(describe(draft({ year: "20.5" }))).toEqual({ ok: false, problem: { field: "year" } });
    expect(describe(draft({ versionLabel: "v".repeat(51) }))).toEqual({ ok: false, problem: { field: "versionLabel" } });
    expect(describe(draft({ description: "red\nred" }))).toEqual({ ok: false, problem: { field: "description" } });
    expect(describe(draft({ license: "l".repeat(101) }))).toEqual({ ok: false, problem: { field: "license" } });
  });
  it("round-trips a stored description through the form unchanged", () => {
    const stored = attachment().description;
    expect(describe(draftOf(stored))).toEqual({ ok: true, value: stored });
  });
});

group("bytes", () => {
  it("round-trips Base64 over a chunk boundary", () => {
    const bytes = Uint8Array.from({ length: 0x8000 * 2 + 7 }, (_, i) => i % 256);
    expect(bytesOf(base64Of(bytes))).toEqual(bytes);
    expect(bytesOf("@@@")).toBeNull();
  });
  it("hashes as SHA-256 hex", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("sizes and totals", () => {
    expect(sizeHr(512)).toBe("512 B");
    expect(sizeHr(1024)).toBe("1,0 KiB");
    expect(sizeHr(1536)).toBe("1,5 KiB");
    expect(sizeHr(1024 ** 2)).toBe("1,0 MiB");
    expect(sizeHr(LIMITS.bytes)).toBe("10,0 MiB");
    expect(sizeHr(LIMITS.totalBytes)).toBe("200,0 MiB");
    expect(sizeHr(1024 ** 3)).toBe("1,0 GiB");
    expect(totalBytes([attachment({ byteSize: 5 }), attachment({ byteSize: 7 })])).toBe(12);
  });
});
