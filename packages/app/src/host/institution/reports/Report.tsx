"use client";

import { Button, Card } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";
import { readExtra } from "@/client/extra-reads";
import styles from "./report.module.css";

type Data = Record<string, unknown>;
export function record(value: unknown): Data {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("record");
  return value as Data;
}
export function rows(value: unknown): Data[] {
  if (!Array.isArray(value)) throw new Error("list");
  return value.map(record);
}
export function text(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") throw new Error("text");
  return String(value);
}
const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeZone: "Europe/Zagreb" });
export const day = (value: unknown) => date.format(new Date(text(value)));
export function word(value: unknown, names: Record<string, string>) {
  const key = text(value);
  return Object.hasOwn(names, key) ? names[key] : "Nepoznato";
}

type Props = {
  title: string;
  operation: Parameters<typeof readExtra>[0];
  params?: Record<string, string>;
  children: (data: Data) => ReactNode;
};

// Changing a route, year or person must remove the old data before the next request.
export function Report(props: Props) {
  return <Read key={JSON.stringify([props.operation, props.params])} {...props} />;
}
function Read({ title, operation, params, children }: Props) {
  const [attempt, retry] = useState(0);
  const [payload, set] = useState<Data | false | null>(null);
  const query = JSON.stringify(params ?? {});
  useEffect(() => {
    let current = true;
    void readExtra(operation, JSON.parse(query)).then(record).then(
      result => { if (current) set(result); },
      () => { if (current) set(false); },
    );
    return () => { current = false; };
  }, [operation, query, attempt]);
  if (payload === null) return <Card level={2} title={title} busy />;
  if (payload) {
    try {
      return <Card level={2} title={title}><div className={styles.report}>{children(payload)}</div></Card>;
    } catch { /* malformed responses must not appear as an empty list */ }
  }
  return <Card level={2} title={title}>
    <p role="alert">Podaci nisu dostupni. Provjerite ovlasti ili pokušajte ponovno.</p>
    <Button tone="secondary" onClick={() => { set(null); retry(n => n + 1); }}>Pokušaj ponovno</Button>
  </Card>;
}

// Some reads are audited. Only ask for them after an explicit action.
export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, toggle] = useState(false);
  return <details className={styles.disclosure} onToggle={event => toggle(event.currentTarget.open)}>
    <summary>{label}</summary>
    {open && children}
  </details>;
}
