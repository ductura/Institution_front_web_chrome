import type { ReactNode } from "react";
import { KindIcon } from "./KindIcon";
import { lookOfPin } from "./kinds";
import type { ChangeGroup } from "./panel-model";
import { panelMessages as pm } from "./panel.messages.hr";
import css from "./Explore.module.css";

/** One recorded change in "Istraži promjene", as in the panel "Tijek pisanja": the sign and the colour of its kind, its name, its number, its words. */
export function ChangeRow({ group, title, session, children }: { group: ChangeGroup; title: string; session?: number | null; children: ReactNode }) {
  const look = lookOfPin(group);
  return <>
    <span className={css.sign} data-tone={look}><KindIcon name={look} size={20} /></span>
    <strong data-tone={look}>{title}</strong>
    <small>{pm.range(group.first, group.last)}</small>
    {children !== "" && <span className={css.words}>{children}</span>}
    {session != null && <span className={css.from}>{pm.session(session)}</span>}
  </>;
}
