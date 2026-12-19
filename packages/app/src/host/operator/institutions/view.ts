import type { Institution, InstitutionsData, OnboardingEvent } from "./read";

const time = (iso: string) => Date.parse(iso);

/** Newest institution first. */
export const sortInstitutions = (list: readonly Institution[]): Institution[] => [...list].sort((a, b) => time(b.createdAt) - time(a.createdAt));

/** Newest event first. */
export const sortEvents = (list: readonly OnboardingEvent[]): OnboardingEvent[] => [...list].sort((a, b) => time(b.at) - time(a.at));

export const isEmpty = (data: InstitutionsData) => data.institutions.length === 0;

export type Onboarding = { admin: boolean; branded: boolean; done: number; total: 3 };
/** The state of onboarding from what the server lists: created is always true for a listed institution. */
export function onboardingOf(institution: Institution): Onboarding {
  const admin = institution.administrators > 0;
  return { admin, branded: institution.branded, done: 1 + Number(admin) + Number(institution.branded), total: 3 };
}

export type Draft = {
  slug: string; displayName: string; aaiHomeOrg: string;
  studentSeats: string; teacherSeats: string; networkEngineerSeats: string; institutionAdminSeats: string;
  adminId: string; shortLabel: string;
};
export const EMPTY_DRAFT: Draft = { slug: "", displayName: "", aaiHomeOrg: "", studentSeats: "0", teacherSeats: "0", networkEngineerSeats: "0", institutionAdminSeats: "1", adminId: "", shortLabel: "" };

export type DraftField = keyof Draft;
const SLUG = /^[a-z0-9-]{2,32}$/;
const HOME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const SEAT = /^\d{1,7}$/;
const seatOk = (v: string) => SEAT.test(v) && Number(v) <= 1_000_000;

/** The server's own limits, checked before sending; the server still decides. Returns the fields that are wrong. */
export function invalidFields(d: Draft, step: 0 | 1 | 2 | 3): DraftField[] {
  const bad: DraftField[] = [];
  if (step === 0) {
    if (!SLUG.test(d.slug)) bad.push("slug");
    const name = d.displayName;
    if (name === "" || name.length > 200 || name !== name.trim()) bad.push("displayName");
    if (d.aaiHomeOrg.length < 3 || d.aaiHomeOrg.length > 253 || !HOME.test(d.aaiHomeOrg)) bad.push("aaiHomeOrg");
  }
  if (step === 1) {
    for (const f of ["studentSeats", "teacherSeats", "networkEngineerSeats", "institutionAdminSeats"] as const) if (!seatOk(d[f])) bad.push(f);
  }
  if (step === 2 && (d.adminId === "" || d.adminId.length > 255 || /\s/.test(d.adminId))) bad.push("adminId");
  if (step === 3 && d.shortLabel !== "" && (d.shortLabel.length > 6 || d.shortLabel !== d.shortLabel.trim())) bad.push("shortLabel");
  return bad;
}

/** A fresh reference for one step of one onboarding; the same reference is reused when the step is repeated, so the server sees one request. */
export const newRef = (step: string): string => `web-${step}-${globalThis.crypto.randomUUID()}`;
