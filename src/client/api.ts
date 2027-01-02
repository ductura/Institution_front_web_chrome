import { journalController } from "./shell-cache";
import { journalEpoch, receiveJournalKey } from "../../packages/editor-core/src/journal/session-key";
// The only way the web calls the API (DAN-752, web 2.c3). It wraps the client
// generated from @ductura/contracts and adds what the generated client does not
// do: the input is copied once and only that copy is checked and sent, the web
// sends no field the contract does not name, and a success answer must match
// its response schema in openapi/v1.json exactly, so an unknown field is a
// contract break ("unexpected"), never passed on silently. Contract 2.0.0
// leaves three places open, and only these: the live document body that
// live.document.put sends (any field name), the snapshot of live.document.get
// and the empty anchor of a collaboration list item. A 409 of live.document.put
// and collaboration.revision-requests.post can be an answer (ok), checked
// against its own schema like a 2xx.
// The evidence routes read a ductus-protocol header that the contract's
// RequestSpec does not carry yet: createApi sends it for those routes only,
// when the caller names the protocol (ApiOptions.protocol, README.md).
// no-direct-api.test.ts keeps every other call out of the code.
import { canonicalJson, createClient, validateInput, type OperationId, type Operations, type SharedErrorCode } from "@ductura/contracts";
import openapi from "@ductura/contracts/openapi/v1.json" with { type: "json" };
import catalog from "@ductura/contracts/errors/catalog.json" with { type: "json" };
import migrationContracts from "./migration-contracts.generated.json" with { type: "json" };
import type { RevisionPlanOperations } from "./revision-plan-types.generated";
import type { MigrationOperations } from "./migration-contract-types.generated";
import { matchesSchema, type Schema } from "./schema-check";
import { replayMarkSchemas } from "./replay-marks";
import { forgetPersonOnDevice } from "./device-forget";
import { forgetSourcePdfs } from "./source-pdf-store";
import { notePagePerson } from "./page-person";
import { forgetTabData } from "./tab-data";
import { markSignOutIncomplete } from "./signout-incomplete";
import { announceSecondFactor, DroppedRequestError, asksSecondFactor, heldUntil, holdEra } from "./second-factor-signal";

// A binary answer (a file download) names only its description and headers; with no content schema the body
// is read as no JSON at all, exactly as before (WEB-2004A).
type ResponseSpec = {
  readonly description?: string;
  readonly headers?: Readonly<Record<string, unknown>>;
  readonly content?: Readonly<Record<string, { readonly schema?: Schema }>>;
};
type BodySchema = { readonly properties?: object; readonly anyOf?: readonly BodySchema[]; readonly additionalProperties?: unknown };
type Operation = {
  readonly operationId: string;
  readonly parameters?: readonly { readonly name: string; readonly in: string }[];
  readonly requestBody?: { readonly content: Readonly<Record<string, { readonly schema: BodySchema }>> };
  readonly responses: Readonly<Record<string, ResponseSpec>>;
};
const OPERATIONS: readonly Operation[] = Object.values(
  (openapi as unknown as { paths: Record<string, Record<string, Operation>> }).paths,
).flatMap((methods) => Object.values(methods));

type MigrationRoute = {
  readonly path: string;
  readonly method: string;
  readonly params?: Schema;
  /** Only an operation whose contract has a query schema takes a query (WEB-2007). */
  readonly query?: Schema;
  readonly body?: Schema;
  readonly responses: Readonly<Record<string, ResponseSpec>>;
  readonly errors: Readonly<Record<string, readonly string[]>>;
};

// WEB-07: remove this supplement once the published package includes these operations.
const MIGRATION_ROUTES: ReadonlyMap<string, MigrationRoute> = new Map(Object.entries(migrationContracts));
const responses = new Map(OPERATIONS.map((op) => [op.operationId, op.responses] as const));
for (const [id, route] of MIGRATION_ROUTES) {
  responses.set(id, { ...responses.get(id), ...route.responses });
}

/** Responses of every operation of the contract, by operationId, then status. */
export const RESPONSES: ReadonlyMap<string, Readonly<Record<string, ResponseSpec>>> = responses;

/**
 * NF-S-EVID-IZVOZ-WEB: the same-origin path of a GET migration route whose answer is a file (the generated client keeps
 * no body for one), with its path parameters checked against the extract and encoded. Null for any other operation or
 * for parameters the contract refuses, so a caller never builds an API path of its own.
 */
export function migrationFilePath(id: ApiOperationId, params: Readonly<Record<string, string>>): string | null {
  const route = MIGRATION_ROUTES.get(id);
  if (route === undefined || route.method !== "GET" || route.query !== undefined || !acceptsPart(route.params, params)) return null;
  return route.path.replace(/\{(\w+)\}/g, (_, name: string) => encodeURIComponent(params[name] ?? ""));
}

/** True when the extract's route for the operation takes this input (the package may refuse it). */
export function acceptedByExtract(id: string, input: { readonly params?: unknown; readonly query?: unknown; readonly body?: unknown }): boolean {
  const route = MIGRATION_ROUTES.get(id);
  return route !== undefined && acceptsPart(route.query, input.query) && acceptsPart(route.params, input.params) && acceptsPart(route.body, input.body);
}

/**
 * Operations the server's extract is ahead of the published package on, where the package refuses an input the server
 * takes (a general comment, anchor null; access-log and login with no query; the assignment's `documentKind`, WEB-V13; the commit's `resolution`, KR-V4-RESOLUTION). Their refused inputs go by the extract's route; remove with the package bump.
 */
export const AHEAD_OF_PACKAGE: ReadonlySet<string> = new Set([
  // OC-4: the package's rubric body names no `scale` (weights and points per level); the extract's route takes it.
  "teacher.assignment-rubric.put",
  // The published open request predates maxWorkSchemaVersion. Validate starts against the server extract.
  "evidence.open.post",
  // Validate the submission selected in the return dialog with the extract until the package supports it.
  "work.return-for-revision.post",
  // STE-KOD-2: the package's code bodies name no `parentId` (SRV #2053); the extract's routes take it.
  "student.qual-codes.post", "student.qual-code.patch",
  // The published comment bank predates category. The server extract checks both names and explicit null.
  "teacher.comment-bank.post", "teacher.comment-bank-entry.put",
  // The exact committed restore revision is optional in server API 1.356.0; the installed package predates it.
  "work.restore.post",
  // R-205: the package has no route for one paragraph put back.
  "work.paragraph-restores.post", "work.paragraph-restores.get",
  "collaboration.comments.post", "student.access-log.get", "auth.login.get",
  // The canonical server accepts optional task details and the existing team document mode.
  "work.consultation-tasks.post", "institution.assignment-team-setting.put",
  // ARH-S9b: the package's bodies name no `requestKey`; the extract's routes take it. A write without one still goes by the package.
  "work.event-disputes.post", "work.studio-exchange.post",
  // WEB-V13-VRSTA-ZADATKA: the package's body names no `documentKind`; the extract's route takes it (SRV-V13-UGOVOR-VRSTA, WEB#828).
  "institution.course-assignments.post", "institution.assignment-versions.post",
  // KR-V4-RESOLUTION: the package's commit body names no `resolution` (a revision committed over a conflict,
  // F4-EDI-R05-SRV); the extract's route takes it. A commit without one still goes by the package.
  "evidence.commit.post",
  // WEB-ROK-V2 (izvadak): the package's plan-state body names no `dues` (ED-CIJELI B103), and its checkpoint
  // answer is not the extract's union of saved / already_saved / no_saved_revision; the extract's routes take both.
  // Checked 4. 12.: the installed package's v1.json still has neither `dues` nor `no_saved_revision`, so these stay.
  "work.plan.state.put", "work.checkpoints.post",
  // D-SVRHE and D-POJMOVNIK (SRV #1316, #1317): the package's plan body names neither `purposes` nor a term's
  // `aliases`; the extract's route takes both. A plan without them still goes by the package.
  "work.plan.put",
  // ORIG-VRSTA-WEB (SRV #1368): the package's origin-segments body names no `unknownInput` (a pasted_unknown range
  // entered without a confirmed key); the extract's route takes it. Ranges without it still go by the package.
  "work.origin-segments.post",
  // E27 (SRV #2206): the package's reject body names no `reason`; the extract's route takes it. A rejection without one still goes by the package.
  "collaboration.suggestion-reject.post",
  // The published client predates opt-in moderation and returned review attempts.
  // Validate moderated and previousReviewId with the 1.353.0 extract.
  "peer-review.round.put", "student.peer-review.post",
  // AI-RAZINE-KOLEGIJ-SRV (SRV #1846): the package's course bodies name no `aiLevelKey` (the institution's AI level
  // for the course); the extract's routes take it. A course without one still goes by the package.
  "institution.courses.post", "institution.admin-courses.post",
  // ARH-S9b (SRV claude/arh-s9b-objave-poruke): the package's body names no `requestKey`; the extract's route takes
  // it. A write without one still goes by the package.
  "work.messages.post", "support.problem-report.post", "teacher.questionnaires.post",
  // ARH-S9b part 2 (SRV ARH-SRV-4): the same for a mentor's note and a student's explanation.
  "mentorship.notes.post", "work.interview-explanations.post",
  // ARH-S9b: the same for a step of the shared revision plan and for the bulk publication of prepared levels.
  "work.revision-plan-steps.post", "teacher.assessment-publications.post",
  "work.imports.post", "work.cloud-imports.versions.post", "work.milestone-plan.add.post", "student.submission-notes.post",
  "institution.legal-holds.post", "practice.entries.post", "practice.placements.post",
  "teacher.questionnaire-manual-responses.post", "ops.incidents.post", "ops.incident-updates.post",
  // ARH-C1 (SRV #1928): the package's bodies name no `expectedSubmittedRevisionId` (the version of the milestone the
  // teacher was shown); the extract's routes take it. A decision without one still goes by the package.
  "work.milestones.approve.post", "work.milestones.request-revision.post",
]);

