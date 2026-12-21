"use client";

import { Button, Select, TextField } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { matchesSearch, readInstitutionUsers, type InstitutionUser } from "../users/users";
import { displayName } from "../views";
import { appointmentMessages } from "./messages.hr";

const t = appointmentMessages.picker;
const fill = (text: string, loaded: number, total: number) => text.replace("{loaded}", String(loaded)).replace("{total}", String(total));

export type Person = { readonly id: string; readonly name: string };
type Group = keyof typeof t.groups;
type People = { readonly users: readonly InstitutionUser[]; readonly page: number; readonly total: number };

/** Chooses one active person of the institution. The server pages by 100 and has no search, so the search covers what is loaded. */
export function PersonPicker({ excluded, error, value, onPick }: {
  excluded: (user: InstitutionUser) => boolean;
  error?: string;
  value: string;
  onPick: (person: Person | null) => void;
}) {
  const [group, setGroup] = useState<Group>("teacher");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<People>({ users: [], page: 0, total: 0 });
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const ticket = useRef(0);

  const load = async (of: Group, before: People) => {
    const mine = ++ticket.current;
    setState("loading");
    const read = await readInstitutionUsers({ page: before.page + 1, state: "active", ...(of === "teacher" ? { role: "teacher" } : {}) });
    if (mine !== ticket.current) return;
    if (read.kind !== "ok") return setState("failed");
    const known = new Set(before.users.map((user) => user.personId));
    setPeople({ users: [...before.users, ...read.value.users.filter((user) => !known.has(user.personId))], page: read.value.page, total: read.value.total });
    setState("ready");
  };
  const open = (of: Group) => {
    const none = { users: [], page: 0, total: 0 };
    setGroup(of);
    setPeople(none);
    onPick(null);
    void load(of, none);
  };
  useEffect(() => {
    void load("teacher", { users: [], page: 0, total: 0 });
    return () => { ticket.current += 1; };
  }, []);

  const name = (user: InstitutionUser) => displayName(user.name, appointmentMessages.unnamed);
  const shown = people.users.filter((user) => !excluded(user) && matchesSearch(user, query));
  const more = state === "ready" && people.users.length < people.total;
  return (
    <>
      <Select label={t.group} value={group} onChange={(event) => open(event.target.value === "all" ? "all" : "teacher")}
        options={[{ value: "teacher", label: t.groups.teacher }, { value: "all", label: t.groups.all }]} />
      <TextField label={t.search} value={query} onChange={(event) => { setQuery(event.target.value); onPick(null); }} />
      <div>
        <Select label={appointmentMessages.person} placeholder={t.placeholder} value={value} busy={state === "loading"} error={error}
          options={shown.map((user) => ({ value: user.personId, label: name(user) }))}
          onChange={(event) => {
            const user = shown.find((one) => one.personId === event.target.value);
            onPick(user === undefined ? null : { id: user.personId, name: name(user) });
          }} />
        <div role="status">
          {state === "loading" ? <p>{t.loading}</p> : null}
          {state === "ready" && shown.length === 0 ? <p>{t.none}</p> : null}
          {more ? <p>{fill(t.shown, people.users.length, people.total)}</p> : null}
        </div>
      </div>
      {state === "failed" ? <p role="alert">{t.unavailable}</p> : null}
      {more || state === "failed" ? (
        <Button size="small" tone="secondary" onClick={() => void load(group, people)}>{state === "failed" ? appointmentMessages.retry : t.more}</Button>
      ) : null}
    </>
  );
}
