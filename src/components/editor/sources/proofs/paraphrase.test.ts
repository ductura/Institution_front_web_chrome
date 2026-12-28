import { describe, expect, it } from "vitest";

import { checkParaphrase } from "./paraphrase";

const page = "Uvod. Život u gradu snažno utječe na zdravlje djece. Zaključak.";

describe("local comparison with the open PDF page", () => {
  it("recognises the same wording across PDF line breaks and Croatian case", () => {
    expect(checkParaphrase("ŽIVOT U GRADU snažno utječe na zdravlje djece!", page.replace("zdravlje", "zdrav-\nlje"))).toBe("close");
  });

  it("allows a substitution, insertion or omission in a short passage", () => {
    for (const change of ["znatno", "vrlo snažno", ""]) {
      expect(checkParaphrase("Život u gradu " + change + " utječe na zdravlje djece.", page)).toBe("close");
    }
  });

  it("does not combine distant fragments or ignore word order", () => {
    const sentence = "Život u gradu snažno utječe na zdravlje djece.";
    expect(checkParaphrase(sentence, page.replace("snažno", "poznat nam je od davnina i danas"))).toBe("inconclusive");
    expect(checkParaphrase(sentence, "Djece zdravlje na utječe snažno gradu u život")).toBe("inconclusive");
  });

  it("does not draw conclusions from scans, short input or repetition", () => {
    expect(checkParaphrase(page, "")).toBe("unavailable");
    expect(checkParaphrase(page, "Naslov")).toBe("unavailable");
    expect(checkParaphrase("Život u gradu", page)).toBe("short");
    expect(checkParaphrase("kao i kao i kao i kao i", page)).toBe("short");
  });

  it("uses only the supplied page, returning no text or score", () => {
    expect(checkParaphrase(page, page)).toBe("close");
    expect(checkParaphrase(page, "Tijekom zime rijeke nose vodu iz planina do mora.")).toBe("inconclusive");
  });
});
