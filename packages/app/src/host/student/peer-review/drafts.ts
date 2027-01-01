import type { Draft } from "./model";

/** Unsent reviews of this tab, in memory only: they survive a look at the list, never a reload or another person. */
const drafts = new Map<string, Draft>();
export const keptDraft = (key: string): Draft | undefined => drafts.get(key);
export const keepDraft = (key: string, draft: Draft): void => { drafts.set(key, draft); };
export const dropDraft = (key: string): void => { drafts.delete(key); };
export const forgetDrafts = (): void => drafts.clear();
