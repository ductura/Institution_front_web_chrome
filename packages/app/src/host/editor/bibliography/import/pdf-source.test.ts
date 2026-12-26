import { expect, it, vi } from "vitest";
import { inspectPdf, pdfChoices } from "./pdf-source";
import { PDF_MAX_BYTES } from "../../pdf-reader/reader-model";

it("offers distinct identifiers on the first page without a surrounding bracket or a URL query", () => {
  expect(pdfChoices("  Dva   primjera  ", "doi:10.1234/ABC. (https://doi.org/10.1234/abc) (10.9988/a(3)). 10.1010/x?token=secret")).toEqual([
    { kind: "title", value: "Dva primjera" }, { kind: "doi", value: "10.1234/ABC" },
    { kind: "doi", value: "10.9988/a(3)" }, { kind: "doi", value: "10.1010/x" },
  ]);
});

it("keeps the complete embedded article identifier in a legacy DOI", () => {
  const doi = "10.1234/(SICI)1234-5678(199901)1:1<12::AID-TEST>3.0.CO;2-A";
  expect(pdfChoices(null, `(${doi}). <10.5678/wrapped> <https://doi.org/10.5678/link>`)).toEqual([
    { kind: "doi", value: doi }, { kind: "doi", value: "10.5678/wrapped" }, { kind: "doi", value: "10.5678/link" },
  ]);
});

it("separates adjacent DOIs only at a semicolon introducing another DOI", () => {
  expect(pdfChoices(null, "10.1234/prvi;10.4321/drugi;2-A;10.1234/PRVI")).toEqual([
    { kind: "doi", value: "10.1234/prvi" }, { kind: "doi", value: "10.4321/drugi;2-A" },
  ]);
});

it("recognizes DOI boundaries in Croatian quotations", () => {
  expect(pdfChoices(null, "DOI: „10.1234/primjer”. »10.1234/drugi«")).toEqual([
    { kind: "doi", value: "10.1234/primjer" }, { kind: "doi", value: "10.1234/drugi" },
  ]);
});

it("rejects malformed or markup-like angle brackets instead of offering a truncated prefix", () => {
  for (const suffix of ["a<12::AID", "a>2", "a<script>2", "a<img src=x>", "a<12<3>>", "a<12>%20", "a".repeat(193)])
    expect(pdfChoices(null, `10.1234/${suffix}`), suffix).toEqual([]);
});

it("does not mistake file paths, email, web addresses, generic titles or fragments for useful metadata", () => {
  for (const raw of ["Untitled", "C:\\private\\work", "/home/demo", "file:///test", "abc@example.org", "document.docx"])
    expect(pdfChoices(raw, "10.123/ABC 10.1234/open( 10.1234/bad%20suffix")).toEqual([]);
});

it("rejects oversized or mislabeled files before opening the reader", async () => {
  const open = vi.fn();
  const file = new File(["not pdf"], "sample.pdf");
  expect(await inspectPdf(file, open)).toBe("notPdf");
  Object.defineProperty(file, "size", { value: PDF_MAX_BYTES + 1 });
  expect(await inspectPdf(file, open)).toBe("tooBig");
  expect(open).not.toHaveBeenCalled();
});

it("retains a title when page text fails and always closes the PDF", async () => {
  const pdf = { count: 40, title: async () => "Ogledni rad", page: vi.fn(), text: vi.fn().mockRejectedValue(Error()), close: vi.fn() };
  expect(await inspectPdf(new File(["%PDF-1.6"], "sample.pdf"), async () => pdf))
    .toEqual([{ kind: "title", value: "Ogledni rad" }]);
  expect(pdf.page).not.toHaveBeenCalled();
  expect(pdf.text).toHaveBeenCalledExactlyOnceWith(1);
  expect(pdf.close).toHaveBeenCalledOnce();
});

it("reads the title and first page of a synthetic PDF with the offline reader", async () => {
  const { openPdf } = await import("@/components/editor/sources/proofs/pdf-pages");
  const content = "BT /F1 12 Tf 12 60 Td (DOI: 10.1234/ogled) Tj ET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 120] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + content.length + " >>\nstream\n" + content + "endstream",
    "<< /Title (Ogledni naslov) /Author (Local only) >>",
  ];
  let pdf = "%PDF-1.4\n";
  let refs = "xref\n0 7\n0000000000 65535 f \n";
  objects.forEach((value, i) => {
    refs += String(pdf.length).padStart(10, "0") + " 00000 n \n";
    pdf += (i + 1) + " 0 obj\n" + value + "\nendobj\n";
  });
  pdf += refs + "trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n" + pdf.length + "\n%%EOF\n";
  const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(Error("offline"));
  try {
    expect(await inspectPdf(new File([pdf], "sample.pdf"), openPdf)).toEqual([
      { kind: "title", value: "Ogledni naslov" }, { kind: "doi", value: "10.1234/ogled" },
    ]);
    expect(fetch).not.toHaveBeenCalled();
  } finally { fetch.mockRestore(); }
});

it("reads only page one without rendering or walking a long document", async () => {
  const pdf = { count: 2500, title: async () => "Primjer", page: vi.fn(), text: vi.fn(async () => []), close: vi.fn(async () => {}) };
  await inspectPdf(new File(["%PDF-1.6"], "sample.pdf"), async () => pdf);
  expect(pdf.text).toHaveBeenCalledExactlyOnceWith(1);
  expect(pdf.page).not.toHaveBeenCalled();
  expect(pdf.close).toHaveBeenCalledOnce();
});