/** contracts 3.0.0 refuses an absent query for a GET with a query schema; its own client sends `input.query ?? {}`. */
export function packageInput(part: "params" | "query" | "body", value: unknown): unknown {
  return part === "query" && value === undefined ? {} : value;
}

const PARTS = ["params", "query", "body"] as const;
type Part = (typeof PARTS)[number];

/** The field names a body schema gives: every branch of an anyOf; null when any name is allowed. */
function bodyNames(schema: BodySchema): string[] | null {
  if (schema.anyOf !== undefined) {
    const branches = schema.anyOf.map(bodyNames);
    return branches.includes(null) ? null : branches.flatMap((names) => names ?? []);
  }
  return schema.additionalProperties === true ? null : Object.keys(schema.properties ?? {});
}

/** The field names the contract gives each part of each operation's input; null is any name. */
const NAMES: ReadonlyMap<string, Readonly<Record<Part, ReadonlySet<string> | null>>> = new Map(
  OPERATIONS.map((op) => {
    const of = (where: string) => new Set((op.parameters ?? []).filter((p) => p.in === where).map((p) => p.name));
    const bodies = Object.values(op.requestBody?.content ?? {}).map((media) => bodyNames(media.schema));
    const body = bodies.includes(null) ? null : new Set(bodies.flatMap((names) => names ?? []));
    return [op.operationId, { params: of("path"), query: of("query"), body }] as const;
  }),
);

/**
 * Operations whose body is multipart/form-data. contracts 3.0.0 sends them (FormData); this client never does
 * (source-proofs.ts, KR-W19): they stay refused before sending, as before the bump.
 */
const MULTIPART: ReadonlySet<string> = new Set(
  OPERATIONS.filter((op) => Object.keys(op.requestBody?.content ?? {}).includes("multipart/form-data")).map((op) => op.operationId),
);

type CatalogEntry = { readonly status: number; readonly code: string; readonly messageKey: string };

/**
 * DAN-1062: the one session_expired entry of the error catalogue (a 401 told
 * apart from unauthenticated by its code). Throws when the catalogue lost it,
 * has it twice or gives it another status, so the client never guesses. Other
 * 401 entries (unauthenticated) are the catalogue's own and do not matter here.
 */
export function sessionExpiredEntry(source: { readonly errors: readonly CatalogEntry[] }): CatalogEntry {
  const found = source.errors.filter((entry) => entry.code === "session_expired");
  if (found.length !== 1 || found[0]?.status !== 401) throw new Error("error catalogue: no single 401 session_expired");
  const { status, code, messageKey } = found[0];
  return { status, code, messageKey };
}
export const SESSION_EXPIRED_ENTRY = sessionExpiredEntry(catalog);

type Paths = Readonly<Record<string, Readonly<Record<string, Operation>>>>;
export type LoginRoute = { readonly path: string; readonly param: string };

/**
 * DAN-1081: the login route (auth.login.get) and its returnTo query, read from
 * the contract, never written by hand. Throws when the contract has no single
 * GET auth.login.get on a local path or no returnTo query, so a link is never
 * guessed.
 */
export function loginRoute(paths: Paths): LoginRoute {
  const found = Object.entries(paths).filter(([, methods]) => methods.get?.operationId === "auth.login.get");
  const [path, methods] = found[0] ?? [];
  const param = (methods?.get?.parameters ?? []).find((p) => p.in === "query" && p.name === "returnTo")?.name;
  if (found.length !== 1 || path === undefined || !path.startsWith("/") || path.startsWith("//") || param === undefined) {
    throw new Error("contract: no single GET auth.login.get with a returnTo query");
  }
  return { path, param };
}
export const LOGIN_ROUTE = loginRoute((openapi as unknown as { paths: Paths }).paths);

// The server's rule for returnTo (ductura/Institution_server server/session/return-to.ts),
// copied, never widened: the server checks it again, this only keeps the link
// from carrying what the server would discard.
const RETURN_TO_MAX = 512;
const RETURN_TO_BASE = "https://ductura.invalid";
// C0 and C1 controls, line and paragraph separators, invisible format characters and lone surrogates.
const RETURN_TO_UNSAFE = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;
const RETURN_TO_DECODE_ROUNDS = 3;

/** True for /api and below in any case or percent-encoding, up to three rounds deep; undecodable counts too. */
function isApiPath(pathname: string): boolean {
  let path = pathname;
  for (let round = 0; round <= RETURN_TO_DECODE_ROUNDS; round += 1) {
    const lower = path.toLowerCase();
    if (lower === "/api" || lower.startsWith("/api/")) return true;
    let decoded: string;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      return true;
    }
    if (decoded === path) return false;
    path = decoded;
  }
  return true;
}

/** The path the server would return to after login, as the server would normalise it; null when it would fall back. */
export function signInReturnTo(value: unknown): string | null {
  try {
    if (typeof value !== "string" || value.length === 0 || value.length > RETURN_TO_MAX) return null;
    // "//host" and "/\host" are protocol-relative in browsers.
    if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || RETURN_TO_UNSAFE.test(value)) return null;
    const parsed = new URL(value, RETURN_TO_BASE);
    if (parsed.origin !== RETURN_TO_BASE || isApiPath(parsed.pathname)) return null;
    // Dot segments are removed by the parser ("/.//host" becomes "//host"), so the result is checked again.
    const result = parsed.pathname + parsed.search + parsed.hash;
    return result.startsWith("//") || result.startsWith("/\\") ? null : result;
  } catch {
    return null;
  }
}

/**
 * DAN-1081: the same-origin link that starts AAI@EduHr login. returnTo goes in
 * only when the server's rule keeps it; anything else gives the plain login
 * link. Never throws.
 */
export function signInHref(returnTo?: unknown): string {
  const target = signInReturnTo(returnTo);
  if (target === null || typeof returnTo !== "string") return LOGIN_ROUTE.path;
  // Normalising percent-encodes ("č" becomes six characters), so the target can
  // outgrow the limit the server checks before it normalises. The input as given
  // is within that limit and the server normalises it to the same target.
  const sent = target.length <= RETURN_TO_MAX && signInReturnTo(target) === target ? target : returnTo;
  return `${LOGIN_ROUTE.path}?${LOGIN_ROUTE.param}=${encodeURIComponent(sent)}`;
}

/** No route of the contract lists session_expired yet (S-1D-d); the client keeps it on routes with a 401, auth.* aside. */
export type SessionExpired = { ok: false; status: 401; code: "session_expired" };

/** The code a JSON error body sends: the first string of code, error, status, as the generated client reads it. */
function codeFromBody(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const own = (name: string): unknown => (Object.hasOwn(body, name) ? (body as Record<string, unknown>)[name] : undefined);
  return [own("code"), own("error"), own("status")].find((value): value is string => typeof value === "string");
}

function jsonOf(bytes: ArrayBuffer): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
}

function sentCode(bytes: ArrayBuffer): string | undefined {
  return codeFromBody(jsonOf(bytes));
}

/**
 * ARH-W1: why the server refused with 403, next to the general "forbidden" (second_factor_required,
 * second_factor_enrolment_required, mentorship_not_eligible). The contract vectors send it; the package
 * does not declare it yet, so it is read as any string and the key is left out when the body has none.
 * R-94: work.submitted-file.get says with its 404 that the reader may read the work but the file is not it (other_file).
 */
function sentReason(id: string, status: number, body: unknown): { reason?: string } {
  if ((status !== 403 && !(status === 404 && id === "work.submitted-file.get")) || typeof body !== "object" || body === null || !Object.hasOwn(body, "reason")) return {};
  const { reason } = body as { reason: unknown };
  return typeof reason === "string" ? { reason } : {};
}

type ApiOperations = Omit<Operations, keyof MigrationOperations | keyof RevisionPlanOperations> & MigrationOperations & RevisionPlanOperations;
export type ApiOperationId = keyof ApiOperations;
export type Input<Id extends ApiOperationId> = Pick<ApiOperations[Id], "params" | "query" | "body">;
type WireInput = Record<Part, unknown>;

