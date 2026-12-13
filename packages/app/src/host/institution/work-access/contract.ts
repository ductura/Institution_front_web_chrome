// "Trag pristupa" (NF-A-TRAG-PRISTUPA-WEB): who opened which work of the institution, and when. One read, from the
// contract extract (src/client/migration-contracts.generated.json):
//   institution.work-access.get ?documentId&personId&since&until&page -> 200 { entries (max 50), page, pageSize: 50, nextPage }
// The answer has no text of a work, no total of visits, no duration and no count about a person (D-274 MQ10, PRODUCT §5
// rules 1-4), and the page adds none: it shows rows and whether a next page exists. Only the institution's confirmed
// administrator reads it (403 for anyone else); a work or person of another institution is the same 404 as an unknown one.
import type { ApiResult, Input } from "../../../../../../src/client/api";

export const OPERATION = "institution.work-access.get";
type Operation = typeof OPERATION;

export type TrailPage = Extract<ApiResult<Operation>, { ok: true }>["body"];
export type TrailEntry = TrailPage["entries"][number];
export type ReaderRole = TrailEntry["readerRole"];
export type Surface = TrailEntry["surface"];
export type PersonName = { readonly givenName: string; readonly familyName: string } | null;

/** The one call the page makes; createApi() is one, a test passes an in-memory server. */
export type TrailCall = (id: Operation, input: Input<Operation>) => Promise<ApiResult<Operation>>;
export type TrailQuery = NonNullable<Input<Operation>["query"]>;

/** Why no rows are shown; each has its own text on the page, never a raw server code. */
export type TrailRefusal = "signedOut" | "denied" | "notFound" | "invalid" | "unavailable";
export type TrailRead = { readonly kind: "ready"; readonly page: TrailPage } | { readonly kind: TrailRefusal };

/** The filters as the administrator typed them: a work's id, a person's id and a period of days (YYYY-MM-DD, Zagreb). */
export type TrailFilter = { readonly work: string; readonly person: string; readonly from: string; readonly to: string };
export const NO_FILTER: TrailFilter = { work: "", person: "", from: "", to: "" };
export type FilterProblem = "work" | "person" | "from" | "to" | "period";

/** The highest page the contract accepts. */
export const MAX_PAGE = 99_999;
const MAX_WORK_ID = 256;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
// eslint-disable-next-line no-control-regex -- a work id never holds a control character (the server's pattern).
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

export const isFiltering = (filter: TrailFilter): boolean =>
  filter.work.trim() !== "" || filter.person.trim() !== "" || filter.from !== "" || filter.to !== "";

/** A real calendar day as YYYY-MM-DD, or null. */
function dayParts(day: string): [number, number, number] | null {
  const match = DAY.exec(day);
  if (match === null) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (y < 1 || probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return null;
  return [y, m, d];
}

const zagreb = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Zagreb", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
});
/** How far Zagreb's wall clock is ahead of UTC at an instant, in ms. */
function zagrebOffset(at: number): number {
  const part = (type: string) => Number(zagreb.formatToParts(new Date(at)).find((p) => p.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second")) - at;
}

/** The instant a day starts in Zagreb (the interface's time zone), as Date.toISOString. */
export function zagrebDayStart(y: number, m: number, d: number): string {
  const wall = Date.UTC(y, m - 1, d);
  let at = wall - zagrebOffset(wall);
  at = wall - zagrebOffset(at);
  return new Date(at).toISOString();
}

/**
 * The query of the filters and the page, or what is wrong with them; a wrong filter reads nothing. The period is whole
 * days in Zagreb: since is the start of the first day (inclusive), until the start of the day after the last (exclusive).
 * A person's id is compared in lowercase, as the contract asks.
 */
export function queryOf(filter: TrailFilter, page: number): { ok: true; query: TrailQuery } | { ok: false; problems: FilterProblem[] } {
  const problems: FilterProblem[] = [];
  const query: { documentId?: string; personId?: string; since?: string; until?: string; page?: string } = {};
  const work = filter.work.trim();
  if (work !== "") {
    if ([...work].length > MAX_WORK_ID || CONTROL.test(work)) problems.push("work");
    else query.documentId = work;
  }
  const person = filter.person.trim().toLowerCase();
  if (person !== "") {
    if (!UUID.test(person)) problems.push("person");
    else query.personId = person;
  }
  const from = filter.from === "" ? null : dayParts(filter.from);
  const to = filter.to === "" ? null : dayParts(filter.to);
  if (filter.from !== "" && from === null) problems.push("from");
  if (filter.to !== "" && to === null) problems.push("to");
  if (from !== null) query.since = zagrebDayStart(...from);
  if (to !== null) query.until = zagrebDayStart(to[0], to[1], to[2] + 1);
  if (query.since !== undefined && query.until !== undefined && query.since >= query.until) problems.push("period");
  // The page comes from the page's own buttons; anything outside the contract's range reads the first page.
  if (Number.isInteger(page) && page > 1 && page <= MAX_PAGE) query.page = String(page);
  return problems.length > 0 ? { ok: false, problems } : { ok: true, query };
}

/** Status 0 is the client's own: an input it refused is a wrong filter, an answer it could not read is "unavailable". */
/**
 * The day fields hold what was typed and pass on only a day they can read. A typed day that does not read as the
 * filter's day (e.g. "30. 2. 2026.", or text changed after a valid day) is a wrong filter, never "no limit".
 */
export function unreadDays(filter: TrailFilter, typed: { readonly from: string; readonly to: string }, read: (text: string) => string | null): FilterProblem[] {
  const wrong = (text: string, day: string) => text.trim() !== "" && read(text) !== day;
  return [...(wrong(typed.from, filter.from) ? ["from" as const] : []), ...(wrong(typed.to, filter.to) ? ["to" as const] : [])];
}

const refusal = (status: number, code: string): TrailRefusal =>
  status === 401 ? "signedOut" : status === 403 ? "denied" : status === 404 ? "notFound"
    : status === 422 || (status === 0 && code === "client_rejected") ? "invalid" : "unavailable";

/**
 * One page of the trail, or why not. The shared client has already held the answer to the contract; a page other than
 * the one asked, or a repeated row, is unusable as a whole. A dropped connection is "unavailable".
 */
export async function readTrail(call: TrailCall, query: TrailQuery): Promise<TrailRead> {
  try {
    const result = await call(OPERATION, { params: undefined, query, body: undefined });
    if (!result.ok) return { kind: refusal(result.status, result.code) };
    const asked = query.page === undefined ? 1 : Number(query.page);
    const page = result.body;
    if (page.page !== asked || new Set(page.entries.map((entry) => entry.id)).size !== page.entries.length) return { kind: "unavailable" };
    if (page.nextPage !== null && page.nextPage !== asked + 1) return { kind: "unavailable" };
    return { kind: "ready", page };
  } catch {
    return { kind: "unavailable" };
  }
}

/** A person's name in the nominative, given name first; null when the identity provider gave none. */
export const nameOf = (name: PersonName): string | null => (name === null ? null : `${name.givenName} ${name.familyName}`);

/** "2026/2027" as the interface writes it: "2026./2027.". */
export const yearLabel = (year: string): string => year.split("/").map((part) => `${part}.`).join("/");
