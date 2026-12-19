// WEB-MENTOR-OPTEREC: the pure rules of the mentor workload list. The server's answer is parsed by hand: a wrong
// shape is "unavailable", never an empty list. The list has no grade and no rank; the order is the server's.
export type PersonName = { readonly givenName: string; readonly familyName: string };
export type MentorLoad = { readonly mentorId: string; readonly name: PersonName | null; readonly mentees: number; readonly awaitingReview: number };
export type Workload = { readonly asOf: string; readonly mentors: readonly MentorLoad[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const count = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

function parseName(v: unknown): PersonName | null | undefined {
  if (v === null) return null;
  return isObj(v) && typeof v.givenName === "string" && typeof v.familyName === "string" ? { givenName: v.givenName, familyName: v.familyName } : undefined;
}

/** The answer, or null when its shape is not the contract's. */
export function parseWorkload(body: unknown): Workload | null {
  if (!isObj(body) || typeof body.asOf !== "string" || Number.isNaN(Date.parse(body.asOf)) || !Array.isArray(body.mentors)) return null;
  const mentors: MentorLoad[] = [];
  for (const m of body.mentors) {
    if (!isObj(m) || typeof m.mentorId !== "string" || !count(m.mentees) || !count(m.awaitingReview)) return null;
    const name = parseName(m.name);
    if (name === undefined) return null;
    mentors.push({ mentorId: m.mentorId, name, mentees: m.mentees, awaitingReview: m.awaitingReview });
  }
  return { asOf: body.asOf, mentors };
}

export const nameText = (name: PersonName | null, fallback: string) => (name === null ? fallback : `${name.givenName} ${name.familyName}`);
