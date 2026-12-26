/**
 * EF-219, EF-237: where a skipped first-visit guide goes on from, and how much of it the student asked for.
 * Kept on this device only. The keys are personal notes (src/client/device-forget.ts): at sign-out they are put
 * aside under the person's journal scope and come back only to that person.
 */
export const INTRO_KEY_PREFIX = "ductura.intro.v1:";

export type IntroLevel = "all" | "basic";

const stepKey = (guide: string) => `${INTRO_KEY_PREFIX}step:${guide}`;
const LEVEL_KEY = `${INTRO_KEY_PREFIX}level`;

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
export const introStep = (guide: string): string | null => get(stepKey(guide));
export const rememberIntroStep = (guide: string, title: string | null): void => set(stepKey(guide), title);

export const introLevel = (): IntroLevel => (get(LEVEL_KEY) === "basic" ? "basic" : "all");
export const rememberIntroLevel = (level: IntroLevel): void => set(LEVEL_KEY, level);
