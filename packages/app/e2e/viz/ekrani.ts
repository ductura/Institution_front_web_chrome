// VIZ alat: the screens of a pass, each once (ED-60). A screen that later joined the a11y list
// (as "nastavnik: usporedba verzija" did) stays in EXTRA too; without this Playwright refuses the
// whole pass for a duplicate test title and no shot is taken.

/** What the pass needs of a screen; e2e/a11y/screens.ts has the full type. */
type Named = { readonly name: string };

/** The a11y list, then each EXTRA screen whose name the a11y list does not have. */
export function pairScreens<S extends Named>(a11y: readonly S[], extra: readonly S[]): readonly S[] {
  const names = new Set(a11y.map((s) => s.name));
  return [...a11y, ...extra.filter((s) => !names.has(s.name))];
}

// WEB-PR-SNIMKE: which screens of e2e/a11y/screens.ts a PR touches, from its list of changed files
// (git diff --name-only origin/main...HEAD). Pure, so node --test reads it; odaberi.ts feeds it.

/** A screen as read from screens.ts: name, route and the role whose session opens it (null: public). */
export type Zaslon = { readonly name: string; readonly path: string; readonly role: string | null };

export type Odabir = {
  /** The screens to shoot; `novo` when the base has no screen of that name (nothing to shoot "before"). */
  readonly ekrani: readonly (Zaslon & { readonly novo: boolean })[];
  /** Why they were chosen: "svi" (shared code changed), "podrucje" (an area changed) or "nema" (no UI change). */
  readonly razlog: "svi" | "podrucje" | "nema";
  /** The changed files that decided the choice, for the report. */
  readonly datoteke: readonly string[];
};

const POSTAVE = "packages/app/src/host/";
/** Code every screen is built from: a change anywhere in it can move every screen. */
const SVI = [
  /^packages\/ui\//, /^packages\/editor-core\//, /^src\/components\//, /^locales\//,
  /^packages\/app\/src\/i18n\//, /^src\/lib\/i18n\//,
  /^packages\/app\/app\//, /^packages\/app\/src\/(routes|text|bases|ErrorBoundary)\./,
  new RegExp(`^${POSTAVE}(Host|SignedInHost|context|ljuska-po-ekranu|pages|ProblemReportHelp|SignOut)\\.`),
  new RegExp(`^${POSTAVE}(shell|states|shared)/`),
] as const;
/** Not part of what a screen shows: tests, e2e, docs, workflows, fakes. */
const NIJE_SUCELJE = /(\.(test|spec|viz|pp)\.[cm]?[jt]sx?$)|(^|\/)(e2e|tests|test-fakes|docs|scripts|\.github)\//;
const IZVOR = /\.(tsx?|css|json)$/;

/** Area folder → the screens it draws, by a path fragment. A folder not listed draws every screen of its role. */
const PODRUCJA: readonly { readonly prefiks: string; readonly uloga: (r: string | null) => boolean; readonly put?: readonly string[] }[] = [
  { prefiks: `${POSTAVE}student/courses/`, uloga: (r) => r === "student", put: ["/student/moji-kolegiji", "/student/moji-radovi", "/student/upis-u-kolegij"] },
  { prefiks: `${POSTAVE}student/work-deletion/`, uloga: (r) => r === "student", put: ["/student/moji-radovi"] },
  { prefiks: `${POSTAVE}student/enrol/`, uloga: (r) => r === "student", put: ["/student/upis-u-kolegij"] },
  { prefiks: `${POSTAVE}student/practice-journal/`, uloga: (r) => r === "student", put: ["dnevnik-prakse"] },
  { prefiks: `${POSTAVE}student/access-log/`, uloga: (r) => r === "student", put: ["dnevnik-pristupa"] },
  { prefiks: `${POSTAVE}student/questionnaire/`, uloga: (r) => r === "student", put: ["upitnici"] },
  { prefiks: `${POSTAVE}student/deadlines-calendar/`, uloga: (r) => r === "student", put: ["rokovi-u-kalendar"] },
  { prefiks: `${POSTAVE}student/submission`, uloga: (r) => r === "student", put: ["/predaja"] },
  { prefiks: `${POSTAVE}student/work-team/`, uloga: (r) => r === "student", put: ["/moj-tim"] },
  { prefiks: `${POSTAVE}student/mentorship-request/`, uloga: (r) => r === "student", put: ["/zahtjev-za-mentorstvo"] },
  { prefiks: `${POSTAVE}student/WorkEditorPage`, uloga: (r) => r === "student", put: ["/student/radni-prostor"] },
  { prefiks: `${POSTAVE}editor/`, uloga: (r) => r === "student", put: ["/student/radni-prostor"] },
  { prefiks: `${POSTAVE}slides/`, uloga: (r) => r === "student", put: ["/student/radni-prostor"] },
  { prefiks: `${POSTAVE}thesis/`, uloga: (r) => r === "student", put: ["/student/radni-prostor"] },
  { prefiks: `${POSTAVE}teacher/merlin/`, uloga: (r) => r === "teacher", put: ["/merlin"] },
  { prefiks: `${POSTAVE}teacher/mentorships/`, uloga: (r) => r === "teacher", put: ["/radovi-uz-mentora"] },
  { prefiks: `${POSTAVE}teacher/practice-journal/`, uloga: (r) => r === "teacher", put: ["dnevnik-prakse"] },
  { prefiks: `${POSTAVE}teacher/course-aggregate/`, uloga: (r) => r === "teacher", put: ["/zbirni-pregled"] },
  { prefiks: `${POSTAVE}teacher/submissions/`, uloga: (r) => r === "teacher", put: ["/predaje", "/predaja"] },
  { prefiks: `${POSTAVE}teacher/`, uloga: (r) => r === "teacher" },
  { prefiks: `${POSTAVE}student/`, uloga: (r) => r === "student" },
  { prefiks: `${POSTAVE}admin/`, uloga: (r) => r === "institution_admin" },
  { prefiks: `${POSTAVE}institution/`, uloga: (r) => r === "institution_admin" },
  { prefiks: `${POSTAVE}operator/`, uloga: (r) => r === "operator" || r === "network_engineer" || r === "institution_admin", put: ["/operater"] },
  { prefiks: `${POSTAVE}public/`, uloga: (r) => r === null },
  { prefiks: `${POSTAVE}signin/`, uloga: (r) => r === null, put: ["/prijava"] },
  { prefiks: `${POSTAVE}analysis/`, uloga: (r) => r === "student", put: ["/statisticka-analiza"] },
];

