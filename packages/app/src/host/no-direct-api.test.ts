// ARH-G2: page code reaches the generated client (createApi) through its own types. A double cast over it
// (`createApi(...) as unknown as XCall`) throws that typing away, so a new one fails here. The scan walks every
// subfolder of packages/app/src and of the shared src/; tests are left out (a test stub may widen on purpose, see
// shared/api-call-stub.ts). The same holds one step later, over a client passed in as an argument
// (`call as unknown as XCall`), and, since ARH-W1, over anything named like the client, whatever the target type is
// called. Every spelling of the cast counts: `as unknown as X`, `as any as X`, `as never` and `<X><unknown>`.
// Known limits: a client held under another name (`const read = createApi(); read as unknown as XCall`) and a cast
// over an argument of the call (`createApi()(id as never, input as never)`) are not seen.
// ALLOWED names the only exception and its reason.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const REPO = join(import.meta.dirname, "../../../..");
/** The app's own code and the shared code it imports. */
const ROOTS = [join(REPO, "packages/app/src"), join(REPO, "src")] as const;
const CLIENT_BEFORE = /\bcreateApi\b[^;\n]*(?:\n[^;\n]*){0,2}$/;
const CALL_AFTER = /^\s+[\w.]*Call\b/;

const CAST = /\bas\s+(?:(?:unknown|any)\s+as|never)\b/g;
/** `as never` counts only right after the closed call: `createApi()(id as never)` widens an argument, not the client. */
const CLIENT_RIGHT_BEFORE = /\bcreateApi\((?:[^()]|\([^()]*\))*\)[\s)]*$/;
/** The same cast written in front: `<XCall><unknown>createApi()`, `<never>createApi()`. */
const PREFIX = String.raw`(?:>\s*<(?:unknown|any)>[\s(]*|<never>\s*)`;
const PREFIX_OVER_CLIENT = new RegExp(String.raw`${PREFIX}createApi\b`, "g");

/** Double casts over createApi() (up to two lines above) or to a call type (`…Call`). */
export const countCasts = (source: string): number =>
  (source.match(PREFIX_OVER_CLIENT)?.length ?? 0) + [...source.matchAll(CAST)].filter(({ index, 0: cast }) => {
    const before = source.slice(Math.max(0, index - 1000), index);
    if (cast.endsWith("never")) return CLIENT_RIGHT_BEFORE.test(before);
    return CLIENT_BEFORE.test(before) || CALL_AFTER.test(source.slice(index + cast.length));
  }).length;

// Only a name that reads as the client (call, api, client, or ending in Call, Api, Client) counts, so a cast over
// an answer, an editor state or a DOM node is no hit. `openapi` is the contract JSON, not a client.
const CLIENT_NAME = String.raw`(?!openapi\b|createApi\b)(?:\w*[cC]all|\w*[aA]pi|\w*[cC]lient)`;
const CAST_OVER_CALL = new RegExp(String.raw`\b${CLIENT_NAME}\s+${CAST.source}|${PREFIX}(?:\w+\.)*${CLIENT_NAME}\b`, "g");

export const countCallCasts = (source: string): number => source.match(CAST_OVER_CALL)?.length ?? 0;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name) ? [path] : [];
  });

/**
 * The only casts allowed, each with its reason. A new page never goes here: it takes its call as ApiCall
 * (shared/api-call.ts). An entry that no longer matches the code fails too.
 */
const ALLOWED: readonly { readonly path: string; readonly client: number; readonly call: number; readonly why: string }[] = [
  {
    path: "src/components/student/mentored-assignments.ts",
    client: 1,
    call: 2,
    why: "withMentoredAssignments returns whatever client type it was given; it wraps an argument, not createApi()",
  },
];
const allowed = (kind: "client" | "call"): Record<string, number> =>
  Object.fromEntries(ALLOWED.map((site) => [site.path, site[kind]]));

const sites = (count: (source: string) => number): Record<string, number> =>
  Object.fromEntries(
    ROOTS.flatMap((root) => sourceFiles(root))
      .map((path) => [relative(REPO, path).split("\\").join("/"), count(readFileSync(path, "utf8"))] as const)
      .filter(([, hits]) => hits > 0),
  );

