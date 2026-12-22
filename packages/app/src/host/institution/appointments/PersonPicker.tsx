"use client";

import { Button, Select, TextField } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { goToSignIn } from "@/client/api";

import styles from "../InstitutionPanels.module.css";
import { RowAction } from "../RowAction";
import { matchesSearch, pageCount, readInstitutionUsers, ROLES, type InstitutionUser } from "../users/users";
import { displayName } from "../views";
import { refusal, type Refused } from "./appointments";
import { appointmentMessages } from "./messages.hr";

const t = appointmentMessages.picker;
const fill = (text: string, loaded: number, total: number) => text.replace("{loaded}", String(loaded)).replace("{total}", String(total));

/** `detail` tells apart people of the same name: their roles, or for an appointed engineer the day of the appointment. */
export type Person = { readonly id: string; readonly name: string; readonly detail: string };
export const labelOf = (person: Person): string => (person.detail === "" ? person.name : `${person.name} (${person.detail})`);

const personOf = (user: InstitutionUser): Person => ({
  id: user.personId,
  name: displayName(user.name, "").trim() || appointmentMessages.unnamed,
  detail: ROLES.filter((role) => user.roles.includes(role)).map((role) => t.roles[role]).join(", "),
});
/** Two people with the same key look the same on the screen. */
const keyOf = (user: InstitutionUser): string => labelOf(personOf(user)).replace(/\s+/gu, " ").toLocaleLowerCase("hr");

type Group = keyof typeof t.groups;
/** `total` is null until the first page is read. */
type People = { readonly users: readonly InstitutionUser[]; readonly page: number; readonly total: number | null };
const NOBODY: People = { users: [], page: 0, total: null };
/** Above this many lines the people who cannot be chosen are counted, not listed. */
const LISTED = 5;

/**
 * Chooses one active person of the institution. The server pages by 100 and has no search, so every page is
 * read before anyone can be chosen: a person of the same name and roles may be on the last one, and an administrator's
 * appointment cannot be revoked here.
 */
export function PersonPicker({ excluded, error, value, confirmCode, onPick }: {
  excluded: (user: InstitutionUser) => boolean;
  error?: string;
  value: string;
  /** Asks for the second factor; true once the session holds it. */
  confirmCode: () => Promise<boolean>;
  onPick: (person: Person | null) => void;
}) {
  const [group, setGroup] = useState<Group>("teacher");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<People>(NOBODY);
  const [state, setState] = useState<{ kind: "loading" | "ready" | "failed" } | Refused>({ kind: "loading" });
  const ticket = useRef(0);

  /** Reads the pages after `before`, to the last one. */
  const load = async (of: Group, before: People) => {
    const mine = ++ticket.current;
    setState({ kind: "loading" });
    let now = before;
    for (;;) {
      const page = now.page + 1;
      const read = await readInstitutionUsers({ page, state: "active", ...(of === "teacher" ? { role: "teacher" } : {}) });
      if (mine !== ticket.current) return;
      if (read.kind === "signedOut") return goToSignIn(window.location.pathname);
      if (read.kind === "denied") {
        const refused = await refusal();
        if (mine === ticket.current) setState(refused);
        return;
      }
      if (read.kind !== "ok") return setState({ kind: "failed" });
      const { users, total } = read.value;
      const known = new Set(now.users.map((user) => user.personId));
      const last = page >= pageCount(total);
      const next = { users: [...now.users, ...users.filter((user) => !known.has(user.personId))], page, total };
      // The list changed between two pages, so someone may have been skipped: the next try starts from the first page.
      if ((now.total !== null && now.total !== total) || (last && next.users.length !== total)) {
        setPeople(NOBODY);
        return setState({ kind: "failed" });
      }
      now = next;
      setPeople(now);
      if (last) return setState({ kind: "ready" });
    }
  };
  const open = (of: Group) => {
    setGroup(of);
    setPeople(NOBODY);
    onPick(null);
    void load(of, NOBODY);
  };
  useEffect(() => {
    void load("teacher", NOBODY);
    return () => { ticket.current += 1; };
  }, []);

  const ready = state.kind === "ready";
  const seen = new Map<string, number>();
  for (const user of people.users) seen.set(keyOf(user), (seen.get(keyOf(user)) ?? 0) + 1);
  const blockOf = (user: InstitutionUser): keyof typeof t.reason | null => {
    if (displayName(user.name, "").trim() === "") return "nameless";
    return (seen.get(keyOf(user)) ?? 0) > 1 ? "twin" : null;
  };
  const shown = ready ? people.users.filter((user) => !excluded(user) && matchesSearch(user, query)) : [];
  const free = shown.filter((user) => blockOf(user) === null);
  const blocked = new Map<string, { label: string; reason: string; count: number }>();
  for (const user of shown) {
    const reason = blockOf(user);
    if (reason === null) continue;
    const before = blocked.get(keyOf(user));
    blocked.set(keyOf(user), { label: labelOf(personOf(user)), reason: t.reason[reason], count: (before?.count ?? 0) + 1 });
  }
  const unclear = [...blocked.values()].reduce((sum, one) => sum + one.count, 0);
  return (
    <>
      <Select label={t.group} value={group} onChange={(event) => open(event.target.value === "all" ? "all" : "teacher")}
        options={[{ value: "teacher", label: t.groups.teacher }, { value: "all", label: t.groups.all }]} />
      <TextField label={t.search} value={query} onChange={(event) => { setQuery(event.target.value); onPick(null); }} />
      <div>
        <Select label={appointmentMessages.person} placeholder={t.placeholder} value={value} busy={state.kind === "loading"} error={error}
          options={free.map((user) => ({ value: user.personId, label: labelOf(personOf(user)) }))}
          onChange={(event) => {
            const user = free.find((one) => one.personId === event.target.value);
            onPick(user === undefined ? null : personOf(user));
          }} />
        <div role="status" className={styles.pickerState}>
          {state.kind === "loading" ? <p>{t.loading}</p> : null}
          {ready && shown.length === 0 ? <p>{t.none}</p> : null}
        </div>
        {/* Outside the live region: the count changes with every page. */}
        {state.kind === "loading" && people.total !== null ? <p>{fill(t.progress, people.users.length, people.total)}</p> : null}
      </div>
      {blocked.size > LISTED ? <p>{t.blockedMany.replace("{count}", String(unclear))}</p> : null}
      {blocked.size === 0 || blocked.size > LISTED ? null : (
        <div>
          <p>{t.blocked}</p>
          <ul>
            {[...blocked].map(([key, one]) => (
              <li key={key}>{one.label}: {one.reason}{one.count > 1 ? `, ${t.count.replace("{count}", String(one.count))}` : ""}.</li>
            ))}
          </ul>
        </div>
      )}
      {state.kind === "refused" ? (
        <div role="alert">
          <p>{appointmentMessages.refused[state.gate]}</p>
          {state.gate === "code" ? (
            <RowAction opens onClick={async () => { if (await confirmCode()) void load(group, people); }}>{appointmentMessages.byCode}</RowAction>
          ) : null}
        </div>
      ) : null}
      {state.kind === "failed" ? <p role="alert">{t.unavailable}</p> : null}
      {state.kind === "failed" ? (
        <Button size="small" tone="secondary" onClick={() => void load(group, people)}>{appointmentMessages.retry}</Button>
      ) : null}
    </>
  );
}
