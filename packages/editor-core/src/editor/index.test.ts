import { describe, expect, it } from "vitest";

import * as entry from "./index";

// DAN-927 (927-b1): the public names of the editor-core entry @/editor.
// A change here is a change of the package surface and needs review.
const PUBLIC_NAMES = [
    // ED-POB-114: the palette and the rendered mark share one contrast calculation.
    "markerInk",
    // ED-OGL-POPISI: the document v5 editor (extensions-v5.ts).
    "BLOCK_ATOM_FIELDS_V5", "BulletItemV5", "ID_CARRYING_TYPES_V5", "ImageV5", "MAX_EDITOR_LIST_LEVEL", "Music", "OrderedItemV5", "ParagraphV5",
    "SchemaV5Marker", "SmallCaps", "Strike", "TableV5", "TextColor", "UnderlineStyled", "IndexTerm", "V5_EXTENSION_NAMES", "canonicalToTiptapV5", "createEditorExtensionsV5", "fittingAttrs", "isEditorV5",
    "Field", "HardBreak", "plainEnter",
    "listItemBackspaceV5", "listItemEnterV5", "pastedListLevel", "shiftListLevel", "tiptapToCanonicalV5",
    "ArrowCollapse", "BULLET_ITEM", "BULLET_ITEM_HTML_ATTRIBUTE", "BULLET_ITEM_HTML_VALUE", "BULLET_MARKER",
    "BulletItem", "CITATION", "CITATION_HTML_ATTRIBUTE",
    "CITATION_LOCATOR_HTML_ATTRIBUTE", "CITATION_SOURCE_HTML_ATTRIBUTE", "CITATION_UNMARK_META",
    "CaptureError", "ChapterNumbers", "Citation", "DEFAULT_PLACEHOLDER", "DocumentV2", "EVENT_QUIET_MS",
    "EvidenceRecorder", "F1_EXTENSION_NAMES", "F1_HEADING_LEVELS", "FindReplaceHistory",
    "ID_CARRYING_TYPES", "INTEROP_ERROR_CODES", "MAX_REPLACE_ALL", "MAX_SEGMENT_EVENTS",
    "MAX_SEGMENT_SPAN_MS", "NODE_ID_ATTRIBUTE", "NODE_ID_HTML_ATTRIBUTE", "NO_OBSERVATION", "NodeIdentity",
    "QUOTE", "QUOTE_HTML_ATTRIBUTE", "QUOTE_HTML_VALUE", "QUOTE_MARKER", "Quote", "REMOVAL_MEMORY",
    "RepairRuns", "STANDALONE_SOURCES", "SourceObserver", "StorableInput", "V2_EXTENSION_NAMES",
    "anchorRange", "blockMarkerRule", "blockPosition", "bulletItemBackspace", "bulletItemEnter",
    "canBeHeading", "canonicalToTiptap", "canonicalToTiptapV2", "changeOf", "chapterNumbersOf", "collapsedByArrow",
    "commentHighlightKey", "commentHighlightPlugin", "countNodes", "countWords", "createAnchorPlacer",
    "createCitationGuard", "createEditorExtensions", "createEditorExtensionsV2", "createNodeIdentityPlugin",
    "insertStoredParagraph",
    "createStorableInputPlugin", "currentHeading", "defaultIdFactory", "emptyHeadingBackspace",
    "headingOutline", "inlineToTiptap", "markerToBulletItem", "markerToQuote", "mintMissingIds",
    "nodeIdFixesOf", "numberedHeadings", "projectInline", "projectTiptapBlocks", "quoteBackspace",
    "quoteEnter", "recordWithSource", "changeOrigin", "removedSliceSha256", "repeatedNodeIds", "replaceAllTransaction",
    "replaceMatchTransaction", "replaceWithStoredDocument", "searchDocument", "sourceOfChange",
    "startFreshHistory", "storableDocument", "storableSlice", "storableText", "textBlockBackspace",
    "textBlockEnter", "tiptapToCanonical", "tiptapToCanonicalV2", "unmarkCitations", "withoutNodeIds",
    "writtenSteps",
    // v3 (WEB-7F)
    "CROSS_REFERENCE", "CitationV3", "CrossReference", "FOOTNOTE", "Footnote", "V3_EXTENSION_NAMES",
    "canonicalToTiptapV3", "citationAttrs", "createEditorExtensionsV3", "tiptapToCanonicalV3",
    // v3 sheet (PIL-K-SPREMANJE-V3)
    "replaceWithStoredDocumentV3", "sheetSchemaVersion", "storableDocumentV3",
    // v4 (WEB-10C)
    "BLOCK_ATOM_FIELDS", "BlockAtomCommands", "Box", "CodeBlock", "DocumentV4", "Formula", "Highlight",
    "HorizontalRule", "ID_CARRYING_TYPES_V4", "Image", "Imported", "InlineFormula", "Lang", "LetterSpacing", "Link", "LongChapterWindow", "PageBreak", "ParagraphV4",
    "Paste", "Sub", "Sup", "Table", "V4_CORE_EXTENSIONS", "V4_EXTENSION_NAMES", "blockAtomFromAttrs",
    "blockAtomToAttrs", "canonicalToTiptapV4", "codeBlockTab", "coreExtensionsFor", "createEditorExtensionsV4", "createProvenanceGuard",
    "isBlockAtomType", "isV5Atom", "markToTiptapV4", "tidyText", "tiptapToCanonicalV4", "validBlockAtom",
    // v4 stored document (KR-V4-WEB part 1, not yet called by any work)
    "replaceWithStoredDocumentV4", "storableDocumentV4",
    // an assistant's text put into the work (ED-D-PRIHVATI)
    "aiTransferText",
    // a stored document put in place is not text the author entered (ORIG-VRSTA-WEB)
    "isStoredLoad",
    // the marks of a change, kept by the transaction's identity, not as a meta (ORIG-REGISTAR-WEB)
    "aiTransferOfTransaction", "asAiTransfer", "asCitationForm", "asFindReplace", "asOrdinaryImport", "asStudioImport", "isCitationForm",
    "isFindReplaceTransaction",
    // where the text of a field outside the sheet came from (ED-POB-11)
    "FieldText", "asFieldText",
    // the small editor a footnote is written in (ED-POB-38)
    "createNoteEditor", "noteRuns", "writtenNote",
    // a phrase dictated through our own server is input without a key (DIKTAT-GOVOR-WEB-LOGIKA)
    "asDictation", "isDictation",
    // what another writer saved enters the sheet by its own way (IP-3; no page may use it before IP-12a, foreign-steps.test.ts)
    "confirmOwnSteps", "foreignPart", "isForeign", "movedNodeIds", "putOwnStepsBack", "readForeignSteps", "receiveForeignSteps", "simultaneousPlugins", "takeBackOwnSteps",
    "unconfirmedAfter",
  // ED-POB-130: appendices
  "APPENDIX_LABEL", "appendixLetter", "captionNumbers", "chaptersWithAppendices",
  // ED-POB-131: index of terms
  "indexEntries", "indexTermAt", "indexTermAttrs", "markIndexTerm", "occurrencesOf", "unmarkIndexTerm",
  // ED-POB-141: groups of pictures
  "canJoinNext", "dragInGroup", "figureAt", "figurePictures", "imageGroupsPlugin", "joinNextImage", "moveInGroup", "setImageGroup", "subLetter", "ungroupImages",
];

describe("editor-core entry @/editor", () => {
  it("exposes exactly the agreed public names", () => {
    expect(Object.keys(entry).sort()).toEqual([...PUBLIC_NAMES].sort());
  });

  it("uses contrasting text on both ends of the marker palette", () => {
    expect(entry.markerInk("#000000")).toBe("#ffffff");
    expect(entry.markerInk("#ffffff")).toBe("#000000");
  });

  it("defines every public name", () => {
    for (const name of PUBLIC_NAMES) expect(entry[name as keyof typeof entry], name).toBeDefined();
  });

  it("keeps the shared marker helpers and the test fixture internal", () => {
    for (const name of ["markerRemoval", "markerToBlock", "recordedEditor", "typeChar", "replays"]) expect(name in entry, name).toBe(false);
  });

  it("ORIG-REGISTAR-WEB: no meta key of a change's mark is public any more", () => {
    for (const name of ["CITATION_FORM_META", "FIND_REPLACE_META", "AI_TRANSFER_META"]) expect(name in entry, name).toBe(false);
  });
});