describe("no double cast over createApi (ARH-G2)", () => {
  const found = sites(countCasts);

  it("reads both roots with their subfolders, the editor and the bell included", () => {
    const read = ROOTS.flatMap((root) => sourceFiles(root)).map((path) => relative(REPO, path).split("\\").join("/"));
    for (const path of [
      "packages/app/src/host/editor/work/review/ReviewHost.tsx",
      "packages/app/src/host/shell/notifications/ShellNotifications.tsx",
      "packages/app/src/host/institution/origin-thresholds/OriginThresholdsPage.tsx",
      "src/client/mentorship.ts",
      "src/components/editor/diff/comparison-read.ts",
    ]) expect(read).toContain(path);
  });

  it("finds no cast but the allowed ones, and no allowed entry is stale", () => {
    expect(found).toEqual(allowed("client"));
  });

  it("allows nothing in the app itself", () => {
    expect(ALLOWED.filter(({ path }) => path.startsWith("packages/app/"))).toEqual([]);
    expect(ALLOWED).toHaveLength(1);
  });

  it("catches the cast over a client passed in, and leaves other casts alone", () => {
    expect(countCasts("readSecond(call as unknown as SecondCall, id)")).toBe(1);
    expect(countCasts("a(createApi() as unknown as ACall),\nb(createApi() as unknown as BCall),")).toBe(2);
    expect(countCasts("const view = body as unknown as Overview;")).toBe(0);
  });

  it("catches the one-line and the wrapped form", () => {
    expect(countCasts("const call = createApi() as unknown as XCall;")).toBe(1);
    expect(countCasts("const call = ((...args: unknown[]) => createApi()(...args)) as unknown as XCall;")).toBe(1);
    expect(countCasts("const call = createApi({\n  baseUrl,\n}) as unknown as XCall;")).toBe(1);
    expect(countCasts("const call: XCall = createApi();")).toBe(0);
  });

  it("catches every other spelling of the same cast", () => {
    expect(countCasts("const call = createApi() as any as XCall;")).toBe(1);
    expect(countCasts("const call: XCall = createApi() as never;")).toBe(1);
    expect(countCasts("const call = <XCall><unknown>createApi();")).toBe(1);
    expect(countCasts("const call = <XCall><any>(createApi());")).toBe(1);
    expect(countCasts("const call: XCall = <never>createApi();")).toBe(1);
    expect(countCasts("const read = useMemo<unknown>(createApi, []);")).toBe(0);
    expect(countCasts("const call: XCall = (createApi({ fetchImpl: fake() })) as never;")).toBe(1);
    expect(countCasts("const view = body as never;")).toBe(0);
    expect(countCasts("await createApi()(id as never, input as never)")).toBe(0);
  });
});

describe("no double cast over a typed call (ARH-W1)", () => {
  it("finds no cast but the allowed ones, and no allowed entry is stale", () => {
    expect(sites(countCallCasts)).toEqual(allowed("call"));
  });

  it("catches a call, a prop and the wrapped form", () => {
    expect(countCallCasts("const read = call as unknown as ReadCall;")).toBe(1);
    expect(countCallCasts("useRead(props.call as unknown as ReadCall)")).toBe(1);
    expect(countCallCasts("(studentApi as unknown as A, httpClient as unknown as B)")).toBe(2);
    expect(countCallCasts("const read = call\n  as unknown as ReadCall;")).toBe(1);
    expect(countCallCasts("(call as any as ReadCall, props.api as never)")).toBe(2);
    expect(countCallCasts("(<ReadCall><unknown>call, <ReadCall><unknown>props.client)")).toBe(2);
  });

  it("leaves other casts alone", () => {
    expect(countCallCasts("const read: ReadCall = call;")).toBe(0);
    expect(countCallCasts("const contract = openapi as unknown as Contract;")).toBe(0);
    expect(countCallCasts("answer as unknown as Course")).toBe(0);
    expect(countCallCasts("editor.state as unknown as EditorState")).toBe(0);
    expect(countCallCasts("call as ReadCall")).toBe(0);
    expect(countCallCasts("const call = createApi() as unknown as XCall;")).toBe(0);
  });
});