/**
 * The screens a PR touches. `promijenjeno`: repository-relative paths from git. `ekrani`: the screens of the
 * branch (screens.ts); `bazaImena`: the names the base has, so a screen new on the branch is marked `novo`.
 */
export function zahvaceniEkrani(promijenjeno: readonly string[], ekrani: readonly Zaslon[], bazaImena: ReadonlySet<string>): Odabir {
  const datoteke = promijenjeno.map((f) => f.replace(/\\/g, "/")).filter((f) => IZVOR.test(f) && !NIJE_SUCELJE.test(f));
  const oznaci = (izbor: readonly Zaslon[], razlog: Odabir["razlog"], ds: readonly string[]): Odabir =>
    ({ ekrani: izbor.map((e) => ({ ...e, novo: !bazaImena.has(e.name) })), razlog, datoteke: ds });
  const global = datoteke.filter((f) => SVI.some((re) => re.test(f)));
  if (global.length > 0) return oznaci(ekrani, "svi", global);
  const izabrani = new Set<string>();
  const uzrok: string[] = [];
  for (const f of datoteke) {
    const p = PODRUCJA.find((x) => f.startsWith(x.prefiks));
    if (p === undefined) continue;
    const pogodak = ekrani.filter((e) => p.uloga(e.role) && (p.put === undefined || p.put.some((s) => e.path.includes(s))));
    // A narrowed area that matches nothing (a route the list lacks) falls back to its whole role, never to nothing.
    const uloga = ekrani.filter((e) => p.uloga(e.role));
    for (const e of pogodak.length > 0 ? pogodak : uloga) izabrani.add(e.name);
    uzrok.push(f);
  }
  const izbor = ekrani.filter((e) => izabrani.has(e.name));
  return oznaci(izbor, izbor.length > 0 ? "podrucje" : "nema", uzrok);
}

/** JSON keeps names with commas intact. The original comma-separated form also works for simple names. */
export function rucnaImenaEkrana(ulaz: string): string[] {
  const unos = ulaz.trim();
  if (!unos.startsWith("[")) return unos.split(",").map((ime) => ime.trim()).filter(Boolean);

  let imena: unknown;
  try {
    imena = JSON.parse(unos);
  } catch {
    throw new Error("VIZ_EKRANI: neispravan JSON popis imena ekrana");
  }
  if (!Array.isArray(imena) || !imena.every((ime): ime is string => typeof ime === "string") || imena.some((ime) => ime.trim() === "")) {
    throw new Error("VIZ_EKRANI: očekuje se JSON popis nepraznih imena ekrana");
  }
  return imena;
}

/** Reads the screens out of the text of e2e/a11y/screens.ts (not imported: it pulls in the fake server). */
export function citajEkrane(izvor: string): Zaslon[] {
  return [...izvor.matchAll(/\{\s*name:\s*"([^"]+)",\s*path:\s*("[^"]*"|`[^`]*`),\s*role:\s*(null|"\w+")\s*\}/g)]
    .map((m) => ({ name: m[1]!, path: m[2]!.slice(1, -1), role: m[3] === "null" ? null : m[3]!.slice(1, -1) }));
}