/** Refused before the request was sent: the input breaks the contract. */
export type Rejected = { ok: false; status: 0; code: "client_rejected" };
/** What every refusal has, whatever its route. */
type Refusal = { ok: false; status: number; code: string; reason?: string };
export type ApiResult<Id extends ApiOperationId> =
  | (ApiOperations[Id]["success"] & { ok: true })
  | { ok: false; status: number; code: ApiOperations[Id]["errorCode"] | SharedErrorCode | "unexpected"; reason?: string }
  | Rejected
  | SessionExpired
  | (Id extends BankWriteId ? { ok: false; status: 422; code: ApiOperations[Id]["errorCode"] | SharedErrorCode | "unexpected"; reason: typeof COURSE_NOT_TAUGHT } : never);

/** The reads of the teacher's comment bank that can also list the entries colleagues shared with a course (ARH-E7; ApiOptions.sharedBankEntries). */
const BANK_READS: ReadonlySet<string> = new Set(["teacher.comment-bank.get", "teacher.comment-bank-usage.get"] satisfies ApiOperationId[]);
/** The writes of the bank that can name a course; the server gives its reason only when it refuses that course. */
type BankWriteId = "teacher.comment-bank.post" | "teacher.comment-bank-entry.put";
const BANK_WRITES: ReadonlySet<string> = new Set(["teacher.comment-bank.post", "teacher.comment-bank-entry.put"] satisfies BankWriteId[]);
const COURSE_NOT_TAUGHT = "course_not_taught";

/** Without this preference the server answers in the old shape, with the teacher's own entries only. */
const askingForShared = (transport: typeof fetch): typeof fetch => (url, init) => {
  const headers = new Headers(init?.headers);
  headers.set("prefer", "include-shared-entries");
  return transport(url, { ...init, headers });
};

/** A 422 without this exact reason (a full bank, an invalid input) stays the plain 422 it was. */
async function refusesCourse(response: Response): Promise<boolean> {
  if (response.status !== 422 || !response.headers.get("content-type")?.startsWith("application/json")) return false;
  const body: unknown = await response.json().catch(() => null);
  return typeof body === "object" && body !== null && "reason" in body && body.reason === COURSE_NOT_TAUGHT;
}

/** A plain copy of one part: getters run once, toJSON and prototypes do not travel. */
function snapshot(value: unknown): unknown {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value)) as unknown;
}

function onlyNamed(names: ReadonlySet<string> | null, value: unknown): boolean {
  return names === null || typeof value !== "object" || value === null || Object.keys(value).every((key) => names.has(key));
}

// Institution_server 5e51ed5, server/contracts/routes/{profile,evidence}.ts.
// Institution_server #1841 (1.400.0). Remove when the generated extract
// includes context. Older responses omit it. Keep each variant closed.
const conversationContext: Schema = {
  anyOf: [
    { type: "null" },
    {
      type: "object", additionalProperties: false, required: ["kind", "courseId"],
      properties: {
        kind: { type: "string", const: "course" },
        courseId: { type: "string", pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$" },
      },
    },
    {
      type: "object", additionalProperties: false, required: ["kind", "workId"],
      properties: { kind: { type: "string", const: "work" }, workId: { type: "string", minLength: 1, maxLength: 256 } },
    },
  ],
};

function conversationResponse(schema: Schema, list: boolean): Schema {
  if (typeof schema !== "object" || !schema.properties) return schema;
  const fields = schema.properties as Record<string, Schema>;
  const rows = fields.conversations;
  const item = list && typeof rows === "object" ? rows.items as Schema : fields.conversation;
  if (!item || typeof item !== "object" || typeof item.properties !== "object" || !item.properties) return schema;
  const conversation = { ...item, properties: { context: conversationContext, ...item.properties } };
  if (!list) return { ...schema, properties: { ...fields, conversation } };
  if (typeof rows !== "object") return schema;
  return { ...schema, properties: { ...fields, conversations: { ...rows, items: conversation } } };
}

/**
 * ARH-S9d (API 1.433.0): the reads of the action logs. The server records new kinds
 * of action over time, so `action` of an entry is any code here and the page names the ones it does not know; one new
 * kind must not hide the whole log. Every other field stays as the contract says, and an unknown field is still refused.
 */
const ACTION_LOG_READS: ReadonlySet<string> = new Set([
  "institution.admin-actions.get", "institution.operator-actions.get", "ops.action-log.get",
  "institution.admin-actions-second.page.get", "institution.operator-actions-second.get",
] satisfies ApiOperationId[]);
const ACTION_CODE: Schema = { type: "string", pattern: "^[a-z][a-z0-9_]{0,63}$" };

function anyActionCode(schema: Schema): Schema {
  if (typeof schema !== "object") return schema;
  if (Array.isArray(schema.anyOf)) return { ...schema, anyOf: (schema.anyOf as Schema[]).map(anyActionCode) };
  const fields = schema.properties as { entries?: { items?: { properties?: Record<string, Schema> } } } | undefined;
  const item = fields?.entries?.items;
  if (item?.properties?.action === undefined) return schema;
  const items = { ...item, properties: { ...item.properties, action: ACTION_CODE } };
  return { ...schema, properties: { ...fields, entries: { ...fields?.entries, items } } };
}

/**
 * The fast path answers for a whole assignment, so one record the client cannot read must not hide the others. The
 * envelope and every student stay closed here; a record is only an object, and `readFastPath` checks each one with
 * `isFastPathRecord` before anything of it is used.
 */
const FAST_PATH = "teacher.fast-path.post";
type FastPathSchema = { properties: { students: { items: { anyOf: { properties: { record: { type: string } } }[] } } } };

function anyRecordObject(schema: Schema): Schema {
  const { properties } = schema as unknown as FastPathSchema;
  const anyOf = properties.students.items.anyOf.map((variant) => variant.properties.record.type !== "object" ? variant
    : { ...variant, properties: { ...variant.properties, record: { type: "object" } } });
  return { ...(schema as object), properties: { ...properties, students: { ...properties.students, items: { anyOf } } } } as Schema;
}

/** True when a record of the fast path is exactly what the contract declares. */
export function isFastPathRecord(record: unknown): boolean {
  const { properties } = RESPONSES.get(FAST_PATH)!["200"]!.content!["application/json"]!.schema as unknown as FastPathSchema;
  return properties.students.items.anyOf.some((variant) => variant.properties.record.type === "object"
    && matchesSchema(variant.properties.record as unknown as Schema, record));
}

/**
 * The server is about to name the signed-in teacher's part in each course's teaching team, and (OC-53) the AI rule of
 * each assignment's version in force. The extract does not have the fields yet, so they are added here as optional;
 * every other field stays closed. Remove each when the extract includes it.
 */
function coursesAhead(schema: Schema): Schema {
  const { properties } = schema as unknown as { properties: { courses: { items: { properties: Record<string, Schema> } } } };
  const { courses } = properties;
  const teamRole: Schema = { anyOf: [{ type: "string", const: "holder" }, { type: "string", const: "assistant" }, { type: "null" }] };
  const assignments = courses.items.properties.assignments as unknown as { items: { properties: Record<string, Schema> } };
  const aiPolicy: Schema = { anyOf: ["prohibited", "partially_allowed", "encouraged"].map((value) => ({ type: "string", const: value })) };
  const aiLevelKey: Schema = { anyOf: [{ type: "string", pattern: "^[a-z][a-z0-9_-]{0,39}$" }, { type: "null" }] };
  const assignment = { ...assignments.items, properties: { ...assignments.items.properties, aiPolicy, aiLevelKey } };
  const items = { ...courses.items, properties: { ...courses.items.properties, teamRole, assignments: { ...assignments, items: assignment } } };
  return { ...(schema as object), properties: { ...properties, courses: { ...courses, items } } } as Schema;
}

/** GR-98: who helped, by kind of person only; no name and no free text. */
export const HUMAN_HELPERS = ["instructor", "company", "family", "colleague"] as const;

/**
 * The server is about to keep an optional `helper` on an entry of human help. The extract does not have it yet, so it
 * is allowed here on every declaration read; everything else stays closed. Remove when the extract includes it.
 */
function withHelper(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(withHelper);
  if (typeof schema !== "object" || schema === null) return schema;
  const node = Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, withHelper(value)])) as
    { properties?: Record<string, unknown> };
  const help = node.properties;
  if (help === undefined || !("kind" in help) || !("text" in help)) return node;
  return { ...node, properties: { ...help, helper: { anyOf: HUMAN_HELPERS.map((h) => ({ type: "string", const: h })) } } };
}

