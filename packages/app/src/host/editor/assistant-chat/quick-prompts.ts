// ED-PROTO-FUNKCIJE (prototype assist2.js 19-20): quick prompts per purpose ("Može i ovako"). The prototype
// keys are kept; the app's purposes map onto them (`PURPOSE_KEY`). A chip only fills the prompt field.
export const QUICK_PROMPTS: Readonly<Record<string, readonly string[]>> = {
  pojam: ["Objasni kao studentu prve godine", "Daj primjer iz Hrvatske", "Usporedi sa srodnim pojmom"],
  lekt: ["Samo pravopis i interpunkcija", "I nespretne rečenice, bez mijenjanja smisla"],
  lit: ["Samo izvori na hrvatskom", "Radovi iz zadnjih deset godina"],
  prav: ["Navedi primjer oblika", "Što se najčešće griješi"],
  brain: ["Pitaj me o protuargumentima"],
  prim: ["Primjeri iz Hrvatske"],
};

/** The app's purposes that have a prototype counterpart. */
const PURPOSE_KEY: Readonly<Record<string, string>> = {
  proofreading: "lekt",
  literature_search: "lit",
};

export function quickPromptsFor(purposeKey: string): readonly string[] {
  const key = PURPOSE_KEY[purposeKey];
  return key === undefined ? [] : QUICK_PROMPTS[key] ?? [];
}

/**
 * The student's own text in a question: the lines that are only a chip's text (an instruction the chip added on
 * a line of its own) are left out. A proofreading answer is compared with this text and put back where it stands.
 */
export function withoutQuickPrompts(question: string): string {
  const all = new Set(Object.values(QUICK_PROMPTS).flat());
  return question.split("\n").filter((line) => !all.has(line.trim())).join("\n");
}

/** A chip fills the field; text already typed that is not a chip's own text is kept, and the chip goes on a new line. */
export function withQuickPrompt(draft: string, chip: string): string {
  const all = Object.values(QUICK_PROMPTS).flat();
  if (draft.trim() === "" || all.includes(draft)) return chip;
  return draft.includes(chip) ? draft : `${draft}\n${chip}`;
}
