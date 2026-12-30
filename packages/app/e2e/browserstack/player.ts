import { installPopupTouch } from "./popup-touch";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { buildRecordV4, V4_START_JCS, type V4Edit } from "@/client/replay-record/replay-record-v4.fixture";
import { attachmentId, attachmentSha256 } from "./attachment";
import { N09Player } from "../../src/host/teacher/n09/ReplayPage";
const append = (value: string): V4Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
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
  const plans = dates.flatMap(({ number }) => {
    const sentence = "U vrtu smo brojili stabla i pratili rast biljaka.";
    return Array.from({ length: 8 }, (_, i) => Array.from(`${number > 1 || i ? " " : ""}Obilazak ${number}: ${sentence}`.match(/.{1,3}/gu)!, append));
  });
  // Entering the fourth session must reveal the rich blocks written in the third.
  const id = (n: number) => "cccccccc-cccc-4ccc-8ccc-" + String(n).padStart(12, "0");
  plans[23]!.push(
    s => s.tr.addMark(1, 9, s.schema.marks.underline!.create()),
    s => s.tr.insert(0, s.schema.nodes.table!.create({
      nodeId: id(1), rows: [["Vrsta", "Broj"], ["Javor", "12"]], header: true, stripes: true, landscape: false,
    })),
    s => s.tr.insert(0, s.schema.nodes.formula!.create({ nodeId: id(2), tex: "x^{2}" })),
    s => s.tr.insert(0, s.schema.nodes.image!.create({
      nodeId: id(3), attachmentId, attachmentSha256, widthPercent: 60, align: "center", landscape: false, title: "Ogledni prikaz",
    })),
  );
  const record = await buildRecordV4(plans);
  const player = await buildReplayPlayer({
    startDocument: V4_START_JCS, segments: record.segments, head: record.head, resumeDocuments: {},
  }, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error("Invalid synthetic record");
  const root = createRoot(document.getElementById("app")!);
  // A failed fixture must stop before the driver can accept the next step.
  installPopupTouch(window, reason => {
    document.body.dataset.error = reason;
    queueMicrotask(() => root.unmount());
  });
  root.render(createElement(N09Player, {
    player, sample: true, sessions: dates, target: { kind: "step", index: 1 },
  }));
}
void mount().catch(() => { document.body.dataset.error = "fixture"; });
