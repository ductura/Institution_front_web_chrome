import { annotate as roughAnnotate, annotationGroup } from "rough-notation";

import "./rough-notation.css";

/**
 * rough-notation's annotate, without the inline <style> element it adds for its
 * keyframes: the page policy (style-src 'self') blocks that element, and the
 * animated strokes would then stay hidden. The library adds it only while
 * window.__rno_kf_s is unset; the keyframes come from rough-notation.css instead.
 */
export const annotate: typeof roughAnnotate = (element, config) => {
  const w = window as Window & { __rno_kf_s?: unknown };
  w.__rno_kf_s ??= true;
  return roughAnnotate(element, config);
};

export { annotationGroup };