// The v4 server adds optional profile fields and replay maps. Remove this supplement when
// the generated extract catches up. Keep the profile and its unit closed.
// SRV #1865: the profile also carries `operator` and `appAdmin`, and an account that is only
// one of those has no role, so `roles` may be empty there (and only there).
function currentResponseSchema(id: string, schema: Schema): Schema {
  if (ACTION_LOG_READS.has(id)) return anyActionCode(schema);
  if (id === FAST_PATH) return anyRecordObject(schema);
  if (/^(student|teacher)\.declaration(-second|-third|-fourth)?\./.test(id)) return withHelper(schema) as Schema;
  if (id === "teacher.courses.get") return coursesAhead(schema);
  if (typeof schema !== "object" || schema.type !== "object" || typeof schema.properties !== "object" || !schema.properties) return schema;
  if (id === "evidence.replay.post") return { ...schema, properties: { ...replayMarkSchemas, ...schema.properties } };
  if (id !== "profile.me.get") return schema;
  const { roles } = schema.properties as Record<string, Schema>;
  return {
    ...schema,
    properties: {
      mentorshipEligible: { type: "boolean" },
      operator: { type: "boolean" },
      appAdmin: { type: "boolean" },
      unit: { anyOf: [
        { type: "null" },
        {
          type: "object", additionalProperties: false, required: ["slug", "displayName"],
          properties: {
            slug: { type: "string", minLength: 1, maxLength: 120, pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" },
            displayName: { anyOf: [{ type: "string" }, { type: "null" }] },
          },
        },
      ] },
      ...schema.properties,
      ...(typeof roles === "object" ? { roles: { ...roles, minItems: 0 } } : {}),
    },
  };
}

/**
 * True when a success answer is exactly what the contract declares for its
 * status. bodyBytes is the size of the body as received: the generated client
 * drops a body that is not JSON, so "no body" is checked on the wire.
 */
export function responseMatches(id: string, status: number, body: unknown, bodyBytes: number): boolean {
  const spec = RESPONSES.get(id)?.[String(status)];
  if (spec === undefined) return false;
  const schema = spec.content?.["application/json"]?.schema;
  // A declared non-JSON body (the JPEG proof image, WEB-2133B) is bytes the client does not read.
  const bytes = Object.keys(spec.content ?? {}).some((type) => type !== "application/json");
  if (schema === undefined) return body === undefined && (bytes || bodyBytes === 0);
  const expected = id === "messages.conversations.get" && status === 200 ? conversationResponse(schema, true)
    : id === "messages.conversations.post" && status === 201 ? conversationResponse(schema, false)
    : status === 200 ? currentResponseSchema(id, schema) : schema;
  return body !== undefined && matchesSchema(expected, body);
}

/**
 * The routes whose server reads `ductus-protocol` (the contract's summaries:
 * evidence open, commit and replay, the submission and the live read). The contract's
 * RequestSpec names no request headers yet, so the list is written here and
 * closed; protocol.test.ts checks it against the vectors' headers.
 */
export const PROTOCOL_ROUTES: ReadonlySet<string> = new Set([
  "evidence.open.post", "evidence.commit.post", "evidence.replay.post", "submission.submit.post", "submission.submit-second.post", "live.document.get",
]);
export type ProtocolVersion = "1" | "2";

/**
 * Migration routes whose server reads `ductus-protocol` (their vectors send it). With
 * ApiOptions.protocol such a route sends the header and an error keeps its JSON body as sent
 * (`errorBody`): the extract declares no error schema, so the caller checks its shape
 * (PIL-K-IZJAVA-VRATA, submission.ts). Closed; any other migration route is unchanged.
 */
export const MIGRATION_PROTOCOL_ROUTES: ReadonlySet<string> = new Set(["submission.submit-second.post", "submission.submit-third.post", "submission.submit-fourth.post", "evidence.commit-four.post", "evidence.replay-authors.post"]);

/**
 * ED-D-VEZA: migration routes whose answers are, by the extract's summary, those of a package route (SRV #1314:
 * `evidence.commit-four.post` has "the same body, guards, protocols and answers" as `evidence.commit.post`). The extract
 * declares no error schema for them, so an error keeps its body only when it is exactly one that route declares for the
 * status, as on the package's path; a 409 `stale_base` with an unknown field is read as nothing.
 */
const ANSWERS_AS: ReadonlyMap<string, string> = new Map([["evidence.commit-four.post", "evidence.commit.post"]]);

/** The error body when it is exactly one the contract declares for the status; else undefined. */
function declaredError(id: string, status: number, bytes: ArrayBuffer): unknown {
  try {
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return isDeclaredError(id, status, body) ? body : undefined;
  } catch {
    return undefined;
  }
}

/** Whether the parsed error body is exactly one the contract declares for the status. */
function isDeclaredError(id: string, status: number, body: unknown): boolean {
  const schema = RESPONSES.get(id)?.[String(status)]?.content?.["application/json"]?.schema;
  return schema !== undefined && matchesSchema(schema, body);
}

export type ApiOptions = {
  /** Origin of the API; the page's own origin by default. */
  readonly baseUrl?: string;
  /** Transport for tests; the browser's fetch by default. */
  readonly fetchImpl?: typeof fetch;
  /**
   * `ductus-protocol` for a route of PROTOCOL_ROUTES; ignored for any other.
   * With it, an error of that route also keeps its body (`errorBody`) when the
   * body is exactly one the contract declares for its status: a 409 stale_base
   * carries the work's state. Without it nothing changes.
   */
  readonly protocol?: ProtocolVersion;
  /**
   * Whether the reads of the teacher's comment bank (BANK_READS) also ask for the
   * entries colleagues shared with a course; ignored for any other route. Only a
   * caller that shows whose entry it is asks: without it the answer keeps its old
   * shape, with the teacher's own entries alone.
   */
  readonly sharedBankEntries?: boolean;
};

/** The body an error of a protocol route kept (ApiOptions.protocol); undefined for anything else. */
export function errorBody(result: { readonly ok: boolean }): unknown {
  return !result.ok && Object.hasOwn(result, "body") ? (result as { body?: unknown }).body : undefined;
}

function isEmptyObject(value: unknown): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length === 0;
}

function acceptsPart(schema: Schema | undefined, part: unknown): boolean {
  // No schema: no part, or an empty query where the generated types ask for an object (institution.retention.get).
  if (schema === undefined) return part === undefined || (isEmptyObject(part));
  // An absent part is an empty object for a schema that requires nothing (a query with only optional names).
  return matchesSchema(schema, part === undefined ? {} : part);
}

function migrationError(route: MigrationRoute, status: number, body: unknown): string {
  const sent = codeFromBody(body);
  const codes = route.errors[String(status)] ?? [];
  if (sent === undefined) return codes.length === 1 ? codes[0] ?? "unexpected" : "unexpected";
  if (status === 401 && codes.length > 0 && sent === SESSION_EXPIRED_ENTRY.code) return sent;
  if ((status === 429 && sent === "too_many_requests") || (status === 500 && sent === "internal")) return sent;
  return codes.includes(sent) ? sent : "unexpected";
}

async function callMigrationRoute<Id extends ApiOperationId>(
  id: Id, route: MigrationRoute, wire: WireInput, baseUrl: string, transport: typeof fetch, protocol?: ProtocolVersion,
): Promise<ApiResult<Id>> {
  if (!acceptsPart(route.query, wire.query) || !acceptsPart(route.params, wire.params) || !acceptsPart(route.body, wire.body)) {
    return { ok: false, status: 0, code: "client_rejected" };
  }
  let requestBody: string | undefined;
  if (route.body !== undefined) {
    try {
      requestBody = canonicalJson(wire.body);
      if (id === "profile.appearance.put") {
        const { data } = wire.body as Input<"profile.appearance.put">["body"]; // The closed body schema passed above.
        const encoder = new TextEncoder();
        const doc: unknown = JSON.parse(data);
        if (!doc || typeof doc !== "object" || Array.isArray(doc) || !("version" in doc) || doc.version !== 1 ||
          encoder.encode(data).length > 524288 || encoder.encode(requestBody).length > 1048576) {
          return { ok: false, status: 0, code: "client_rejected" };
        }
      }
    } catch {
      return { ok: false, status: 0, code: "client_rejected" };
    }
  }
  const params = wire.params as Record<string, string> | undefined;
  const path = route.path.replace(/\{(\w+)\}/g, (_, name: string) => encodeURIComponent(params?.[name] ?? ""));
  const url = new URL(path, baseUrl);
  if (route.query !== undefined && wire.query !== undefined) {
    // acceptsPart checked the query against the schema above: an object of string values named by the contract.
    for (const [name, value] of Object.entries(wire.query as Record<string, string>)) url.searchParams.set(name, value);
  }
  const headers: Record<string, string> = {
    ...(id === "work.revision-plans.get" ? { prefer: "include-plan-sources" } : {}),
    ...(requestBody === undefined ? {} : { "content-type": "application/json" }),
    ...(protocol === undefined ? {} : { "ductus-protocol": protocol }),
  };
  const response = await transport(url, {
    method: route.method,
    redirect: "manual",
    headers: Object.keys(headers).length === 0 ? undefined : headers,
    body: requestBody,
  });
  const status = response.status;
  const bytes = await response.arrayBuffer();
  let body: unknown;
  if (response.headers.get("content-type")?.startsWith("application/json")) {
    try {
      body = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return { ok: false, status: unreadableStatus(status), code: "unexpected" };
    }
  }
  if (status >= 400) {
    const error = { ok: false, status, code: migrationError(route, status, body), ...sentReason(id, status, body) };
    const kept = protocol !== undefined && typeof body === "object" && body !== null && !Array.isArray(body);
    return (kept ? { ...error, body } : error) as ApiResult<Id>;
  }
  if (!responseMatches(id, status, body, bytes.byteLength)) return { ok: false, status, code: "unexpected" };
  return { ok: true, status, body, headers: {} } as ApiResult<Id>;
}

