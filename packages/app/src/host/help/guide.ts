// UPUTE-NASTAVNIK-ADMIN: the shape of an in-app guide and where each role's guide lives. Pure data and
// functions; the page is HelpGuidePage.tsx. A guide only explains pages that exist: its links are checked
// against the routes (guide.test.ts) and every label it quotes against the catalogue of its page.
import type { ShellRole } from "../../../../../src/components/index.ts";
import { GUIDE_AGAIN } from "../../../../../src/components/shell/nav.ts";

/** A page of the app a section points to; `href` is the app's own path, without the base. */
export type GuideLink = { readonly href: string; readonly label: string };

export type GuideSection = {
  readonly id: string;
  readonly title: string;
  readonly intro: string;
  readonly steps: readonly string[];
  readonly links?: readonly GuideLink[];
};

export type GuideGroup = { readonly id: string; readonly title: string; readonly sections: readonly GuideSection[] };

export type Guide = { readonly title: string; readonly lead: string; readonly groups: readonly GuideGroup[] };

export const TEACHER_GUIDE = "/nastavnik/upute";
export const ADMIN_GUIDE = "/ustanova/upute";
const TEACHER_HOME = "/nastavnik/moji-kolegiji";
const ADMIN_HOME = "/ustanova/pregled";

/** The guide of a shell role, for the rail's foot; a student has the public help and the first-visit guide instead. */
export function guideHref(role: ShellRole | null): string | null {
  if (role === "teacher") return TEACHER_GUIDE;
  if (role === "admin") return ADMIN_GUIDE;
  return null;
}

/** The names of the guides in the interface language (the app's page catalogue); `guideAgain` is the student's first-visit guide shown once more. */
export type GuideNames = { readonly teacherGuide: string; readonly adminGuide: string; readonly guideAgain: string };

/** STE-NOV-4: the student's first-visit guide once more, the same address as "Ponovi vodič" in "Ostalo". */
export const STUDENT_GUIDE_AGAIN = `/student/moji-zadaci?${GUIDE_AGAIN}=1`;

/** The rail's foot link to the role's guide (none without a guide), its href made by the host's `link`. */
export function guideLink(role: ShellRole | null, link: (path: string) => string, names: GuideNames): readonly GuideLink[] {
  // ZAJ-2: the teacher's and the administrator's first-visit tour once more, on their own home.
  if (role === "teacher") return [{ href: link(TEACHER_GUIDE), label: names.teacherGuide }, { href: link(`${TEACHER_HOME}?${GUIDE_AGAIN}=1`), label: names.guideAgain }];
  if (role === "admin") return [{ href: link(ADMIN_GUIDE), label: names.adminGuide }, { href: link(`${ADMIN_HOME}?${GUIDE_AGAIN}=1`), label: names.guideAgain }];
  if (role === "student") return [{ href: link(STUDENT_GUIDE_AGAIN), label: names.guideAgain }];
  return [];
}

/** Every link of a guide, in reading order. */
export function guideLinks(guide: Guide): readonly GuideLink[] {
  return guide.groups.flatMap((g) => g.sections.flatMap((s) => s.links ?? []));
}

/** The labels a guide quotes from the interface, „like this”, in reading order. */
export function quotedLabels(guide: Guide): readonly string[] {
  const text = guide.groups.flatMap((g) => g.sections.flatMap((s) => [s.intro, ...s.steps])).join("\n");
  return [...text.matchAll(/„([^”]+)”/gu)].map((m) => m[1]!);
}
