/** Places that never move: the writing surface, which has its own rules, and every choice that asks for less motion. */
export const WRITING = "[data-editor-look],.editor-surface,.ProseMirror,[contenteditable=true]";
const CALM = "[data-animation=off],[data-animation=less],[data-display-motion=reduce],[data-look=Focus],[data-glide=off]";

const reduced = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const mayMove = (el: Element) => typeof el.animate === "function" && !el.closest(WRITING + "," + CALM) && !reduced();

const running = new WeakMap<Element, Map<string, Animation>>();

/** One effect of a kind per element: a new one replaces the one still running. */
export function run(el: Element, kind: string, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  const own = running.get(el) ?? new Map<string, Animation>();
  running.set(el, own);
  own.get(kind)?.cancel();
  const effect = el.animate(keyframes, options);
  own.set(kind, effect);
  effect.onfinish = effect.oncancel = () => { if (own.get(kind) === effect) own.delete(kind); };
}
