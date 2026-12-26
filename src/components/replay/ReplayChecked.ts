import { createElement as h } from "react";

import { messagesHr } from "@/lib/i18n/messages.hr";
import { fill } from "./replay-view";

/** How many hundredths of the record's segments are checked. It says how far the reading is, nothing of the work or its writer. */
export type ReplayChecking = { readonly percent: number };

export const checkingOf = (done: number, total: number): ReplayChecking =>
  ({ percent: total > 0 ? Math.min(100, Math.max(0, Math.floor((done / total) * 100))) : 0 });

/** The share of the record that is checked, while the replay is not here yet. A progress bar, so it is read when asked for and never announced at every step. */
export function ReplayChecked({ percent }: ReplayChecking) {
  const words = fill(messagesHr.replay.checked, { percent });
  return h("p", { className: "meta", "data-replay-checked": percent },
    h("progress", { max: 100, value: percent, "aria-label": messagesHr.replay.checkedLabel }), " ", h("span", { "aria-hidden": true }, words));
}
