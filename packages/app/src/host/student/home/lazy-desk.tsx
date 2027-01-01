"use client";

import { createContext, useContext, useState, type ComponentType } from "react";

import { deferred } from "../../lazy-part";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { homeText as t } from "./messages.hr";
import type { DeskProps } from "./TaskDesk";

const Retry = createContext<() => void>(() => {});

function Failed() {
  const retry = useContext(Retry);
  return <LoadAlert title={t.errorHeading} body={t.errorBody} retry={{ label: t.retry, onRetry: retry }} />;
}

const takeFocus = (node: HTMLDivElement | null) => node?.focus();

export function lazyDesk(load: () => Promise<ComponentType<DeskProps>>) {
  const Loaded = deferred<DeskProps>(load, Failed, <ListSkeleton label={t.loading} />);
  return function Screen(props: DeskProps) {
    const [turn, setTurn] = useState(0);
    // The retry button leaves with the message, so the focus goes to what takes its place.
    const screen = <Loaded key={turn} {...props} />;
    return (
      <Retry.Provider value={() => setTurn((n) => n + 1)}>
        {turn === 0 ? screen : <div key={turn} tabIndex={-1} ref={takeFocus}>{screen}</div>}
      </Retry.Provider>
    );
  };
}

/** "Moji zadaci" is loaded on its own, so that the editor's first load does not carry it. */
export const Desk = lazyDesk(() => import("./TaskDesk").then((m) => m.Desk));
