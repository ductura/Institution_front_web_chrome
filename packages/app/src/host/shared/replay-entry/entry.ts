import { isTab, reviewPath, TAB_PARAM, type TabId } from "../work-review/tabs";

// A replay may open from several surfaces. Rebuild the return path from the
// current authorised work and fixed routes, never from a supplied URL.
export type ReplayOrigin = "work" | "summary" | "review" | "comparison" | "studio" | "history" | "mentor" | "submission" | "receipt" | "submitted";
export type SentenceTarget = { kind: "sentence"; id: string; from: number; to: number; revision: number };
export type ReplayTarget =
  | SentenceTarget
  | { kind: "session"; at: string }
  | { kind: "place"; at: string }
  | { kind: "step"; index: number }
  | { kind: "revision"; revision: number }
  | { kind: "paragraph"; id: string };

export type ReplayEntry = { from: ReplayOrigin; target: ReplayTarget | null; backHref: string };

function single(params: URLSearchParams, key: string): string | null {
  const values = params.getAll(key);
  return values.length === 1 ? values[0] ?? null : null;
}

const isMinute = (value: string): boolean => /^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

function readTarget(params: URLSearchParams): ReplayTarget | null {
  const keys = ["sesija", "mjesto", "promjena", "odlomak", "verzija", "recenica"].filter((key) => params.has(key));
  const key = keys[0];
  if (!key || keys.length !== 1) return null;
  const value = single(params, key);
  if (!value) return null;
  if (key === "recenica") {
    const match = /^([a-zA-Z0-9_:.-]{1,160})\/(0|[1-9]\d{0,8})\/([1-9]\d{0,8})$/.exec(value);
    const pin = single(params, "predano");
    if (!match || !pin || !/^[1-9]\d{0,14}$/.test(pin) || Number(match[2]) >= Number(match[3])) return null;
    return { kind: "sentence", id: match[1]!, from: Number(match[2]), to: Number(match[3]), revision: Number(pin) };
  }
  if (key === "verzija") {
    const revision = Number(value);
    return single(params, "iz") === "history" && /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(revision)
      ? { kind: "revision", revision } : null;
  }
  if (key === "odlomak") return /^[a-zA-Z0-9_:.-]{1,160}$/.test(value) ? { kind: "paragraph", id: value } : null;
  if (key === "promjena") return /^(0|[1-9]\d{0,8})$/.test(value) ? { kind: "step", index: Number(value) } : null;
  if (!isMinute(value)) return null;
  return { kind: key === "sesija" ? "session" : "place", at: value };
}

export function replayLink(replayHref: string, from: ReplayOrigin, target?: ReplayTarget, reviewTab?: TabId): string {
  if (target?.kind === "sentence") {
    const link = sentenceLink(replayHref, target.id, target.from, target.to, target.revision);
    if (!link) throw new Error("Invalid submitted sentence");
    return link;
  }
  const params = new URLSearchParams();
  if (from !== "work") params.set("iz", from);
  if (from === "review" && reviewTab) params.set(TAB_PARAM, reviewTab);
  if (target?.kind === "session") params.set("sesija", target.at);
  if (target?.kind === "place") params.set("mjesto", target.at);
  if (target?.kind === "step") params.set("promjena", String(target.index));
  if (target?.kind === "revision") params.set("verzija", String(target.revision));
  if (target?.kind === "paragraph") params.set("odlomak", target.id);
  if (target && !readTarget(params)) return replayLink(replayHref, from, undefined, reviewTab);
  const query = params.toString();
  return query ? `${replayHref}?${query}` : replayHref;
}

/** One session of the process summary. The replay's own sessions are openings of the work, so the link names the first change
 * of the session, and the minute the session began travels with it only to choose it again on return. */
export function sessionLink(replayHref: string, from: ReplayOrigin, at: string, firstChange: number): string {
  return replayLink(replayHref, from, { kind: "step", index: firstChange }) + "&odsesije=" + encodeURIComponent(at);
}

/** WorkHistoryHost receives a local path, optionally carrying the history return
 * hint. Never strip a submission pin or turn another target into a live read. */
