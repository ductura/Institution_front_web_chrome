
// Identical to norm() in ../assist/blocks.ts (verified 2026-12-28). Kept local so the
// pure core does not import editor state through blocks.ts.
export function norm(text:string):string{return text.toLowerCase().replace(/đ/gu,"d").normalize("NFD").replace(/\p{M}+/gu,"")}
export const words=(t:string):string[]=>norm(t).split(/[^a-z0-9%]+/).filter(Boolean);
