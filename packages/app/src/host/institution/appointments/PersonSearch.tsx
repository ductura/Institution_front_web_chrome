"use client";

import { Button, Select, TextField } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { goToSignIn } from "@/client/api";

import styles from "../InstitutionPanels.module.css";
import { displayName } from "../views";
import { refusal, type Refused } from "./appointments";
import { appointmentMessages } from "./messages.hr";
import { NAME_MAX, searchable, searchPeople, type Found, type FoundPerson, type SearchCall } from "./people-search";
import { BlockedPeople, countByKey, keyOf, labelOf, RefusedRead, rolesText, type Person } from "./PickerParts";

const t = appointmentMessages.picker;
/** The pause in typing after which the search is sent. */
const PAUSE_MS = 300;

const personOf = (user: FoundPerson): Person => ({ id: user.personId, name: displayName(user.name, "").trim(), detail: rolesText(user.roles) });

type Group = keyof typeof t.groups;
type View =
  | { readonly kind: "idle" | "loading" | "failed" }
  | { readonly kind: "ready"; readonly found: Found }
  /** `again` once the time the server asked for has passed; nothing is sent before it. */
  | { readonly kind: "tooMany"; readonly again: boolean }
  | Refused;

/**
 * Chooses one active person of the institution by a search on the server. The server also says who shares a name with
 * someone else, sent or not, so a person who cannot be told apart is never offered: an administrator's appointment
 * cannot be revoked here.
 */
export function PersonSearch({ call, excluded, error, value, confirmCode, onPick }: {
  call: SearchCall;
  excluded: (user: Pick<FoundPerson, "personId" | "roles">) => boolean;
  error?: string;
  value: string;
  /** Asks for the second factor; true once the session holds it. */
  confirmCode: () => Promise<boolean>;
  onPick: (person: Person | null) => void;
}) {
  const [group, setGroup] = useState<Group>("teacher");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>({ kind: "idle" });
  const field = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The search under way; aborted, its answer is never shown. */
  const current = useRef<AbortController>(undefined);
  const notBefore = useRef(0);

  const stop = () => {
    clearTimeout(timer.current);
    current.current?.abort();
  };
  useEffect(() => stop, []);

  const ask = async (name: string, of: Group) => {
    stop();
    const mine = new AbortController();
    current.current = mine;
    setView({ kind: "loading" });
    const read = await searchPeople(call, name, of === "teacher" ? "teacher" : null, mine.signal);
    if (mine.signal.aborted) return;
    if (read.kind === "ok") return setView({ kind: "ready", found: read.value });
    if (read.kind === "signedOut") return goToSignIn(window.location.pathname);
    if (read.kind === "tooMany") {
      notBefore.current = Date.now() + read.waitMs;
      setView({ kind: "tooMany", again: false });
      timer.current = setTimeout(() => setView({ kind: "tooMany", again: true }), read.waitMs);
      return;
    }
    if (read.kind === "unavailable") return setView({ kind: "failed" });
    const refused = await refusal();
    if (!mine.signal.aborted) setView(refused);
  };
  /** A changed search: the old answer and the choice go at once, the new search after the pause. */
  const change = (text: string, of: Group) => {
    stop();
    onPick(null);
    const name = searchable(text);
    if (name === null) return setView({ kind: "idle" });
    const wait = notBefore.current - Date.now();
    setView(wait > PAUSE_MS ? { kind: "tooMany", again: false } : { kind: "loading" });
    timer.current = setTimeout(() => void ask(name, of), Math.max(wait, PAUSE_MS));
  };
  const again = () => {
    const name = searchable(query);
    if (name === null) return;
    // The button goes with the message, so the focus moves to the field and is not lost.
    field.current?.focus();
    void ask(name, group);
  };

  const found = view.kind === "ready" ? view.found : null;
  const all = (found?.users ?? []).map((user) => ({ user, person: personOf(user) }));
  const seen = countByKey(all.map((one) => one.person));
  const shown = all.filter(({ user }) => !excluded(user));
  const blockOf = ({ user, person }: (typeof all)[number]): keyof typeof t.reason | null => {
    if (person.name === "") return "nameless";
    return user.sameNameAndRoles || (seen.get(keyOf(person)) ?? 0) > 1 ? "twin" : null;
  };
  const free = shown.filter((one) => blockOf(one) === null);
  const blocked = shown.flatMap((one) => {
    const reason = blockOf(one);
    return reason === null ? [] : [{ person: one.person.name === "" ? { ...one.person, name: appointmentMessages.unnamed } : one.person, reason }];
  });
  const status = found === null ? null
    : shown.length > 0 ? t.found.replace("{count}", String(shown.length))
      : all.length > 0 ? t.taken : t.none;
  return (
    <>
      <Select label={t.group} value={group}
        onChange={(event) => {
          const next: Group = event.target.value === "all" ? "all" : "teacher";
          setGroup(next);
          change(query, next);
        }}
        options={[{ value: "teacher", label: t.groups.teacher }, { value: "all", label: t.groups.all }]} />
      <TextField ref={field} label={t.search} hint={t.hint} value={query} maxLength={NAME_MAX} autoComplete="off"
        onChange={(event) => {
          const text = event.target.value;
          setQuery(text);
          // A space at the end asks for the same people: the answer and the choice stay.
          if (searchable(text) !== searchable(query)) change(text, group);
        }} />
      <div>
        <Select label={appointmentMessages.person} placeholder={t.placeholder} value={value} busy={view.kind === "loading"} error={error}
          options={free.map(({ user, person }) => ({ value: person.id, label: user.sameName ? `${labelOf(person)}, ${t.sameName}` : labelOf(person) }))}
          onChange={(event) => onPick(free.find((one) => one.person.id === event.target.value)?.person ?? null)} />
        <div role="status" className={styles.pickerState}>
          {view.kind === "loading" ? <p>{t.searching}</p> : null}
          {status === null ? null : <p>{status}</p>}
          {found?.more ? <p>{t.more}</p> : null}
        </div>
      </div>
      <BlockedPeople people={blocked} />
      {view.kind === "refused" ? (
        <RefusedRead gate={view.gate} onCode={async () => { if (await confirmCode()) again(); }} />
      ) : null}
      {view.kind === "failed" ? <p role="alert">{t.searchFailed}</p> : null}
      {view.kind === "tooMany" ? <p role="alert">{t.tooMany}</p> : null}
      {view.kind === "failed" || (view.kind === "tooMany" && view.again) ? (
        <Button size="small" tone="secondary" onClick={again}>{appointmentMessages.retry}</Button>
      ) : null}
    </>
  );
}
