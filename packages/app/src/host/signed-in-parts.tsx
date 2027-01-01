"use client";

import { Suspense, lazy, useState, type ComponentType, type ReactNode } from "react";

import { RouteLoading, RowAction, besideRetry } from "@ductura/ui";

import { useLocale } from "../i18n";
import styles from "./signed-in-parts.module.css";
import { homeText as t } from "./student/home/messages.hr";

/* The parts of the signed-in teacher's page that are loaded on their own; a failure leaves the page in place.
   The editor downloads this module, so it does not use lazy-part or lazy-desk, which would add their imports to it. */

const takeFocus = (node: HTMLDivElement | null) => node?.focus();

function part<P extends object>(load: () => Promise<ComponentType<P>>, failed: (retry: () => void) => ReactNode, fallback: ReactNode = null) {
  type Loaded = ComponentType<P & { retry: () => void }>;
  const take = () =>
    lazy(() =>
      load().then(
        (loaded) => ({ default: loaded as Loaded }),
        () => {
          // The next mount, or "retry", asks for the code again.
          Part = take();
          return { default: (({ retry }) => failed(retry)) as Loaded };
        },
      ),
    );
  let Part = take();
  return function Screen(props: P) {
    const [shown, setShown] = useState(() => ({ Part, turn: 0 }));
    const Shown = shown.Part;
    const screen = (
      <Suspense fallback={fallback}>
        <Shown {...(props as P & { key?: never })} retry={() => setShown(({ turn }) => ({ Part, turn: turn + 1 }))} />
      </Suspense>
    );
    // The retry button leaves with the message, so the focus goes to what takes its place.
    return shown.turn === 0 ? screen : <div key={shown.turn} tabIndex={-1} ref={takeFocus}>{screen}</div>;
  };
}

function DeskLoading() {
  return <RouteLoading label={useLocale().app.host.loading} />;
}

// The row of LoadAlert, written out: importing the shared states would pull all of them into the editor's first load.
function FailedDesk({ retry }: { retry: () => void }) {
  return (
    <div className={styles.row}>
      <div role="alert" className={styles.says}>
        <p className={styles.title}>{t.errorHeading}</p>
        <p>{besideRetry(t.errorBody)}</p>
      </div>
      <RowAction onClick={retry}>{t.retry}</RowAction>
    </div>
  );
}

export const FirstVisit = part(async () => (await import("./teacher/first-visit/FirstVisit")).FirstVisit, () => null);
export const TeachingDesk = part(
  async () => (await import("./teacher/shell/TeachingDesk")).TeachingDesk,
  (retry) => <FailedDesk retry={retry} />,
  <DeskLoading />,
);
