// ARH-G2: page code reaches the generated client (createApi) through its own types. A double cast over it
// (`createApi(...) as unknown as XCall`) throws that typing away, so a new one fails here. The scan walks every
// subfolder of src/host; tests are left out (a test stub may widen on purpose, see shared/api-call-stub.ts).
// The same holds one step later, over a client passed in as an argument (`call as unknown as XCall`).
// REMAINING lists the sites still to convert, grouped by why they are still there. It may only shrink: a new file,
// a higher count or a stale entry fails, and MOST_ALLOWED keeps a new entry from being written in.
// ARH-W1: CALL_BASELINE is the same rule outside the editor for anything named like the client, whatever the target
// type is called. It is empty and stays empty.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = import.meta.dirname;
const CLIENT_BEFORE = /\bcreateApi\b[^;\n]*(?:\n[^;\n]*){0,2}$/;
const CALL_AFTER = /^\s+[\w.]*Call\b/;

/** Double casts over createApi() (up to two lines above) or to a call type (`…Call`). */
export const countCasts = (source: string): number =>
  [...source.matchAll(/\bas unknown as\b/g)].filter(({ index, 0: cast }) =>
    CLIENT_BEFORE.test(source.slice(Math.max(0, index - 1000), index)) || CALL_AFTER.test(source.slice(index + cast.length))).length;

// Only a name that reads as the client (call, api, client, or ending in Call, Api, Client) counts, so a cast over
// an answer, an editor state or a DOM node is no hit.
const CAST_OVER_CALL = /\b(?:\w*[cC]all|\w*[aA]pi|\w*[cC]lient)\s+as\s+unknown\s+as\b/g;

export const countCallCasts = (source: string): number => source.match(CAST_OVER_CALL)?.length ?? 0;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name) ? [path] : [];
  });

const REMAINING: readonly { readonly why: string; readonly sites: Readonly<Record<string, number>> }[] = [
  {
    why: "Lab-editor owns the editor pages",
    sites: {
      "editor/assistant-chat/declaration-attach.ts": 1,
      "editor/bibliography/import/LiteratureIo.tsx": 1,
      "editor/citation-styles/use-institution-style.ts": 1,
      "editor/left/FacultyExamTerms.tsx": 1,
      "editor/left/LeftSectionsHost.tsx": 1,
      "editor/proof-requests/proof-requests.ts": 1,
      "editor/proof-requests/recommended-sources.ts": 1,
      "editor/right/MentorCompare.tsx": 1,
      "editor/sources-mention/required-literature.ts": 1,
      "editor/work/review/ReviewHost.tsx": 1,
      "editor/work-history/WorkHistoryHost.tsx": 1,
    },
  },
  {
    why: "the notification bell is being changed in an open PR",
    sites: {
      "shell/notifications/ShellNotifications.tsx": 2,
    },
  },
];
/** The sum over REMAINING. Lower it with every converted site; it never goes up. */
const MOST_ALLOWED = 13;
const BASELINE: Readonly<Record<string, number>> = Object.assign({}, ...REMAINING.map((group) => group.sites));

const CALL_BASELINE: Readonly<Record<string, number>> = {};

const sites = (count: (source: string) => number): Record<string, number> =>
  Object.fromEntries(
    sourceFiles(ROOT)
      .map((path) => [relative(ROOT, path).split("\\").join("/"), count(readFileSync(path, "utf8"))] as const)
      .filter(([, hits]) => hits > 0),
  );

describe("no double cast over createApi (ARH-G2)", () => {
  const found = sites(countCasts);

  it("reads subfolders", () => {
    expect(sourceFiles(ROOT).some((path) => relative(ROOT, path).split(/[\\/]/).length > 3)).toBe(true);
  });

  it("finds no site beyond the baseline, and the baseline holds no stale entry", () => {
    expect(found).toEqual(BASELINE);
  });

  it("only shrinks: the sites left add up to the allowed number, each file once", () => {
    const counts = REMAINING.flatMap((group) => Object.values(group.sites));
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(MOST_ALLOWED);
    expect(counts).toHaveLength(Object.keys(BASELINE).length);
  });

  it("keeps the converted admin and threshold pages off the baseline", () => {
    const converted = Object.keys(BASELINE).filter((path) => /^institution\/(course-openings|deletion-requests|faculty-exam-terms|faculty-settings|guide|institution-config|isvu|legal-addendum|mentor-workload|milestone-template|new-year|origin-thresholds|pending|thesis-overview|work-template)\//.test(path));
    expect(converted).toEqual([]);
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
});

describe("no double cast over a typed call outside the editor (ARH-W1)", () => {
  it("finds no site beyond the baseline, and the baseline holds no stale entry", () => {
    const found = Object.entries(sites(countCallCasts)).filter(([path]) => !path.startsWith("editor/"));
    expect(Object.fromEntries(found)).toEqual(CALL_BASELINE);
  });

  it("catches a call, a prop and the wrapped form", () => {
    expect(countCallCasts("const read = call as unknown as ReadCall;")).toBe(1);
    expect(countCallCasts("useRead(props.call as unknown as ReadCall)")).toBe(1);
    expect(countCallCasts("(studentApi as unknown as A, httpClient as unknown as B)")).toBe(2);
    expect(countCallCasts("const read = call\n  as unknown as ReadCall;")).toBe(1);
  });

  it("leaves other casts alone", () => {
    expect(countCallCasts("const read: ReadCall = call;")).toBe(0);
    expect(countCallCasts("answer as unknown as Course")).toBe(0);
    expect(countCallCasts("editor.state as unknown as EditorState")).toBe(0);
    expect(countCallCasts("call as ReadCall")).toBe(0);
    expect(countCallCasts("const call = createApi() as unknown as XCall;")).toBe(0);
  });
});