export function historyReplayLink(replayHref: string, revision: number): string | null {
  if (!Number.isSafeInteger(revision) || revision < 1 || !/^\/(?!\/)[^?#\\]+(?:\?iz=history)?$/.test(replayHref)) return null;
  return replayLink(replayHref.split("?")[0]!, "history", { kind: "revision", revision });
}

/** A thread is only a return hint. The host still checks current placement and document.
 * Only opaque ids travel with the link, never a quote, the author's name or a draft. */
const opaqueId = /^[a-zA-Z0-9_:.-]{1,160}$/;

export function commentReplayLink(replayHref: string, paragraph: string, thread: string): string | null {
  if (!opaqueId.test(thread) || !opaqueId.test(paragraph)) return null;
  return replayLink(replayHref, "work", { kind: "paragraph", id: paragraph }) + "&nit=" + encodeURIComponent(thread);
}

export function commentReturn(search: string): { paragraph: string; thread: string } | null {
  const params = new URLSearchParams(search);
  const target = readTarget(params);
  const thread = single(params, "nit");
  return !params.has("iz") && !params.has("studio") && !params.has("usporedi") && !params.has("povijest")
    && target?.kind === "paragraph" && thread && opaqueId.test(thread) ? { paragraph: target.id, thread } : null;
}

/** Never carry a quote or a name, and never fall back to an unpinned link. */
export function sentenceLink(path: string, id: string, from: number, to: number, revision: number): string | null {
  if (!opaqueId.test(id) || !/^\/(?!\/)[^?#\\]+$/.test(path)) return null;
  const href = pinReplay(path + "?recenica=" + encodeURIComponent([id, from, to].join("/")), revision);
  return sentenceReturn(href.slice(path.length)) ? href : null;
}

export function sentenceReturn(search: string): SentenceTarget | null {
  const target = readTarget(new URLSearchParams(search));
  return target?.kind === "sentence" ? target : null;
}

/** A revision can only narrow a read. The receipt reader verifies it again. */
export function pinReplay(href: string, revision?: number): string {
  if (revision === undefined) return href;
  return href + (href.includes("?") ? "&" : "?") + "predano=" + encodeURIComponent(String(revision));
}

export function comparisonFrom(search: string): number | null {
  const value = single(new URLSearchParams(search), "ranija");
  return value && /^[1-9]\d{0,14}$/.test(value) ? Number(value) : null;
}

export function replayEntry(search: string, workHref: string, role: "student" | "teacher"): ReplayEntry {
  const params = new URLSearchParams(search);
  const target = readTarget(params);
  if (target?.kind === "sentence") {
    // The teacher's default work page is the mentor view, which cannot show a sentence selection.
    const back = sentenceLink(workHref, target.id, target.from, target.to, target.revision);
    const backHref = back && role === "teacher" ? back + "&prikaz=predano" : back ?? workHref;
    return { from: "work", target, backHref };
  }
  const from = single(params, "iz");
  const left = single(params, "odsesije");
  const chosen = target?.kind === "session" ? target.at : target?.kind === "step" && left !== null && isMinute(left) ? left : null;
  const session = chosen === null ? "" : `?sesija=${encodeURIComponent(chosen)}#odabrana-sesija`;
  if (role === "teacher") {
    const strip = (path: string) => target?.kind === "session"
      ? path + (path.includes("?") ? "&" : "?") + "sesija=" + encodeURIComponent(target.at) + "#traka-sesije" : path;
    if (from === null && !params.has("iz") && target?.kind === "session") return { from: "work", target, backHref: strip(workHref) };
    if (from === "submitted") return { from, target, backHref: workHref + session };
    if (from === "review") {
      const tab = single(params, TAB_PARAM);
      if (target?.kind !== "place" && isTab(tab)) return { from, target, backHref: strip(reviewPath(workHref, tab)) };
      const place = target?.kind === "place" ? `&mjesto=${encodeURIComponent(target.at)}` : "";
      return { from, target, backHref: `${workHref}/pregled?kartica=reprodukcija${place}` };
    }
    if (from === "summary") return { from, target, backHref: `${workHref}/sazetak${session}` };
    if (from === "comparison") {
      const earlier = comparisonFrom(search);
      return { from, target, backHref: workHref + "/usporedba" + (earlier === null ? "" : "?ranija=" + earlier) };
    }
    if (from === "studio") {
      const anchor = target?.kind === "paragraph" ? `&odlomak=${encodeURIComponent(target.id)}` : "";
      return { from, target, backHref: `${workHref}?studio=1${anchor}` };
    }
  } else {
    if (from === "receipt") return { from, target, backHref: `${workHref}/predaja/potvrda${session}` };
    if (from === "submission") return { from, target, backHref: `${workHref}/predaja/pregled` };
    if (from === "history") return { from, target, backHref: `${workHref}?povijest=1` };
    if (from === "mentor") return { from, target, backHref: `${workHref}?usporedi=1` };
  }
  const note = commentReturn(search);
  const backHref = note ? `${workHref}?odlomak=${encodeURIComponent(note.paragraph)}&nit=${encodeURIComponent(note.thread)}` : workHref;
  return { from: "work", target, backHref };
}

/** Summary times have minute precision. A place can select a containing session,
 * never an invented event. Ambiguous or missing times do not move the playhead. */
export function sessionForTarget(
  target: ReplayTarget | null,
  spans: readonly { number: number; startedAt: string; endedAt: string }[],
): number | null {
  if (!target || (target.kind !== "session" && target.kind !== "place")) return null;
  const at = Date.parse(target.at);
  const matches = spans.filter((s) => target.kind === "session" ? Date.parse(s.startedAt) === at
    : Date.parse(s.startedAt) <= at && at <= Date.parse(s.endedAt));
  return matches.length === 1 ? matches[0]!.number : null;
}
