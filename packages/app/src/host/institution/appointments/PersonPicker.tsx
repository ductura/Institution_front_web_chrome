"use client";

import { Button, Select, TextField } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { goToSignIn } from "@/client/api";

import styles from "../InstitutionPanels.module.css";
import { matchesSearch, pageCount, readInstitutionUsers, type InstitutionUser } from "../users/users";
import { displayName } from "../views";
import { refusal, type Refused } from "./appointments";
import { appointmentMessages } from "./messages.hr";
import { BlockedPeople, countByKey, keyOf, labelOf, RefusedRead, rolesText, type Person } from "./PickerParts";

const t = appointmentMessages.picker;
const fill = (text: string, loaded: number, total: number) => text.replace("{loaded}", String(loaded)).replace("{total}", String(total));

const personOf = (user: InstitutionUser): Person => ({
  id: user.personId,
  name: displayName(user.name, "").trim() || appointmentMessages.unnamed,
  detail: rolesText(user.roles),
});

type Group = keyof typeof t.groups;
/** `total` is null until the first page is read. */
type People = { readonly users: readonly InstitutionUser[]; readonly page: number; readonly total: number | null };
const NOBODY: People = { users: [], page: 0, total: null };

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
  const [state, setState] = useState<{ kind: "loading" | "ready" | "failed" | "tooMany" } | Refused>({ kind: "loading" });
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
      if (read.kind !== "ok") return setState({ kind: read.kind === "tooMany" ? "tooMany" : "failed" });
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
  const seen = countByKey(people.users.map(personOf));
  const blockOf = (user: InstitutionUser): keyof typeof t.reason | null => {
    if (displayName(user.name, "").trim() === "") return "nameless";
    return (seen.get(keyOf(personOf(user))) ?? 0) > 1 ? "twin" : null;
  };
  const shown = ready ? people.users.filter((user) => !excluded(user) && matchesSearch(user, query)) : [];
  const free = shown.filter((user) => blockOf(user) === null);
  const blocked = shown.flatMap((user) => {
    const reason = blockOf(user);
    return reason === null ? [] : [{ person: personOf(user), reason }];
  });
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
      <BlockedPeople people={blocked} />
      {state.kind === "refused" ? (
        <RefusedRead gate={state.gate} onCode={async () => { if (await confirmCode()) void load(group, people); }} />
      ) : null}
      {state.kind === "failed" ? <p role="alert">{t.unavailable}</p> : null}
      {state.kind === "tooMany" ? <p role="alert">{t.tooMany}</p> : null}
      {state.kind === "failed" || state.kind === "tooMany" ? (
        <Button size="small" tone="secondary" onClick={() => void load(group, people)}>{appointmentMessages.retry}</Button>
      ) : null}
    </>
  );
}
