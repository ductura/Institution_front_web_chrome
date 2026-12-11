import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV3, citeAndFootnote, typeAt, V3_START_JCS } from "@/client/replay-record/replay-record-v3.fixture";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { N09Player } from "./ReplayPage";
import { n09Messages as m } from "./messages.hr";

/**
 * INT-23: the teacher's player over a work of document v3 (synthetic record:
 * invented source, filler text). Before, a v3 work with a citation or a
 * footnote gave only "unavailable" and no controls.
 */

vi.mock("@/client/replay", async (original) => ({
  ...(await original<typeof import("@/client/replay")>()),
  loadReplay: vi.fn(() => new Promise(() => {})),
}));

const text = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("N09Player over a work of document v3 (INT-23)", () => {
  it("shows the controls and the final text with its citation and footnote", async () => {
    const r = await buildRecordV3([[citeAndFootnote, typeAt(3, " Izmišljena rečenica.")]]);
    const player = await buildReplayPlayer(
      { startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
    if (!player.ok) throw new Error(player.reason);
    const markup = renderToStaticMarkup(h(N09Player, { player }));
    const shown = text(markup);
    expect(shown).not.toContain(messagesHr.replay.unavailable);
    // The play button is a symbol named by its aria-label (ED-REPRODUKCIJA-VIDEO C, the prototype's round button).
    expect(markup).toContain(`aria-label="${m.play}"`);
    expect(shown).toContain(m.next);
    expect(shown).toContain("[Izmišljenić 2021, 7]");
    // ED-REPRODUKCIJA-RED: the footnote is a raised number in the text and its words stand at the foot of the sheet.
    expect(markup).toMatch(/<sup[^>]*>1<\/sup>/);
    expect(shown).toContain("1 Izmišljena bilješka.");
    expect(shown).not.toContain("[fusnota:");
    expect(shown).toContain("Izmišljena rečenica.");
  });
});
