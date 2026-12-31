// PRAZ-33: the timeline is an ordinary table, so it is the same after saving, in the Word file and in print. Invented rows.
import { describe, expect, it } from "vitest";

import { validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4.ts";
import type { CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/index.ts";
import { exportLocalDocx, exportLocalPrint, type LocalExportInput } from "../export/local-export";
import { readZip } from "../export/local-lekta.mjs";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { texCitationsOf } from "../stem/latex-export-menu";
import { emptyTable } from "./table-commands";

const made = emptyTable({ rows: 3, columns: 2, template: "timeline" })!;
const table = { type: "table", id: "00000000-0000-4000-8000-000000000001", stripes: false, landscape: false, ...made,
  rows: [made.rows[0]!, ["1848.", "Ogledni događaj"], ["1918.", "Drugi ogledni događaj"]] };
const doc = { schemaVersion: 5, nodes: [table], sources: [] } as unknown as CanonicalDocumentV5;
const request: LocalExportInput = { doc, title: "Probni rad", citations: texCitationsOf(citationStyleOf(DEFAULT_STYLE_ID)!, []),
  read: async () => ({ kind: "missing" }) as never };

describe("PRAZ-33 timeline out of the editor", () => {
  it("is a valid document that reads back the same after saving", () => {
    const saved = JSON.parse(JSON.stringify(doc)) as CanonicalDocumentV5;
    expect(validateDocumentV5(saved).ok).toBe(true);
    expect(saved).toEqual(doc);
  });

  it("keeps its title, heading row and order in Word and in print", async () => {
    const word = await exportLocalDocx(request);
    const print = await exportLocalPrint(request);
    if (!word.ok || !print.ok) throw new Error(JSON.stringify([word, print]));
    const entries = await readZip(new Uint8Array(await word.blob.arrayBuffer()));
    const body = new TextDecoder().decode(entries.find((entry) => entry.name === "word/document.xml")!.data);
    for (const out of [body, print.html]) {
      const at = ["Vremenska crta", "Datum", "Događaj", "1848.", "Ogledni događaj", "1918."].map((word) => out.indexOf(word));
      expect(at.every((x) => x >= 0)).toBe(true);
      expect(at).toEqual([...at].sort((a, b) => a - b));
    }
    expect(body).toContain("<w:tblHeader");
  });
});
