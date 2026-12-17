// @vitest-environment node
import { readFileSync } from "node:fs";
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  EvidenceRecorder, V4_CORE_EXTENSIONS, canonicalToTiptapV4, changeOf,
  createEditorExtensions, createEditorExtensionsV3, createEditorExtensionsV4,
} from "@/editor";
import { revisionZeroDocumentV4 } from "@/domain/document/revision-zero";
import type { JcsJsonValue } from "@/domain/forensics/jcs";
import { replayEvidenceSegmentsV2 } from "@/domain/forensics/evidence-replay-v2";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";

import { CoverCard, coverCardState } from "./CoverCard";
import { CoverDialog } from "./CoverDialog";
import { applyCover, coverDraftOf, coverV4Of, readCover, sheetHasCover } from "./cover-v4";

const context = {
  documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
  evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
};
const zero = revisionZeroDocumentV4();
const draft = (study: string, place: string, date: string) => ({ study, place, date });

/** A headless v4 sheet whose every change is recorded as the evidence path records it. */
function v4Sheet() {
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(zero) });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, 4);
  let at = 0;
  let changes = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    recorder.record(changeOf(all, "editor", at));
    changes += 1;
    at += 1000;
  });
  return { editor, recorder, changes: () => changes };
}

describe("the cover a v4 work keeps", () => {
  it("trims each field, leaves out an empty one and makes no cover of an empty draft", () => {
    expect(coverV4Of(draft(" Izmišljeni studij ", "", "lipanj 2027."))).toEqual({ ok: true, cover: { study: "Izmišljeni studij", date: "lipanj 2027." } });
    expect(coverV4Of(draft(" ", "", "\t"))).toEqual({ ok: true, cover: null });
  });

  it("refuses a field over the format's limit or with a control character", () => {
    expect(coverV4Of(draft("x".repeat(201), "Zagreb", ""))).toEqual({ ok: false });
    expect(coverV4Of(draft("", "Za\u0007greb", ""))).toEqual({ ok: false });
    expect(coverV4Of(draft("x".repeat(200), "Zagreb", "")).ok).toBe(true);
  });

  it("fills the dialog from the kept cover without assuming the student's city", () => {
    expect(coverDraftOf(null)).toMatchObject({ study: "", place: "", date: "" });
    expect(coverDraftOf({ study: "Izmišljeni studij" })).toMatchObject({ study: "Izmišljeni studij", place: "", date: "" });
    expect(coverDraftOf({ place: "Split", date: "studeni 2026." })).toMatchObject({ study: "", place: "Split", date: "studeni 2026." });
  });
});

describe("setting the cover on the sheet", () => {
  it("reopening and saving a blank or partial cover adds no place or extra step", () => {
    const { editor, changes } = v4Sheet();
    expect(applyCover(editor, coverDraftOf(readCover(editor)))).toBe("unchanged");
    expect(applyCover(editor, draft("Izmišljeni studij", "", ""))).toBe("set");
    expect(applyCover(editor, coverDraftOf(readCover(editor)))).toBe("unchanged");
    expect(readCover(editor)).toEqual({ study: "Izmišljeni studij" });
    expect(changes()).toBe(1);
    editor.destroy();
  });

  it("writes coverSet steps the server's replayer takes: set, changed, removed", async () => {
    const { editor, recorder, changes } = v4Sheet();
    expect(readCover(editor)).toBeNull();
    expect(applyCover(editor, draft("Izmišljeni studij", "Zagreb", ""))).toBe("set");
    expect(readCover(editor)).toEqual({ study: "Izmišljeni studij", place: "Zagreb" });
    // The same cover again changes nothing and is not a step.
    expect(applyCover(editor, draft(" Izmišljeni studij", "Zagreb ", ""))).toBe("unchanged");
    expect(applyCover(editor, draft("Izmišljeni studij", "Zagreb", "lipanj 2027."))).toBe("set");
    expect(applyCover(editor, draft("", "", ""))).toBe("set");
    expect(readCover(editor)).toBeNull();
    // A refused draft sets nothing.
    expect(applyCover(editor, draft("x".repeat(201), "", ""))).toBe("invalid");
    expect(changes()).toBe(3);

    recorder.close();
    const built = (await recorder.takeSegment(context))!;
    expect(built.segment.events.flatMap((event) => event.steps)).toMatchObject([
      { stepType: "coverSet", cover: { study: "Izmišljeni studij", place: "Zagreb" } },
      { stepType: "coverSet", cover: { study: "Izmišljeni studij", place: "Zagreb", date: "lipanj 2027." }, removedSha256: expect.any(String) },
      { stepType: "coverSet", removedSha256: expect.any(String) },
    ]);
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(4));
    expect(replayed).toMatchObject({ ok: true, canonicalDocument: new TextDecoder().decode(built.document) });
    editor.destroy();
  });

  it("sets nothing while the sheet cannot be edited", () => {
    const { editor, changes } = v4Sheet();
    editor.setEditable(false);
    expect(applyCover(editor, draft("Izmišljeni studij", "", ""))).toBe("unavailable");
    expect(changes()).toBe(0);
    expect(readCover(editor)).toBeNull();
    editor.destroy();
  });

  it("has no cover on a v1 or v3 sheet and sets none there", () => {
    const v3 = new Editor({ element: null, extensions: createEditorExtensionsV3(), content: { type: "doc", content: [{ type: "paragraph" }] } });
    const v1 = new Editor({ element: null, extensions: createEditorExtensions(), content: { type: "doc", content: [{ type: "paragraph" }] } });
    for (const editor of [v1, v3]) {
      let steps = 0;
      editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) steps += 1; });
      expect(sheetHasCover(editor)).toBe(false);
      expect(applyCover(editor, draft("Izmišljeni studij", "Zagreb", ""))).toBe("unavailable");
      expect(readCover(editor)).toBeNull();
      expect(steps).toBe(0);
      editor.destroy();
    }
  });
});

