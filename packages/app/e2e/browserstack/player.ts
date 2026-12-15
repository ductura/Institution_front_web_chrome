import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";
import { N09Player } from "../../src/host/teacher/n09/ReplayPage";
const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
import "@ductura/ui/fonts.css";
import "@ductura/ui/tokens.css";
import "@ductura/ui/reading-font.css";
import "../../src/host/settings/display/appearance-settings.css";

// Same player as in the app. Four synthetic sessions keep the playhead moving
// for long enough to make two round trips to the device.
async function mount() {
  const dates = [1, 2, 3, 4].map(day => ({
    number: day, firstIndex: (day - 1) * 8, lastIndex: day * 8 - 1,
    startedAt: new Date(Date.UTC(2026, 9, day, 8)).toISOString(),
    endedAt: new Date(Date.UTC(2026, 9, day, 9)).toISOString(),
  }));
  const record = await buildRecordV3(dates.flatMap(({ number }) => {
    const sentence = "U vrtu smo brojili stabla i pratili rast biljaka. ";
    return Array.from({ length: 8 }, () => Array.from(`Obilazak ${number}. ${sentence}`.match(/.{1,3}/gu)!, append));
  }));
  const player = await buildReplayPlayer({
    startDocument: V3_START_JCS, segments: record.segments, head: record.head, resumeDocuments: {},
  }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error("Invalid synthetic record");
  createRoot(document.getElementById("app")!).render(createElement(N09Player, {
    player, sessions: dates, target: { kind: "step", index: 1 },
  }));
}
void mount().catch(() => { document.body.dataset.error = "fixture"; });
