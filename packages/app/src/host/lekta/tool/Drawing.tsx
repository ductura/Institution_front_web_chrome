import type { ReactNode } from "react";

export type ToolKind = "report" | "repair" | "sources" | "history" | "comments";

/** Lines of text from the left edge `x`: each number is the length of one line. */
const lines = (x: number, y: number, lengths: readonly number[], step = 10) =>
  lengths.map((length, i) => <path key={`${x}-${y}-${i}`} d={`M${x} ${y + i * step}h${length}`} />);

const DRAWN: Record<ToolKind, ReactNode> = {
  // The measure of the work and its five parts.
  report: (
    <>
      <circle cx="62" cy="62" r="29" strokeWidth="7" />
      <path data-ink="" strokeWidth="7" d="M62 33a29 29 0 1 1-27.6 20.1" />
      {[0, 1, 2, 3, 4].map((i) => <path key={i} strokeWidth="5" d={`M118 ${38 + i * 12}h88`} />)}
      {[74, 52, 88, 40, 66].map((w, i) => <path key={w} data-ink="" strokeWidth="5" d={`M118 ${38 + i * 12}h${w}`} />)}
    </>
  ),
  // The same lines before and after: ragged, then set.
  repair: (
    <>
      {[[26, 58], [18, 74], [34, 48], [22, 60], [18, 70], [30, 40]].map(([x, w], i) => <path key={i} d={`M${x} ${32 + i * 12}h${w}`} />)}
      <path data-ink="" d="M112 62h16m-5-5 5 5-5 5" />
      {[66, 66, 66, 66, 66, 40].map((w, i) => <path key={i} data-ink="" d={`M150 ${32 + i * 12}h${w}`} />)}
    </>
  ),
  // One passage of the work that is also in the source.
  sources: (
    <>
      <path data-mark="" strokeWidth="11" d="M24 57h66M150 77h66" />
      {lines(24, 32, [66, 60, 66, 52, 66, 44], 12)}{lines(150, 28, [66, 58, 66, 48, 66, 60], 12)}
      <path data-ink="" strokeDasharray="3 4" d="M98 57c26 0 18 20 44 20" />
    </>
  ),
  // The measure through three versions.
  history: (
    <>
      <path d="M28 96h184" />
      <path data-ink="" d="M44 78 118 58 196 32" />
      {[[44, 78], [118, 58], [196, 32]].map(([x, y]) => <g key={x}><path d={`M${x} ${y! + 10}V96`} /><circle data-dot="" cx={x} cy={y} r="5" /></g>)}
    </>
  ),
  // A page with the mentor's note at its side.
  comments: (
    <>
      {lines(26, 30, [110, 104, 110, 96, 110, 70], 12)}
      <path data-mark="" strokeWidth="11" d="M26 66h60" /><path d="M26 66h110" />
      <rect data-note="" x="158" y="40" width="56" height="44" rx="5" /><path data-ink="" d="M168 54h36M168 64h28" />
    </>
  ),
};

/** What a tool does, drawn on a piece of paper: no words, no figures that could be taken for a result. */
export const Drawing = ({ kind }: { kind: ToolKind }) => <svg viewBox="0 0 240 124" aria-hidden="true">{DRAWN[kind]}</svg>;
