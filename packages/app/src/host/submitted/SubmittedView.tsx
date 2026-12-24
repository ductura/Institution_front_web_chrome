"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import "./uzor/fontovi.css";
import "./uzor/style.ograden.css";
import "./uzor/reader.ograden.css";
import "./uzor/student.ograden.css";
import { createReader, type Parts, type Ports, type Reader, type ReaderKit } from "./reader";
import type { ReaderData } from "./reader-model";

/** Opening a panel and closing the drawer from outside the frame. */
export type SubmittedViewHandle = {
  /** A tab's id or "info"; under 981 px it also opens the drawer. */
  readonly show: (id: string) => void;
  readonly hide: () => void;
  /** Draws the text again at the same place, after our engine has drawn more of it. */
  readonly redraw: () => void;
};
export type SubmittedViewProps = {
  readonly ref?: Ref<SubmittedViewHandle>;
  readonly data: ReaderData;
  /** Read once, when the view opens. Give a new `key` for a different work. */
  readonly ports?: Ports;
  readonly parts?: (kit: ReaderKit) => Partial<Parts>;
};

/**
 * A submitted work, for the student and the teacher. The screen is the prototype's own script (reader.ts) and styles (uzor/);
 * React only starts it, hands it the data and puts it away. Nothing below the inner element belongs to React.
 */
export default function SubmittedView({ ref, data, ports, parts }: SubmittedViewProps) {
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const reader = useRef<Reader | null>(null);
  const start = useRef({ data, ports, parts });

  useEffect(() => {
    const { data: first, ports: joints, parts: own } = start.current;
    const made = createReader(root.current!, body.current!, first, joints, own);
    reader.current = made;
    return () => { reader.current = null; made.destroy(); };
  }, []);
  useEffect(() => { start.current = { ...start.current, data }; reader.current?.update(data); }, [data]);
  useImperativeHandle(ref, () => ({ show: (id) => reader.current?.show(id), hide: () => reader.current?.hide(), redraw: () => reader.current?.kit.redraw() }), []);

  return <div ref={root} data-predani-rad=""><div ref={body} data-predani-tijelo="" /></div>;
}
