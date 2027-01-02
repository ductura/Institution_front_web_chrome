import { configDefaults, defineConfig } from "vitest/config";
import { copiedFrontAliases } from "../../src/components/vitest.alias.ts";
import { CONTRACT_DATA_INLINE, contractData } from "../../scripts/vitest-contract-data.ts";

const include = ["src/**/*.test.{ts,tsx}", "test-fakes/**/*.test.ts", "e2e/reference-report/**/*.test.ts"];

// WEB-TEST-BRZINA: vmForks builds the jsdom/node environment once per worker
// instead of once per file (environment setup was ~45 % of the run). These
// files fail in a VM context even when run alone (non-configurable
// `location` for vi.stubGlobal, no crypto.subtle, cross-realm instanceof and
// plain-object checks), so they keep the default forks pool and run exactly
// as before. Every file matches exactly one project.
const forksOnly = [
  // PL-E03: the projection checks the prototype of the cloned footnote.
  "src/host/editor/chapter-length/work-total.dom.test.ts",
  "src/host/editor/image/image-host.test.tsx",
  // SL-1: the dialog hashes the picture with WebCrypto.
  "src/host/editor/image/image-space.dom.test.ts",
  "src/host/addresses.test.ts",
  "src/host/institution/thesis-overview/thesis-overview.dom.test.ts",
  "src/host/editor/bibliography/student/SheetLiterature.test.ts",
  "src/host/editor/bibliography/student/footnote-list.test.ts",
  // The document check wants realm-local plain objects.
  "src/host/editor/bibliography/record-to-work.dom.test.ts",
  "src/host/editor/code-block/code-commands.test.ts",
  // OS-2: the recorder of the fixture needs the realm of its steps.
  "src/host/gap-times.dom.test.ts",
  // The projection back from the sheet checks realm-local plain objects.
  "src/host/shared/work-paper/SheetBlock.layout.dom.test.ts",
  "src/host/editor/citation-styles/shared-examples.test.ts",
  "src/host/editor/comments/CommentsHost.dom.test.ts",
  "src/host/editor/comments/alongside.dom.test.ts",
  "src/host/editor/comments/ed42.dom.test.ts",
  "src/host/editor/comments/kinds-note.dom.test.ts",
  "src/host/editor/comments/suggestion-host.dom.test.ts",
  "src/host/editor/comments/suggestion-acceptance.test.ts",
  "src/host/editor/comments/suggestions.dom.test.ts",
  "src/host/editor/evidence-protocol.test.ts",
  // The Studio reader uses WebCrypto and the document projection checks realm-local plain objects.
  "src/host/editor/import/StudioImport.dom.test.ts",
  "src/host/editor/import/import-evidence.test.ts",
  "src/host/editor/import/studio-flow.test.ts",
  "src/host/editor/import/studio-insert.test.ts",
  "src/host/editor/import/studio-package.test.ts",
  "src/host/editor/import/studio-resume.test.ts",
  "src/host/editor/import/StudioReopen.dom.test.ts",
  // The recorder and the document check want realm-local plain objects.
  "src/host/editor/import/word-citations.test.ts",
  // The document check wants realm-local plain objects; structuredClone of a mark with attributes gives foreign ones.
  "src/host/editor/ogl-naredbe-a/letter-spacing.dom.test.ts",
  // The document check wants realm-local plain objects (the saved layout of a paragraph).
  "src/host/editor/ogl-naredbe-a/paragraph-layout.dom.test.ts",
  "src/host/editor/paste-source/PasteSource.dom.test.ts",
  "src/host/editor/paste-source/paste-source.test.ts",
  "src/host/editor/readonly/ReadOnlySheetText.dom.test.ts",
  // The recorder and the document check want realm-local plain objects.
  "src/host/editor/ring/ring-tools.dom.test.ts",
  "src/host/editor/sheet-export/SheetExport.dom.test.ts",
  "src/host/editor/sheet-import/SheetImport.dom.test.ts",
  "src/host/editor/sheet-import/plan.test.ts",
  "src/host/editor/sheet/SheetPage.test.ts",
  "src/host/editor/source-notebook/notebook.test.ts",
  // The recorder and the document check want realm-local plain objects.
  "src/host/editor/sources-mention/footnote-citations.test.ts",
  // The recorder of the inserted table checks realm-local plain objects.
  "src/host/editor/sources-mention/literature-matrix.dom.test.tsx",
  "src/host/editor/sources-mention/mention-model.test.ts",
  "src/host/editor/stem/latex-export-menu.test.ts",
  // The document check wants realm-local plain objects; structuredClone of a table's merges gives foreign ones in a VM context.
  "src/host/editor/table/edit-table.dom.test.ts",
  "src/host/public/studomat-entry/studomat-entry.dom.test.ts",
  // The sheet's blocks go through the same plain-object document check.
  "src/host/editor/export/field-readers.test.ts",
  "src/host/editor/export/music-readers.test.ts",
  "src/host/editor/export/horizontal-rule-readers.test.ts",
  "src/host/shared/work-paper/paper-formula-numbers.test.ts",
  "src/host/slides/editor/SlideEditor.test.ts",
  "src/host/slides/editor/editor-model.test.ts",
  "src/host/slides/sync/slides-saver.test.ts",
  "src/host/student/document-history/restore/evidence-path.test.ts",
  "src/host/student/submission/SubmittedWork.dom.test.ts",
  "src/host/student/submission/declaration/step-ports.test.ts",
  "src/host/teacher/mentorships/work-messages.dom.test.ts",
  "src/host/teacher/n06/SubmissionRounds.dom.test.ts",
  "src/host/teacher/n09/Display.dom.test.ts",
  "src/host/teacher/n09/PracticeCitations.dom.test.ts",
  "src/host/teacher/n09/ReceiptFacts.dom.test.ts",
  "src/host/teacher/n09/ReplayBeginning.dom.test.ts",
  "src/host/teacher/n09/ReplayEdges.dom.test.ts",
  "src/host/teacher/n09/record-state.dom.test.ts",
  "src/host/teacher/n09/drawing-versions.dom.test.ts",
  "src/host/teacher/n09/ReplayKeys.dom.test.ts",
  "src/host/teacher/n09/ReplayLanes.dom.test.ts",
  "src/host/teacher/n09/ReplayMarks.dom.test.ts",
  "src/host/teacher/n09/ReplayPage.v3.test.ts",
  "src/host/teacher/n09/ReplaySearch.dom.test.ts",
  "src/host/teacher/n09/ReplayPage.v4.dom.test.ts",
  "src/host/teacher/n09/made/SourceHistory.dom.test.ts",
  "src/host/teacher/submissions/v4-view/basic-references-v5.test.ts",
  "src/host/teacher/n09/ReplayPage.review.dom.test.ts",
  // Tables, footnotes and formulas go through the same plain-object document check.
  "src/host/teacher/n09/chapter-differences.test.ts",
  "src/host/teacher/n09/paragraph-moments.test.ts",
  "src/host/teacher/n09/FormulaChange.test.ts",
  "src/host/teacher/n09/golden-records.test.ts",
  "src/host/teacher/n09/table-moves.test.ts",
  "src/host/teacher/n09/event-facts.test.ts",
  "src/host/teacher/n09/CompareControls.test.ts",
  "src/host/teacher/n09/ReplaySessions.dom.test.ts",
  "src/host/teacher/submissions/SubmittedReplay.dom.test.ts",
  "src/host/teacher/n09/fates.dom.test.ts",
  // The recorder of a work with sources checks realm-local plain objects.
  "src/host/teacher/n09/shown-record.test.ts",
  "src/host/teacher/work-overview/paste-story.test.ts",
  "src/host/teacher/n09/ReplayWindow.dom.test.ts",
  // Step comparison exercises the real V4 recorder and WebCrypto.
  "src/host/teacher/n09/StepComparison.dom.test.ts",
  "src/host/teacher/review/event-log/event-log.dom.test.ts",
  "src/host/teacher/review/event-log/blank-line.test.ts",
  "src/host/teacher/work/review/export.dom.test.ts",
  // These passed in a VM context on Node 26 but not on Node 22 (CI): they load
  // the spell checker, which used hunspell-asm with nanoid through the CommonJS
  // shim packages/id-compat ("SyntaxError: Cannot use import statement outside
  // a module" at id-compat/index.js). LEKTA-PRAVOPIS-PREBACI replaced it with
  // the pure JS checker and removed the shim; the list is kept as it was and
  // is to be shortened in its own change, once each test is shown to pass.
  "src/host/editor/footnote/sheet-schema.test.ts",
  "src/host/editor/page-format/page-format-mount.test.ts",
  "src/host/editor/reading-settings/reading-settings-mount.test.ts",
  "src/host/editor/spelling/active-spelling.test.ts",
  "src/host/editor/spelling/spelling-dictionary.test.ts",
  "src/host/editor/spelling/spelling-host.test.ts",
  "src/host/editor/toolbar/student-toolbar-ed31.test.ts",
  "src/host/editor/toolbar/student-toolbar.test.ts",
  "src/host/student/WorkEditorPage.bibliography.test.ts",
  "src/host/student/WorkEditorPage.mount.test.ts",
  "src/host/student/WorkEditorPage.noticeFirst.test.ts",
  "src/host/student/WorkEditorPage.offline.test.ts",
  "src/host/student/WorkEditorPage.practice.test.ts",
  "src/host/student/WorkEditorPage.submitted.test.ts",
];

// Unit tests of the host's pure parts; the pages run in e2e/ on next start.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  plugins: [contractData()],
  resolve: { alias: copiedFrontAliases },
  test: {
    server: { deps: { inline: CONTRACT_DATA_INLINE } },
    setupFiles: ["./vitest.katex.ts"],
    projects: [
      {
        extends: true,
        test: {
          name: "vm",
          include,
          exclude: [...configDefaults.exclude, ...forksOnly],
          pool: "vmForks",
          vmMemoryLimit: 0.1,
        },
      },
      {
        extends: true,
        test: { name: "forks", include: forksOnly, pool: "forks" },
      },
    ],
  },
});
