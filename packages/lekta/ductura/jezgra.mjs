// WEB-LEKTA-JEZGRA: the one door the editor's check against the faculty's rules (packages/app/src/host/editor/lekta-core)
// uses into Lekta's structure analysis (headings and numbering, required parts, tables and figures, consistency).
// Everything runs in the browser on the document the editor holds; nothing is sent. The host type-checks stricter than
// Lekta, so it sees jezgra.d.mts instead of these sources; at run time this file is the one that runs.
import { analyzeConsistencyStructure } from '../src/analysis/consistency-structure.ts';
import { analyzeElementStructure } from '../src/analysis/element-structure.ts';
import { buildHeadingNumberingPlan } from '../src/analysis/heading-numbering.ts';
import { detectHeadingStructure } from '../src/analysis/heading-structure.ts';
import { analyzeRequiredSectionsStructure } from '../src/analysis/required-sections-structure.ts';
import { countText } from '../src/tools/counter.ts';
import { installXmlDomParser } from '../src/docx/xml-dom-install.ts';
import { parseXml } from '../src/docx/parser.ts';

export { analyzeConsistencyStructure, countText, analyzeElementStructure, analyzeRequiredSectionsStructure, buildHeadingNumberingPlan, detectHeadingStructure };

/**
 * The document XML text as a DOM. The browser has a DOMParser; a worker or a test without one gets Lekta's own.
 * @param {string} xml
 */
export function parseDocumentXml(xml) {
  installXmlDomParser();
  return parseXml(xml, 'dokument');
}
