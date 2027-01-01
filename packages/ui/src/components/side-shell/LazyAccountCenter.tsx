"use client";

import { Suspense, createContext, lazy, useContext, useState, type ComponentProps } from "react";

import { Button } from "../Button";
import { Dialog } from "../Dialog";
import type { AccountCenter } from "./AccountCenter";

type Props = ComponentProps<typeof AccountCenter>;

export type AccountCenterFailureText = { centerFailed: string; retry: string; close: string };

const Failure = createContext<{ text: AccountCenterFailureText; retry: () => void } | null>(null);

function Failed({ close }: Props) {
  const failure = useContext(Failure)!;
  return (
    <Dialog
      open
      title={failure.text.centerFailed}
      onClose={close}
      actions={<><Button tone="secondary" onClick={close}>{failure.text.close}</Button><Button onClick={failure.retry}>{failure.text.retry}</Button></>}
    >
      {null}
    </Dialog>
  );
}

/** Keeps the account dialog out of the initial editor download. A failed load leaves the shell in place. */
const take = () =>
  lazy(() =>
    import("./AccountCenter").then((module) => module.AccountCenter).then(
      (loaded) => ({ default: loaded }),
      () => {
        // The next opening, or "retry", asks for the code again.
        Center = take();
        return { default: Failed };
      },
    ),
  );
let Center = take();

export function LazyAccountCenter({ text, ...props }: Props & { text: AccountCenterFailureText }) {
  const [Shown, setShown] = useState(() => Center);
  return (
    <Failure value={{ text, retry: () => setShown(() => Center) }}>
      <Suspense fallback={null}>
        <Shown {...props} />
      </Suspense>
    </Failure>
  );
}