/**
 * The status of an answer declared JSON whose body is not JSON. A 5xx keeps its
 * own status (WEB-ER, Ductus#2028 c.7020060555): the server or a proxy did not
 * finish, so a caller may send the same request again, as for any other 5xx.
 * Anything else is 0: an unreadable success never confirms anything, and an
 * unreadable 4xx is not the refusal its status names.
 */
function unreadableStatus(status: number): number {
  return status >= 500 && status <= 599 ? status : 0;
}

/** The browser's own transport, for a caller that wraps it before handing it to createApi (WEB-38). */
export const browserTransport: typeof fetch = async (input, init) => {
  if (typeof window === "undefined") return fetch(input, init);
  const url = new URL(input instanceof Request ? input.url : input, location.origin);
  if (url.origin !== location.origin || url.pathname !== "/api/v1/me") return fetch(input, init);
  const epoch = journalEpoch();
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.set("ductus-journal-key", "1");
  const response = await fetch(input, { ...init, headers, cache: "no-store", redirect: "error" });
  await receiveJournalKey(response, epoch, journalController());
  return response;
};

/** The same transport, ended after `limitMs`: a server that does not answer reads as a request that failed. */
export const transportWithin = (limitMs: number): typeof fetch => (input, init) => {
  const limit = AbortSignal.timeout(limitMs);
  return browserTransport(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit });
};

/** Request a confirmation only for the teacher's current first page of versions.
 * Keep the fingerprint off unrelated API calls and the live channel. */
export function shownVersionsApi(
  hash: string, submitted: boolean, receive: (value: string | null, capability: string | null) => void, options: ApiOptions = {},
) {
  const fetchImpl: typeof fetch = async (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set("ductus-shown-state", (submitted ? "submitted:" : "live:") + hash);
    const response = await (options.fetchImpl ?? browserTransport)(input, { ...init, headers });
    receive(response.headers.get("ductus-shown-revision"), response.headers.get("ductus-comment-state"));
    return response;
  };
  return createApi({ ...options, fetchImpl });
}

export function createApi(options: ApiOptions = {}) {
  const baseUrl = options.baseUrl ?? globalThis.location.origin;
  const outer: typeof fetch = options.fetchImpl ?? browserTransport;
  // Reads that wait for the second factor, by what they ask: a page that asks on a timer sends one, not one per tick.
  const waiting = new Map<string, Promise<unknown>>();
  return async function api<Id extends ApiOperationId>(id: Id, input: Input<Id>): Promise<ApiResult<Id>> {
    const held = heldUntil(id);
    if (held === null) return ask(id, input);
    if (!id.endsWith(".get")) return afterHold(held, id, input);
    const same = JSON.stringify([id, input.params as unknown, input.query as unknown]);
    const asked = waiting.get(same) as Promise<ApiResult<Id>> | undefined;
    if (asked !== undefined) return asked;
    const answer = afterHold(held, id, input);
    waiting.set(same, answer);
    void held.then(() => waiting.delete(same));
    return answer;
  };
  async function afterHold<Id extends ApiOperationId>(held: Promise<boolean>, id: Id, input: Input<Id>): Promise<ApiResult<Id>> {
    if (await held) return ask(id, input);
    throw new DroppedRequestError();
  }
  /**
   * ARH-W1: a 403 for the missing second factor means the server did nothing, so once the person has confirmed
   * the same request goes again, once: the page under the confirmation gets its answer instead of a refusal
   * that no longer holds. A second refusal is the page's answer, so nothing turns in circles.
   */
  async function ask<Id extends ApiOperationId>(id: Id, input: Input<Id>): Promise<ApiResult<Id>> {
    const era = holdEra();
    const result = await send(id, input);
    if (result.ok || !("reason" in result) || !asksSecondFactor(result.reason)) return result;
    announceSecondFactor();
    const held = heldUntil(id);
    if (held === null || era !== holdEra()) return result;
    if (await held) return send(id, input);
    throw new DroppedRequestError();
  }
  async function send<Id extends ApiOperationId>(id: Id, input: Input<Id>): Promise<ApiResult<Id>> {
    // Per-record sender labels must never be reused after a change of access.
    if (id === "evidence.replay-authors.post") {
      return call(id, input, (url, init) => outer(url, { ...init, credentials: "same-origin", cache: "no-store" }));
    }
    if (BANK_READS.has(id)) return call(id, input, options.sharedBankEntries === true ? askingForShared(outer) : outer);
    if (!BANK_WRITES.has(id)) return call(id, input, outer);
    let refused = false;
    const result = await call(id, input, async (url, init) => {
      const response = await outer(url, init);
      refused = await refusesCourse(response.clone());
      return response;
    });
    if (result.ok || result.status === 0) return result;
    if (refused && result.status === 422) return { ...(result as Refusal), reason: COURSE_NOT_TAUGHT } as unknown as ApiResult<Id>;
    // A 403 keeps its reason (ARH-W1), except this one: only a 422 says that the course is not taught.
    if (!("reason" in result) || result.reason !== COURSE_NOT_TAUGHT) return result;
    const { reason: _, ...plain } = result as Refusal;
    return plain as unknown as ApiResult<Id>;
  }

  async function call<Id extends ApiOperationId>(id: Id, input: Input<Id>, transport: typeof fetch): Promise<ApiResult<Id>> {
    const names = NAMES.get(id);
    let wire: WireInput;
    try {
      wire = { params: snapshot(input.params), query: snapshot(input.query), body: snapshot(input.body) };
    } catch {
      return { ok: false, status: 0, code: "client_rejected" };
    }
    if (names === undefined) {
      const route = MIGRATION_ROUTES.get(id);
      if (route === undefined) return { ok: false, status: 0, code: "client_rejected" };
      const protocol = options.protocol !== undefined && MIGRATION_PROTOCOL_ROUTES.has(id) ? options.protocol : undefined;
      const result = await callMigrationRoute(id, route, wire, baseUrl, transport, protocol);
      const answersAs = ANSWERS_AS.get(id);
      if (answersAs === undefined || result.ok || !Object.hasOwn(result, "body")) return result;
      const { body, ...error } = result as unknown as { status: number; body: unknown };
      return (isDeclaredError(answersAs, error.status, body) ? result : error) as ApiResult<Id>;
    }
    if (MULTIPART.has(id)) return { ok: false, status: 0, code: "client_rejected" };
    const publishedId = id as OperationId;
    const ahead = AHEAD_OF_PACKAGE.has(id) ? MIGRATION_ROUTES.get(id) : undefined;
    if (ahead !== undefined && !PARTS.every((part) => validateInput(publishedId, part, packageInput(part, wire[part])))
      && acceptedByExtract(id, wire)) {
      // KR-V4-RESOLUTION: a route of PROTOCOL_ROUTES (the commit with a resolution) sends its header here too and,
      // as on the package's path, keeps an error body only when it is exactly the one declared for its status.
      const protocol = options.protocol !== undefined && PROTOCOL_ROUTES.has(id) ? options.protocol : undefined;
      const result = await callMigrationRoute(id, ahead, wire, baseUrl, transport, protocol);
      if (result.ok || !Object.hasOwn(result, "body")) return result;
      const { body, ...error } = result as unknown as { status: number; body: unknown };
      return (isDeclaredError(id, error.status, body) ? result : error) as ApiResult<Id>;
    }
    if (!PARTS.every((part) => onlyNamed(names[part], wire[part]) && validateInput(publishedId, part, packageInput(part, wire[part])))) {
      return { ok: false, status: 0, code: "client_rejected" };
    }
    let bodyBytes = 0;
    let code: string | undefined;
    const protocol = options.protocol !== undefined && PROTOCOL_ROUTES.has(id) ? options.protocol : undefined;
    let errorBytes: ArrayBuffer | null = null;
    let sentError: string | undefined;
    let reason: { reason?: string } = {};
    let answered = 0;
    const measured: typeof fetch = async (url, init) => {
      const headers = protocol === undefined ? init?.headers : { ...(init?.headers as Record<string, string>), "ductus-protocol": protocol };
      const res = await transport(url, protocol === undefined ? init : { ...init, headers });
      answered = res.status;
      const bytes = res.type === "opaqueredirect" ? new ArrayBuffer(0) : await res.clone().arrayBuffer();
      bodyBytes = bytes.byteLength;
      if (protocol !== undefined && res.status >= 400 && res.headers.get("content-type")?.startsWith("application/json")) errorBytes = bytes;
      // The same content type test as the generated client: only a body it reads as JSON.
      if (res.status === SESSION_EXPIRED_ENTRY.status && res.headers.get("content-type")?.startsWith("application/json")) code = sentCode(bytes);
      if (res.status >= 400 && res.headers.get("content-type")?.startsWith("application/json")) {
        sentError = sentCode(bytes);
        reason = sentReason(id, res.status, jsonOf(bytes));
      }
      return res;
    };
    let result: Awaited<ReturnType<ReturnType<typeof createClient>>>;
    try {
      result = await createClient(baseUrl, measured)(publishedId, wire as Pick<Operations[OperationId], Part>);
    } catch (error) {
      // A JSON content type with a body that is not JSON breaks the contract too.
      if (error instanceof SyntaxError) return { ok: false, status: unreadableStatus(answered), code: "unexpected" };
      throw error;
    }
    if (!result.ok) {
      const expired = result.status === SESSION_EXPIRED_ENTRY.status && result.code === "unexpected"
        && code === SESSION_EXPIRED_ENTRY.code && RESPONSES.get(id)?.["401"] !== undefined && !id.startsWith("auth.");
      if (expired) return { ok: false, status: 401, code: "session_expired" };
      const kept = errorBytes === null ? undefined : declaredError(id, result.status, errorBytes);
      // The extract is ahead of the package: a code it declares for the status (the 403 "forbidden" of a route the
      // package knows without that answer) is read as sent, not as a contract break (orchestrator 27. 11., 403 is the general forbidden).
      const extractDeclares = result.code === "unexpected" && sentError !== undefined
        && (MIGRATION_ROUTES.get(id)?.errors[String(result.status)] ?? []).includes(sentError);
      // Joined as one plain shape: a spread over the answers of every route makes a type for each of them.
      const refusal: Refusal = { ...(result as Refusal), ...(extractDeclares ? { code: sentError } : {}), ...reason };
      return (kept === undefined ? refusal : { ...refusal, body: kept }) as unknown as ApiResult<Id>;
    }
    const { status, body: read } = result as unknown as { status: number; body: unknown };
    // contracts 3.0.0 reads a declared non-JSON answer (the proof image, the exports) as a Blob; this client reads no such bytes.
    const body = read instanceof Blob ? undefined : read;
    if (!responseMatches(id, status, body, bodyBytes)) return { ok: false, status, code: "unexpected" };
    return (body === read ? result : { ...result, body }) as unknown as ApiResult<Id>;
  }
}

