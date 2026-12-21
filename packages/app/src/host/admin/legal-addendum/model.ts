import { zagrebInstant } from "@/lib/i18n/zagreb";

/** The contract's limit on the addendum text, in characters. */
export const MAX_CHARACTERS = 100_000;

export type Language = "hr" | "en";
export const LANGUAGES: readonly Language[] = ["hr", "en"];

export type Draft = { readonly language: Language | null; readonly content: string; readonly day: string };
export const EMPTY_DRAFT: Draft = { language: null, content: "", day: "" };

export type Proposal = { language: Language; content: string; effectiveAt: string };
export type DraftProblems = { language?: "required"; content?: "required" | "tooLong"; day?: "required" };

export const characters = (text: string): number => [...text].length;

/** The request a draft makes, or what is missing in it. The day begins at midnight in Zagreb. */
export function proposalOf(draft: Draft): { proposal: Proposal } | { problems: DraftProblems } {
  const { language, content } = draft;
  const effectiveAt = zagrebInstant(`${draft.day}T00:00`);
  const problems: DraftProblems = {};
  if (language === null) problems.language = "required";
  if (content.trim() === "") problems.content = "required";
  else if (characters(content) > MAX_CHARACTERS) problems.content = "tooLong";
  if (effectiveAt === null) problems.day = "required";
  if (language === null || effectiveAt === null || problems.content) return { problems };
  return { proposal: { language, content, effectiveAt } };
}

/** Whether a proposal in this language still waits for the decision. The server decides; this only warns ahead. */
export const waits = (versions: readonly { language: Language; status: string }[], language: Language | null): boolean =>
  versions.some((version) => version.language === language && version.status === "proposed");