describe("the cover card", () => {
  it("waits for the sheet, then offers the dialog only on an editable v4 sheet", () => {
    const sheet = (hasCover: boolean, editable = true) => ({ hasCover, editable });
    expect(coverCardState({ schemaVersion: 4, sheet: null, readOnly: false })).toBe("loading");
    expect(coverCardState({ schemaVersion: 4, sheet: sheet(true), readOnly: false })).toBe("open");
    expect(coverCardState({ schemaVersion: 3, sheet: sheet(false), readOnly: false })).toBe("older");
    expect(coverCardState({ schemaVersion: undefined, sheet: sheet(false), readOnly: false })).toBe("older");
    // A v4 answer on a sheet built without the cover is still no place to keep one.
    expect(coverCardState({ schemaVersion: 4, sheet: sheet(false), readOnly: false })).toBe("older");
    expect(coverCardState({ schemaVersion: 4, sheet: sheet(true), readOnly: true })).toBe("readOnly");
    expect(coverCardState({ schemaVersion: 4, sheet: sheet(true, false), readOnly: false })).toBe("readOnly");
  });

  it("shows loading, not an empty cover, while the sheet opens", () => {
    const html = renderToStaticMarkup(<CoverCard state="loading" cover={null} onEdit={() => {}} />);
    expect(html).toContain('role="status"');
    expect(html).not.toContain("još nisu upisani");
    expect(html).not.toContain("<button");
  });

  it("says why an older work keeps no cover and leaves the button off", () => {
    const html = renderToStaticMarkup(<CoverCard state="older" cover={null} onEdit={() => {}} />);
    expect(html).toContain("starijem obliku dokumenta");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Podaci za naslovnicu/u);
  });

  it("shows the kept cover, the current month for no date, and an open button", () => {
    const html = renderToStaticMarkup(<CoverCard state="open" cover={{ study: "Izmišljeni studij", place: "Zagreb" }} onEdit={() => {}} />);
    expect(html).toContain("Izmišljeni studij");
    expect(html).toContain("tekući mjesec");
    expect(html).not.toMatch(/<button[^>]*disabled/u);
    expect(renderToStaticMarkup(<CoverCard state="open" cover={null} onEdit={() => {}} />)).toContain("još nisu upisani");
  });

  it("asks in the dialog only for what the work keeps", () => {
    const html = renderToStaticMarkup(<CoverDialog value={coverDraftOf({ study: "Izmišljeni studij" })} rules={[]} onApply={() => true} onClose={() => {}} />);
    expect(html).toContain('value="Izmišljeni studij"');
    expect(html).toContain("Spremi</button>");
    expect(html).toContain("Odustani</button>");
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("Ime i prezime");
    expect(html).toContain('maxLength="50"');
  });

  it("is mounted in the work panel of the student editor with the confirmed schema version", () => {
    const source = readFileSync(new URL("../EditorPageWork.tsx", import.meta.url), "utf8");
    const work = source.slice(source.indexOf("renderWork={"), source.indexOf("</EditorPanelLayout>"));
    expect(work).toContain("<CoverCardMount editor={editor} schemaVersion={schemaVersion} readOnly={submitted || signedOut} />");
  });
});
