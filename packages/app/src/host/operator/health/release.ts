import { healthMessages } from "./messages.hr";
import type { ReleaseData } from "./read";

const t = healthMessages.release;
const stamp = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });

export type ReleaseRow = { readonly id: string; readonly label: string; readonly value: string };
export type ReleaseView = { readonly rows: ReleaseRow[]; readonly empty: boolean };

/** OPR-VER-1: what the server runs now. A fact the server does not report says so, never a blank or a guess. */
export function releaseView(data: ReleaseData): ReleaseView {
  const { tag, commit, builtAt } = data.release;
  const rows: ReleaseRow[] = [
    { id: "tag", label: t.tag, value: tag ?? t.notReported },
    { id: "commit", label: t.commit, value: commit === null ? t.notReported : commit.slice(0, 7) },
    { id: "builtAt", label: t.builtAt, value: builtAt === null ? t.notReported : stamp.format(new Date(builtAt)) },
    { id: "serverVersion", label: t.serverVersion, value: data.serverVersion },
    { id: "apiVersion", label: t.apiVersion, value: data.apiVersion },
  ];
  return { rows, empty: tag === null && commit === null && builtAt === null };
}
