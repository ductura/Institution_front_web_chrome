// editor-core (DAN-927): the only entry into src/editor for the rest of Ductus.
// Test helpers (*.fixture.ts) and tests stay out. block-marker and text-block
// both define markerRemoval and markerToBlock; those stay internal.
export * from "./arrow-collapse";
export { LongChapterWindow } from "./long-chapter-window";
export { blockMarkerRule } from "./block-marker";
export * from "./bullet-item";
export * from "./capture";
export { writtenSteps } from "./capture-rewrite";
export * from "./appendix-numbers";
export * from "./index-terms";
export * from "./image-groups";
export * from "./chapter-numbers";
export * from "./citation";
export * from "./comment-anchor";
export * from "./field-text";
export * from "./note-editor";
export * from "./find-replace";
export * from "./foreign-steps";
export * from "./history";
export {
  type NodeIdMinter, REMOVAL_MEMORY, createNodeIdentityPlugin, insertStoredParagraph, isStoredLoad,
  mintMissingIds, movedNodeIds, nodeIdFixesOf, repeatedNodeIds,
  replaceWithStoredDocument, replaceWithStoredDocumentV3, replaceWithStoredDocumentV4,
  withoutNodeIds,
} from "./identity";
export * from "./interop";
export * from "./interop-v2";
export * from "./interop-v3";
export * from "./interop-v4";
export * from "./extensions-v4";
export { markerInk } from "./marker-ink";
export * from "./extensions-v5";
export { FOOTNOTE, CROSS_REFERENCE, CitationV3, Footnote, CrossReference } from "./atoms-v3";
export * from "./outline";
export * from "./quote";
export * from "./schema";
export * from "./source";
export * from "./storable-input";
export * from "./storable-text";
export { textBlockBackspace, textBlockEnter } from "./text-block";