// ---------------------------------------------------------------------------
// Session of the institution front (contract #2028 c.6993786629 §3.3).
// readSession is the shell's reading of createApi("profile.me.get"): the answer
// is checked against the closed contract before the shell sees it.

/** The session route of the institution server (same origin). */
export const SESSION_PATH = "/api/v1/me";

/** Account kinds that sign in at an institution (Institution_server server/roles/account-kinds.ts). */
export const SESSION_ROLES = ["student", "teacher", "institution_admin", "network_engineer"] as const;
export type SessionRole = (typeof SESSION_ROLES)[number];
/**
 * ARH-B2: whom the server admits to a page. The platform's operator and the application administrator are no role at
 * an institution: the server keeps them on lists of its own and says so in `operator` and `appAdmin` of the session.
 */
export type AccountKind = SessionRole | "operator" | "app_admin";

export type Session = {
  /** The role the shell shows: institution_admin, then teacher, then student, then any other; null without one. */
  readonly role: SessionRole | null;
  readonly roles: readonly SessionRole[];
  readonly displayName: string | null;
  /** The institution's display name, shown in the shell. */
  readonly institution: string | null;
  readonly institutionSlug: string | null;
  /** On the server's operator list, with or without the second factor confirmed; absent = not. */
  readonly operator?: true;
  /** On the server's list of application administrators; absent = not. */
  readonly appAdmin?: true;
};

/** Every kind the account is, for the pages kept by account (`accounts` of the route table). */
export function accountsOf(session: Pick<Session, "roles" | "operator" | "appAdmin">): readonly AccountKind[] {
  return [...session.roles, ...(session.operator === true ? ["operator" as const] : []), ...(session.appAdmin === true ? ["app_admin" as const] : [])];
}

export type SessionRead =
  | { readonly kind: "signedIn"; readonly session: Session }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable"; readonly noRole?: true };

const ROLE_ORDER: readonly SessionRole[] = ["institution_admin", "teacher", "student", "network_engineer"];
const ROLE_ALIASES: Readonly<Record<string, SessionRole>> = { admin: "institution_admin" };

function asRole(value: unknown): SessionRole | null {
  if (typeof value !== "string") return null;
  const role = ROLE_ALIASES[value] ?? value;
  return (SESSION_ROLES as readonly string[]).includes(role) ? (role as SessionRole) : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** The session from a 200 body of GET /api/v1/me; null when the body is not an object. Own fields only. */
export function parseSession(body: unknown): Session | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const own = (from: object, name: string): unknown => (Object.hasOwn(from, name) ? (from as Record<string, unknown>)[name] : undefined);
  const listed = own(body, "roles");
  const found = new Set<SessionRole>();
  const single = asRole(own(body, "role"));
  if (single !== null) found.add(single);
  if (Array.isArray(listed)) for (const item of listed) {
    const role = asRole(item);
    if (role !== null) found.add(role);
  }
  const roles = ROLE_ORDER.filter((role) => found.has(role));
  const institution = own(body, "institution");
  const institutionObject = typeof institution === "object" && institution !== null && !Array.isArray(institution)
    ? institution
    : null;
  const institutionName = institutionObject !== null
    ? text(own(institutionObject, "displayName")) ?? text(own(institutionObject, "name"))
    : text(institution);
  const slug = institutionObject === null ? null : own(institutionObject, "slug");
  return {
    role: roles[0] ?? null,
    roles,
    displayName: text(own(body, "displayName")),
    institution: institutionName ?? text(own(body, "institutionName")),
    institutionSlug: typeof slug === "string" && /^[a-z0-9-]{2,32}$/.test(slug) ? slug : null,
    ...(own(body, "operator") === true ? { operator: true as const } : {}),
    ...(own(body, "appAdmin") === true ? { appAdmin: true as const } : {}),
  };
}

/**
 * One read of the session: a 200 that matches the contract is signed in (with
 * no role too: `roles: []`), 401 signed out, anything else (a broken connection
 * included) unavailable; 403 is unavailable too, marked `noRole` (signed in
 * through AAI@EduHr, no role: E-1 "bezuloge"). Same origin, with the session
 * cookie. 401 and 403 are read from the wire status, so a sign-out counts even
 * when its body cannot be read.
 */
export async function readSession(options: ApiOptions = {}): Promise<SessionRead> {
  const transport: typeof fetch = options.fetchImpl ?? browserTransport;
  const wire = { status: 0, json: false };
  const fetchImpl: typeof fetch = async (input, init) => {
    const res = await transport(input, { ...init, credentials: "include", headers: { accept: "application/json" } });
    wire.status = res.status;
    wire.json = res.headers.get("content-type")?.startsWith("application/json") === true;
    return res;
  };
  const result = await createApi({ ...options, fetchImpl })("profile.me.get", { params: undefined, query: undefined, body: undefined })
    .catch(() => null);
  if (wire.status === 401) {
    notePagePerson(null);
    return { kind: "signedOut" };
  }
  if (wire.status === 403) {
    notePagePerson(null);
    return { kind: "unavailable", noRole: true };
  }
  if (result?.ok) {
    // ED-OFFLINE-OTVORI: the person this page was opened for, so a work opened offline is only theirs.
    notePagePerson(result.body.journalScope);
    const session = parseSession(result.body);
    return session === null ? { kind: "unavailable" } : { kind: "signedIn", session };
  }
  // A readable 200 outside the contract names nobody; no answer, or one that cannot be read, keeps the person.
  if (result?.status === 200 && wire.json) notePagePerson(null);
  return { kind: "unavailable" };
}

/**
 * Leaves the app for an address of the same origin. Every navigation out of
 * the app goes here, except the sign-out, which follows the logout route
 * natively (followLogoutNatively).
 */
export function leaveFor(href: string): void {
  globalThis.location.assign(href);
}

/** Sends the browser to AAI@EduHr sign-in, returning to `here` (the app's own path) afterwards. */
export function goToSignIn(here: string, leave: (href: string) => void = leaveFor): void {
  leave(signInHref(here));
}

/**
 * Signs out through auth.logout.post (303 on success). True when the server
 * ended the session; the caller then calls followLogoutNatively, so the
 * browser follows the route on to the provider's logout (INT-20c).
 */
export async function signOut(options: ApiOptions = {}): Promise<boolean> {
  try {
    const result = await createApi(options)("auth.logout.post", { params: undefined, query: undefined, body: undefined } as Input<"auth.logout.post">);
    return result.ok;
  } catch {
    return false;
  }
}

/**
 * Signs out of every session of the person through auth.logout-all.post
 * (OPE-30, 303 on success). True when the server ended them; the caller then
 * calls followLogoutNatively, as after signOut.
 */
