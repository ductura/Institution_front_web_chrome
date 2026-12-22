// Types of ./lekta-existence.mjs: only the parts Ductura reads. Keep in step with the Lekta pin.
export type LektaVerdict = "found" | "weak" | "not-found" | "not-indexed" | "unchecked";
export type LektaRetraction = { kind: "retracted" | "partial" | "concern"; source: string; noticeDoi: string; date: string };
type Row = { verdict: LektaVerdict; matchedTitle?: string; retraction?: LektaRetraction };
export function existenceEventProps(results: Row[]): { total: number; found: number; missing: number; retracted: number };
export function existenceCellHtml(res: Row, esc: (s: string) => string): string;
export const RETRACTION_BADGE: Record<LektaRetraction["kind"], { text: string; cls: string; color: string }>;
