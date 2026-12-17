import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { evidenceExportText } from "../../evidence/messages.hr";
import { OriginBody } from "./OriginBody";

// NF-S-EVID-IZVOZ-WEB: Podrijetlo teksta offers "Preuzmi svoju evidenciju" for the work whatever the composition read
// answered, with the notices that the export is no submission and nije dokaz autorstva. Invented document id.
describe("NF-S-EVID-IZVOZ-WEB on Podrijetlo teksta", () => {
  it("draws the evidence export with its notices under the composition", () => {
    for (const read of [{ kind: "empty" } as const, { kind: "unavailable" } as const, null]) {
      const out = renderToStaticMarkup(createElement(OriginBody, { read, onRetry: () => {}, documentId: "izmisljeni-rad-1" }));
      expect(out).toContain(evidenceExportText.start);
      expect(out).toContain(evidenceExportText.notSubmission);
      expect(out).toContain(evidenceExportText.notProof);
      expect(out).toContain("Provjera preuzete evidencije");
    }
  });
});
