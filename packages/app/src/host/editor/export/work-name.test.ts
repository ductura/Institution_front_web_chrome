import { expect, it } from "vitest";
import { pdfAttachmentStem, workAttachmentName } from "@/client/work-file-name";
import { workFileStem } from "./contract";

// ED-NOV-21: the invented names of SRV #2380, including its exact Content-Disposition.
const owner = { author: "Đurđa Šimić-Čapek", year: 2027, workType: "master_thesis" } as const;
const ascii = 'attachment; filename="Durda-Simic-Capek_2027_diplomski-rad_Daci-izbor.docx"';
const header = ascii + "; filename*=UTF-8''%C4%90ur%C4%91a-%C5%A0imi%C4%87-%C4%8Capek_2027_diplomski-rad_%C4%90aci-izbor.docx";

it("keeps the owner's diacritics on the same stem as the server", () => {
  const name = workFileStem("Đaci (izbor)", owner);
  expect(name).toBe("Đurđa-Šimić-Čapek_2027_diplomski-rad_Đaci-izbor");
  for (const ext of ["docx", "odt"] as const) {
    expect(workAttachmentName(header.replaceAll(".docx", "." + ext), ext)).toBe(name + "." + ext);
  }
  expect(workFileStem("C\u030Citanje\u202E\u0000\r\nkraj", owner)).toBe("Đurđa-Šimić-Čapek_2027_diplomski-rad_Čitanje-kraj");
  expect(workFileStem("?!", { ...owner, author: null })).toBe("2027_diplomski-rad");
  expect(workFileStem("Privatno", { ...owner, year: 0 })).toBe("rad");
});

it("reserves title space even for a long author and cuts between Unicode points", () => {
  for (const author of [null, owner.author, "Ć".repeat(255)]) {
    const stem = workFileStem("𐐀".repeat(240), { ...owner, author });
    expect(stem).toMatch(/2027_diplomski-rad_𐐀+$/u);
    expect(Buffer.byteLength(stem + ".docx")).toBeLessThanOrEqual(200);
  }
  expect(workFileStem("Život", { ...owner, author: "Š".repeat(150) })).toMatch(/^Š+_2027_diplomski-rad_Život$/);
});

it("falls back to the safe ASCII field or a neutral name, never a path", () => {
  for (const encoded of ["%ZZ", "%2Fbad.docx", "%00", "%E2%80%AE", "test.exe"]) {
    expect(workAttachmentName(ascii + "; filename*=UTF-8''" + encoded, "docx")).toBe("Durda-Simic-Capek_2027_diplomski-rad_Daci-izbor.docx");
  }
  for (const field of [null, 'attachment; filename="rad.docx"', ascii.replace(".docx", ".odt"),
    ascii.replace("Durda", "../Durda"), ascii.replace("Durda", "x".repeat(201)), ascii + "\n", ascii + '; filename="a.docx"']) {
    expect(workAttachmentName(field, "docx")).toBe("rad.docx");
  }
});

it("takes only one encoded PDF name and reserves room for the paired DOCX", () => {
  const name = "Ana-Anić_2027_esej_Čitanje";
  expect(pdfAttachmentStem(encodeURIComponent(name + ".pdf"))).toBe(name);
  for (const bad of [null, "", "%ZZ", "rad.pdf", name + ".exe", "../" + name + ".pdf", name + ".docx.pdf",
    "A".repeat(196) + "_2027_esej.pdf", "Ana_2027_esej_%2F.pdf", "Ana_2027_esej_%00.pdf",
    "Ana_2027_esej_%E2%80%AE.pdf", "Ana_2027_esej_%252F.pdf"]) expect(pdfAttachmentStem(bad)).toBe("rad");
});
