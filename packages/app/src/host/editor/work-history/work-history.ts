// ED-16 (NF2-P14): the pure rules of "Povijest i usporedba". A submission is named by its place
// among the submissions ("Predaja 2"), any other saved version by the student's own name of the point
// when it has one ("Prije preslagivanja Analize"), otherwise by its revision ("Verzija 14").
// When the server holds older versions than the page lists, the place is unknown, so a submission
// is named by its revision too.
import { HIDDEN_TIME } from "../../../../../../src/client/hidden-time";
import { DEFAULT_REGION, type Region } from "../../settings/region/region";
import { orderVersions, type Version } from "../../student/time-machine/model";
import { workHistoryHr as t } from "./messages.hr";

export type HistoryRow = { readonly kind: Version["kind"]; readonly revision: number; readonly name: string; readonly day: string; readonly restoredFrom?: number };
/** A listed version; `name` is the point's own name, which the shared model does not carry. */
export type NamedVersion = Omit<Version, "savedMinute"> & { readonly savedMinute: string | null; readonly name?: string };

/** The rows of the list, newest first. */
export function historyRows(versions: readonly NamedVersion[], more = false, region: Region = DEFAULT_REGION): readonly HistoryRow[] {
  const ordered = orderVersions(versions);
  const own = new Map(versions.map((v) => [v.revision, v.name] as const));
  const submissions = ordered.filter((v) => v.kind === "submission").map((v) => v.revision).reverse();
  return ordered.map((v) => {
    const given = v.kind === "checkpoint" ? own.get(v.revision) : undefined;
    return {
      kind: v.kind,
      revision: v.revision,
      name: given !== undefined && given.length > 0 ? given
        : v.kind === "submission" && !more ? t.submission(submissions.indexOf(v.revision) + 1) : t.checkpoint(v.revision),
      day: v.savedMinute === null ? HIDDEN_TIME : t.day(v.savedMinute, region),
      ...(v.kind === "checkpoint" && v.restoredFromRevision !== undefined ? { restoredFrom: v.restoredFromRevision } : {}),
    };
  });
}
