"use client";

import { RowAction } from "../RowAction";
import type { UserRole } from "../users/users";
import { ROLES } from "../users/users";
import type { Refused } from "./appointments";
import { appointmentMessages } from "./messages.hr";

const t = appointmentMessages.picker;

/** `detail` tells apart people of the same name: their roles, or for an appointed engineer the day of the appointment. */
export type Person = { readonly id: string; readonly name: string; readonly detail: string };
export const labelOf = (person: Person): string => (person.detail === "" ? person.name : `${person.name} (${person.detail})`);
/** Two people with the same key look the same on the screen. */
export const keyOf = (person: Person): string => labelOf(person).replace(/\s+/gu, " ").toLocaleLowerCase("hr");
export const rolesText = (roles: readonly UserRole[]): string => ROLES.filter((role) => roles.includes(role)).map((role) => t.roles[role]).join(", ");
export const countByKey = (people: readonly Person[]): ReadonlyMap<string, number> => {
  const seen = new Map<string, number>();
  for (const person of people) seen.set(keyOf(person), (seen.get(keyOf(person)) ?? 0) + 1);
  return seen;
};

/** Above this many lines the people who cannot be chosen are counted, not listed. */
const LISTED = 5;

/** The people found who cannot be chosen, because the screen does not tell which person it would be. */
export function BlockedPeople({ people }: { people: readonly { readonly person: Person; readonly reason: keyof typeof t.reason }[] }) {
  if (people.length === 0) return null;
  const lines = new Map<string, { label: string; reason: string; count: number }>();
  for (const { person, reason } of people) {
    lines.set(keyOf(person), { label: labelOf(person), reason: t.reason[reason], count: (lines.get(keyOf(person))?.count ?? 0) + 1 });
  }
  if (lines.size > LISTED) return <p>{t.blockedMany.replace("{count}", String(people.length))}</p>;
  return (
    <div>
      <p>{t.blocked}</p>
      <ul>
        {[...lines].map(([key, one]) => (
          <li key={key}>{one.label}: {one.reason}{one.count > 1 ? `, ${t.count.replace("{count}", String(one.count))}` : ""}.</li>
        ))}
      </ul>
    </div>
  );
}

/** A 403: what the second factor still asks, with the way to the code where the code is what is missing. */
export function RefusedRead({ gate, onCode }: { gate: Refused["gate"]; onCode: () => void }) {
  return (
    <div role="alert">
      <p>{appointmentMessages.refused[gate]}</p>
      {gate === "code" ? <RowAction opens onClick={onCode}>{appointmentMessages.byCode}</RowAction> : null}
    </div>
  );
}
