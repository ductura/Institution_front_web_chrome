/**
 * EF-219, EF-237: where a skipped first-visit guide goes on from, and how much of it the student asked for.
 * Kept on this device only, under the opaque journal scope of the person who chose it (`who`), so it is read for
 * that person alone and stays for their next sign-in. Without a known person nothing is remembered.
 */
export const INTRO_KEY_PREFIX = "ductura.intro.v1:";

export type IntroLevel = "all" | "basic";

const stepKey = (who: string, guide: string) => `${INTRO_KEY_PREFIX}${who}:step:${guide}`;
const levelKey = (who: string) => `${INTRO_KEY_PREFIX}${who}:level`;

// A blocked or full storage keeps the guide working: it starts from the top, with every step.
function get(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function set(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch { /* nothing to remember then */ }
}

/** The title of the step the guide was left at, or null. A title survives a change in which steps are on the screen. */
export const introStep = (who: string | null, guide: string): string | null => (who === null ? null : get(stepKey(who, guide)));
export const rememberIntroStep = (who: string | null, guide: string, title: string | null): void => {
  if (who !== null) set(stepKey(who, guide), title);
};

export const introLevel = (who: string | null): IntroLevel => (who !== null && get(levelKey(who)) === "basic" ? "basic" : "all");
export const rememberIntroLevel = (who: string | null, level: IntroLevel): void => {
  if (who !== null) set(levelKey(who), level);
};
