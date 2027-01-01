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

/** One page of the server's list, or several read one after another; `more`: the server holds older ones. */
export type VersionPages = { readonly versions: readonly Version[]; readonly more: boolean };

const revisions = (pages: VersionPages) => pages.versions.map((v) => v.revision);

/** The list with the page of versions older than its last one. */
export const withOlder = (list: VersionPages, older: VersionPages): VersionPages =>
  ({ versions: [...list.versions, ...older.versions], more: older.more });

/** The first page read again, over a list that may already hold older pages: those stay, unless versions could be missing in between. */
export function refreshed(list: VersionPages, first: VersionPages): VersionPages {
  if (!first.more || first.versions.length === 0) return first;
  const last = Math.min(...revisions(first));
  const kept = list.versions.filter((v) => v.revision < last);
  return kept.length === 0 || last > Math.max(...revisions(list)) ? first : { versions: [...first.versions, ...kept], more: list.more };
}

/** A moment as `<input type="datetime-local">` writes it, on the person's clock: "2026-11-04T11:21". */
const onClock = (instant: string, region: Region): string => new Intl.DateTimeFormat("sv-SE", {
  timeZone: region.timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
}).format(new Date(instant)).replace(" ", "T");

/**
 * R-65: the newest listed version that already stood at `at`. The list is read newest first, so while older
 * pages are unread a moment before all of the listed versions is not one without a version.
 */
export function versionAt(versions: readonly NamedVersion[], more: boolean, at: string, region: Region = DEFAULT_REGION): number | "older" | "none" {
  const found = orderVersions(versions).find((v) => v.savedMinute !== null && onClock(v.savedMinute, region) <= at);
  return found !== undefined ? found.revision : more ? "older" : "none";
}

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