export async function signOutAll(options: ApiOptions = {}): Promise<boolean> {
  try {
    const result = await createApi(options)("auth.logout-all.post", { params: undefined, query: undefined, body: undefined } as Input<"auth.logout-all.post">);
    return result.ok;
  } catch {
    return false;
  }
}

function postPathOf(paths: Paths, operationId: "auth.logout.post" | "auth.logout-all.post"): string {
  const found = Object.entries(paths).filter(([, methods]) => methods.post?.operationId === operationId);
  const path = found[0]?.[0];
  if (found.length !== 1 || path === undefined || !path.startsWith("/") || path.startsWith("//")) {
    throw new Error(`contract: no single POST ${operationId}`);
  }
  return path;
}

/** The path of POST auth.logout.post, read from the contract; throws unless there is exactly one local one. */
export function logoutPath(paths: Paths): string {
  return postPathOf(paths, "auth.logout.post");
}
export const LOGOUT_PATH = logoutPath((openapi as unknown as { paths: Paths }).paths);

/** The path of POST auth.logout-all.post, read from the contract the same way. */
export function logoutAllPath(paths: Paths): string {
  return postPathOf(paths, "auth.logout-all.post");
}
export const LOGOUT_ALL_PATH = logoutAllPath((openapi as unknown as { paths: Paths }).paths);

/**
 * WEB-39 (DAN-212): after `signOut` confirmed, the same POST once more,
 * natively, so the browser follows the route's 303 on to the provider's
 * logout, which a fetch cannot. It goes without the cookie, so it closes
 * nothing twice. A hidden form of its own, so it holds while the page
 * re-renders; the one native request outside createApi. The session has
 * ended by then: this tab's unsent work of the person is dropped first,
 * with every other `ductura` key this browser keeps for them (SIG-ODJAVA-WEB)
 * and the PDFs attached to their sources (ED-POB-109).
 */
export function followLogoutNatively(doc: Pick<Document, "createElement" | "body"> & LogoutFollowDocument = document): void {
  void forgetSourcePdfs();
  forgetTabData();
  forgetPersonOnDevice();
  const failed = leaveIfFollowRefused(doc);
  const form = doc.createElement("form");
  form.method = "post";
  form.action = LOGOUT_PATH;
  form.hidden = true;
  doc.body.append(form);
  try {
    form.submit();
  } catch {
    failed("Sign-out: the browser refused the native logout request; leaving for the public home.");
  }
}

/**
 * QA-ODJAVA: where the page goes when the native follow-up cannot leave it. The session has ended by then.
 * The explicit public home also works on the direct institution-front host,
 * whose bare "/" opens the application and starts sign-in again.
 */
export const SIGNED_OUT_FALLBACK_HREF = "/aplikacija/naslovnica";

/** The local session has already ended; an unresponsive provider must not hold its page open indefinitely. */
export const LOGOUT_FOLLOW_TIMEOUT_MS = 8_000;

type LogoutFollowDocument = Partial<Pick<Document, "addEventListener" | "removeEventListener" | "defaultView">>;

/**
 * QA-ODJAVA: the native follow-up redirects to the provider's logout, another origin. Where the page policy's
 * form-action does not name that origin, the browser refuses the redirect and the page stays on "Odjava…",
 * though the session has already ended. A stalled navigation can leave it there without a policy event,
 * too. Either failure leaves once for SIGNED_OUT_FALLBACK_HREF and marks that AAI@EduHr sign-out may be
 * incomplete. The deadline is cancelled as soon as the document leaves, including when it enters the
 * back/forward cache, so it cannot interrupt a provider page or fire when this old page is restored.
 * The policy itself stays as it is. A document without events (no browser) arms nothing.
 */
export function leaveIfFollowRefused(
  doc: LogoutFollowDocument,
  leave: (href: string) => void = leaveFor,
  warn: (message: string) => void = (message) => console.warn(message),
  mark: () => void = markSignOutIncomplete,
): (reason: string) => void {
  if (doc.addEventListener === undefined) return () => {};
  let finished = false;
  const stop = () => {
    finished = true;
    clearTimeout(timer);
    doc.removeEventListener?.("securitypolicyviolation", refused);
    doc.defaultView?.removeEventListener("pagehide", stop);
  };
  const failed = (reason: string) => {
    if (finished) return;
    stop();
    warn(reason);
    mark();
    leave(SIGNED_OUT_FALLBACK_HREF);
  };
  const refused = (event: Event) => {
    const policy = event as SecurityPolicyViolationEvent;
    if (policy.effectiveDirective !== "form-action" || policy.disposition === "report") return;
    failed("Sign-out: the page policy (form-action) refused the redirect to the sign-in provider's logout; leaving for the public home.");
  };
  const timer = setTimeout(() => {
    failed("Sign-out: the provider's logout did not leave the page in time; leaving for the public home.");
  }, LOGOUT_FOLLOW_TIMEOUT_MS);
  doc.addEventListener("securitypolicyviolation", refused);
  doc.defaultView?.addEventListener("pagehide", stop, { once: true });
  return failed;
}

// ---------------------------------------------------------------------------
// WEB-02 (Ductus#2028 c.7008147932): the Next.js app passes every /api/v1/*
// request on to Institution_server, and its server-side pages read through
// createApi with the request's cookies. Both live here, the one file that may
// call the API; src/client/server.ts and packages/app/app/api/v1/[...path] only wire
// them up. The web never reaches the database.

/** The path prefix the institution server owns; nothing else is passed on. */
export const SERVER_PREFIX = "/api/v1/";

/** Hop-by-hop headers (RFC 9110 §7.6.1) and those the transport sets itself: never passed on. */
const NOT_FORWARDED: ReadonlySet<string> = new Set([
  "connection", "keep-alive", "proxy-connection", "proxy-authenticate", "proxy-authorization", "te", "trailer",
  "transfer-encoding", "upgrade", "host", "content-length",
]);
/**
 * WEB-IP-LANAC: the signed client address the institution server trusts (x-ductura-client-ip, -ts, -sig) is
 * written only by the web's own server (src/client/edge-ip.ts, through server.ts). Every header under this
 * prefix that came with a request is dropped, so a client can never send its own.
 */
export const CLIENT_IP_HEADER_PREFIX = "x-ductura-client-ip";

/** Whether a header name is one of the signed client address headers (any of them, any case). */
export function isClientIpHeader(name: string): boolean {
  return name.toLowerCase().startsWith(CLIENT_IP_HEADER_PREFIX);
}

/**
 * Adds the signed client address to an outgoing call, given the method and path the server will see. Made by
 * server.ts (clientIpStamp of edge-ip.ts); without it, or when it adds nothing, the call goes as before.
 */
export type ClientIpStamp = (headers: Headers, method: string, path: string) => Promise<void>;

/** The methods Fetch sends upper-cased (Fetch "normalize a method"); any other goes as written. */
const NORMALIZED_METHODS: ReadonlySet<string> = new Set(["DELETE", "GET", "HEAD", "OPTIONS", "POST", "PUT"]);

/** The method as it goes on the wire, so the signature covers what the server reads. */
export function wireMethod(method: string | undefined): string {
  const value = method ?? "GET";
  return NORMALIZED_METHODS.has(value.toUpperCase()) ? value.toUpperCase() : value;
}

async function stampSafely(stamp: ClientIpStamp | undefined, headers: Headers, method: string, path: string): Promise<void> {
  if (stamp === undefined) return;
  try {
    await stamp(headers, method, path);
  } catch {
    // A stamp that fails adds nothing, not even part of it: the call goes as it went before WEB-IP-LANAC.
    for (const name of [...headers.keys()]) if (isClientIpHeader(name)) headers.delete(name);
  }
}

/** The transport already decoded the body, so its encoding and length no longer hold. */
const NOT_RETURNED: ReadonlySet<string> = new Set([...NOT_FORWARDED, "content-encoding", "set-cookie"]);
const NULL_BODY_STATUS: ReadonlySet<number> = new Set([101, 103, 204, 205, 304]);

