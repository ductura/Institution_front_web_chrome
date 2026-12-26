// WEB-DIZ-S-ZAJEDNICKO (Ductus#2059 c.7214951129, dio A): the shared states the student screens
// (WEB-DIZ-S02-S05, S06-S42, S08) take over. Only the foundation: no page uses them yet.
// Every text comes from the caller's catalogue, so the states carry no wording of their own.
import { createElement as h, type ReactNode } from "react";

import styles from "./States.module.css";

/** "Pokušaj ponovno": a link to the same address, or a callback that reads again. */
export type Retry =
  | { readonly label: string; readonly href: string }
  /** `busy`: what the row says while the callback reads again. The row then stays, and so does the focus on its button. */
  | { readonly label: string; readonly onRetry: () => void; readonly busy?: string | undefined };

export type LoadAlertProps = {
  /** The start of the sentence, a little stronger (e.g. "Prikaz trenutačno nije dostupan."); absent when the body says it all. */
  readonly title?: string;
  readonly body: ReactNode;
  /** The action beside the sentence; absent when the screen has its own. */
  readonly retry?: Retry;
};

/** Drawn in gold beside the words of the action; it turns while the read runs. */
const AGAIN = h("svg", { viewBox: "0 0 24 24", "aria-hidden": true }, h("path", { d: "M21 12a9 9 0 1 1-9-9c2.5 0 4.9 1 6.7 2.7L21 8M21 3v5h-5" }));

/**
 * A2: "nije dostupno / nije moguće učitati" (Daniel 26. 12. 2026.: no frame, no lone button): one calm row in the text, a
 * short sentence and beside it the action as text with the gold sign. Without an action it is the error of a form or a
 * save, so it keeps the error colour. Never for 401 (sign-in), 403 or 404: those are not read errors (A3).
 */
export function LoadAlert({ title, body, retry }: LoadAlertProps) {
  const says = [title === undefined ? null : h("p", { key: "title", className: styles.title }, title), h("p", { key: "body" }, body)];
  if (retry === undefined) return h("div", { role: "alert", className: styles.alert }, says);
  const busy = "href" in retry ? undefined : retry.busy;
  // The key makes a new alert of every failure, so a repeated one is announced again.
  const text = busy === undefined
    ? h("div", { key: "failed", role: "alert", className: styles.says }, says)
    : h("div", { key: "busy", role: "status", className: styles.says }, h("p", null, busy));
  const action = "href" in retry
    ? h("a", { className: styles.link, href: retry.href }, retry.label, AGAIN)
    : h("button", { type: "button", className: styles.link, "aria-disabled": busy === undefined ? undefined : true, onClick: busy === undefined ? retry.onRetry : undefined }, retry.label, AGAIN);
  return h("div", { className: styles.row, "aria-busy": busy === undefined ? undefined : true }, text, action);
}

export type DeniedStateProps = {
  /** shell.deniedTitle: "Nemate pristup ovom prikazu". */
  readonly title: string;
  /** shell.backToOwn: "Natrag na moj prostor". */
  readonly backLabel: string;
  /** The role's own space. */
  readonly backHref: string;
};

/** A3, 403: the heading and the way back to one's own space, with no further text. */
export function DeniedState({ title, backLabel, backHref }: DeniedStateProps) {
  return h("section", { className: styles.state }, h("h1", null, title), h("p", null, h("a", { href: backHref }, backLabel)));
}

export type NotFoundStateProps = {
  /** errorPage.notFoundTitle: "Stranica ne postoji". */
  readonly title: string;
  /** The way back, the same as on 403; absent shows the heading only. */
  readonly back?: { readonly label: string; readonly href: string };
};

/** A3, 404: "Stranica ne postoji", not a read error. */
export function NotFoundState({ title, back }: NotFoundStateProps) {
  return h(
    "section",
    { className: styles.state },
    h("h1", null, title),
    back === undefined ? null : h("p", null, h("a", { href: back.href }, back.label)),
  );
}