function proxyError(status: number, error: string): Response {
  return Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

/**
 * One request of the browser, passed on to the institution server at
 * `server` (an origin) unchanged: method, path, query, body and headers but
 * the hop-by-hop ones, with the cookie. Redirects are not followed, so a 303
 * of sign-in or sign-out reaches the browser with its Location and every
 * Set-Cookie. A path outside /api/v1/ is 404, also when only the composed
 * address leaves it or `server`; an unreachable server is 502.
 * The request's own x-ductura-client-ip* headers never go on; `stamp`
 * (server.ts) may add the signed ones for the path the server will see.
 */
export async function forwardToServer(
  request: Request,
  server: string,
  transport: typeof fetch = (input, init) => fetch(input, init),
  stamp?: ClientIpStamp,
  hostRequest?: { url: URL; body: ArrayBuffer | undefined },
): Promise<Response> {
  const incoming = hostRequest?.url ?? new URL(request.url);
  if (!incoming.pathname.startsWith(SERVER_PREFIX)) return proxyError(404, "not_found");
  const { origin } = new URL(server);
  const target = new URL(origin + SERVER_PREFIX + incoming.pathname.slice(SERVER_PREFIX.length) + incoming.search);
  // Checked on the finished address, the one the call goes to.
  if (target.origin !== origin || !target.pathname.startsWith(SERVER_PREFIX)) return proxyError(404, "not_found");
  const headers = new Headers();
  request.headers.forEach((value, name) => {
    if (!NOT_FORWARDED.has(name) && !isClientIpHeader(name)) headers.set(name, value);
  });
  headers.set("x-forwarded-host", request.headers.get("host") ?? incoming.host);
  headers.set("x-forwarded-proto", incoming.protocol.replace(/:$/, ""));
  await stampSafely(stamp, headers, wireMethod(request.method), target.pathname);
  const withBody = request.method !== "GET" && request.method !== "HEAD";
  let res: Response;
  try {
    res = await transport(target, {
      method: request.method,
      headers,
      body: withBody ? hostRequest?.body ?? await request.arrayBuffer() : undefined,
      redirect: "manual",
      cache: "no-store",
    });
  } catch {
    return proxyError(502, "server_unavailable");
  }
  const out = new Headers();
  res.headers.forEach((value, name) => {
    if (!NOT_RETURNED.has(name)) out.set(name, value);
  });
  for (const cookie of res.headers.getSetCookie()) out.append("set-cookie", cookie);
  const empty = request.method === "HEAD" || NULL_BODY_STATUS.has(res.status);
  return new Response(empty ? null : res.body, { status: res.status, statusText: res.statusText, headers: out });
}

/**
 * A transport that sends `cookie` (the browser request's Cookie header) with every call; for server-side reads.
 * x-ductura-client-ip* headers a caller put in never go on; `stamp` (server.ts) may add the signed ones.
 */
export function cookieTransport(cookie: string, transport: typeof fetch = (input, init) => fetch(input, init), stamp?: ClientIpStamp): typeof fetch {
  return async (input, init) => {
    const headers = new Headers(init?.headers);
    for (const name of [...headers.keys()]) if (isClientIpHeader(name)) headers.delete(name);
    if (cookie !== "") headers.set("cookie", cookie);
    if (stamp !== undefined) {
      const request = input instanceof Request ? input : null;
      const url = new URL(request?.url ?? String(input));
      await stampSafely(stamp, headers, wireMethod(init?.method ?? request?.method), url.pathname);
    }
    return transport(input, { ...init, headers, cache: "no-store" });
  };
}

/**
 * WEB-1402 (plan M2.1, DAN-330): the student's "Započni rad", POST /api/v1/assignments/{id}/start.
 * Not in the pinned contract yet (TODO(ugovor)), so createApi does not know it; kept here,
 * the only file allowed an API URL. The id is a path segment, encoded.
 */
export type StartWorkTransport = (
  assignmentId: string,
) => Promise<{ ok: true; status: number; body: unknown } | { ok: false; status: number; code: string }>;

/** The code of an error body (`code`, then `error`), or "error" when there is none. */
async function errorCodeOf(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null) return "error";
    const record = body as Record<string, unknown>;
    const code = Object.hasOwn(record, "code") ? record.code : Object.hasOwn(record, "error") ? record.error : undefined;
    return typeof code === "string" ? code : "error";
  } catch {
    return "error";
  }
}

/**
 * The transport of "Započni rad": the browser's own fetch, same origin, session cookie only,
 * an empty JSON body. A failure keeps its status and the code of its body (a 401 that says the
 * session ended reads differently from one that never had a session); an answer without a JSON
 * body is a failure, never a started work.
 */
export function startWorkCall(transport: typeof fetch = browserTransport): StartWorkTransport {
  return async (assignmentId) => {
    try {
      const path = `/api/v1/assignments/${encodeURIComponent(assignmentId)}/start`;
      const response = await transport(new URL(path, globalThis.location.origin), {
        method: "POST",
        redirect: "manual",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      if (response.status >= 400) return { ok: false, status: response.status, code: await errorCodeOf(response) };
      const type = response.headers.get("content-type") ?? "";
      if (!type.startsWith("application/json")) return { ok: false, status: 0, code: "unexpected" };
      return { ok: true, status: response.status, body: await response.json() };
    } catch {
      return { ok: false, status: 0, code: "unexpected" };
    }
  };
}

/**
 * WEB-1304 (plan M7.10): the student's portable record, student.portable-record-second.get. The answer is a
 * file, not JSON, so createApi does not read it; the path and the id's shape come from the contract
 * and the caller (client/portable-record.ts) reads the answer. The id is a path segment, encoded.
 */
const PORTABLE_RECORD = migrationContracts["student.portable-record-second.get"];

export type PortableRecordTransport = (submissionId: string) => Promise<Response>;

export function portableRecordCall(transport: typeof fetch = browserTransport, baseUrl: string = globalThis.location.origin): PortableRecordTransport {
  return (submissionId) => transport(new URL(PORTABLE_RECORD.path.replace("{submissionId}", encodeURIComponent(submissionId)), baseUrl), {
    method: PORTABLE_RECORD.method,
    redirect: "manual",
    credentials: "same-origin",
  });
}

/** Whether an id is one the contract's params accept (a UUID). */
export function portableRecordIdFits(submissionId: string): boolean {
  return matchesSchema(PORTABLE_RECORD.params as Schema, { submissionId });
}

/**
 * WEB-1302B (SRV-1308): the student's one-time download, student.data-export.get. The answer is
 * a file, which createApi does not read, so the path comes from the contract and the caller
 * (client/student-data-export.ts) reads the answer. The token is a path segment, encoded, and no
 * session is sent.
 */
const STUDENT_DATA_DOWNLOAD = migrationContracts["student.data-export.get"].path;

export type StudentDataDownloadTransport = (token: string) => Promise<Response>;

export function studentDataDownloadCall(transport: typeof fetch = browserTransport, baseUrl: string = globalThis.location.origin): StudentDataDownloadTransport {
  return (token) => transport(new URL(STUDENT_DATA_DOWNLOAD.replace("{token}", encodeURIComponent(token)), baseUrl), {
    method: "GET",
    redirect: "manual",
    credentials: "omit",
  });
}

/**
 * ED-10 (NF2-P10): student.assistant-request.post. The server requires an Idempotency-Key header,
 * which createApi does not send, so the path comes from the contract and the caller
 * (host/editor/assistant-chat) reads the answer with responseMatches. The same key repeats a retry
 * of the same question; a new question gets a new key.
 */
const ASSISTANT_REQUEST = migrationContracts["student.assistant-request.post"];

export type AssistantRequestTransport = (body: unknown, idempotencyKey: string) => Promise<Response>;

export function assistantRequestCall(transport: typeof fetch = browserTransport, baseUrl: string = globalThis.location.origin): AssistantRequestTransport {
  return (body, idempotencyKey) => transport(new URL(ASSISTANT_REQUEST.path, baseUrl), {
    method: ASSISTANT_REQUEST.method,
    redirect: "manual",
    cache: "no-store",
    credentials: "same-origin",
    headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
    body: JSON.stringify(body),
  });
}

export type LibraryHit = { title: string; url: string; authors: string; doi: string };

/** Called by the host route only. No cookie crosses the library boundary. */
export async function libraryLookup(input: string, token: string): Promise<LibraryHit[] | null> {
  try {
    const response = await fetch("https://ductura-library-26358956.onrender.com/v1/search", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ q: input.trim() }),
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!Array.isArray(data)) return null;
    const hits: LibraryHit[] = [];
    for (const row of data.slice(0, 12)) {
      if (typeof row?.title !== "string" || typeof row.url !== "string" || !row.url.startsWith("https://")) continue;
      hits.push({ title: row.title, url: row.url, authors: typeof row.authors === "string" ? row.authors : "",
        doi: typeof row.doi === "string" ? row.doi : "" });
    }
    return hits;
  } catch { return null; }
}

export async function searchLibrary(input: string, base: string): Promise<LibraryHit[] | null> {
  const response = await browserTransport(new URL(base + "/knjiznica/pretraga", globalThis.location.origin), {
    method: "POST", cache: "no-store", credentials: "same-origin", redirect: "error",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: input }),
  });
  return response.ok ? response.json() : null;
}

/** One-use, same-origin archive. Never put the download token in history or storage. */
export async function downloadOwnData(): Promise<Blob> {
  const request = await createApi()("profile.my-data-exports.post", { params: undefined, query: undefined, body: {} });
  if (!request.ok) throw new Error(request.code);
  const path = migrationContracts["profile.my-data-export.get"].path.replace("{token}", encodeURIComponent(request.body.token));
  const result = await browserTransport(path, { redirect: "error", cache: "no-store", credentials: "same-origin" });
  if (!result.ok || !result.headers.get("content-type")?.startsWith("application/zip")) throw new Error("archive");
  return result.blob();
}
