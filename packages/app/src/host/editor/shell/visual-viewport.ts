import { trackCommentViewport } from "./comment-viewport";

/* ED-OGL-11: the sample's fitView (public/ogledni-rad/app.js 272-275). While the on-screen keyboard shrinks the visual viewport (and the page
   is not pinch-zoomed), --vvh, --vvTop and --modalBottom tell the dialog sheet (ogl-dialog.module.css, mobile.css 40) where the keyboard starts. */
export function fitVisualViewport(view: VisualViewport | null | undefined, root: HTMLElement, innerHeight: number): void {
  if (view && view.scale < 1.1) {
    root.style.setProperty("--vvh", `${view.height}px`);
    root.style.setProperty("--vvTop", `${view.offsetTop}px`);
    root.style.setProperty("--modalBottom", `${Math.max(0, innerHeight - view.height - view.offsetTop)}px`);
  }
}

/** Bind only the supplied surface. Closing a dialog must leave the editor tracking its own viewport. */
export function bindVisualViewport(root: HTMLElement): () => void {
  const view = window.visualViewport;
  if (!view) return () => {};
  const fit = () => fitVisualViewport(view, root, window.innerHeight);
  fit();
  view.addEventListener("resize", fit);
  view.addEventListener("scroll", fit);
  return () => {
    view.removeEventListener("resize", fit);
    view.removeEventListener("scroll", fit);
    for (const name of ["--vvh", "--vvTop", "--modalBottom"]) root.style.removeProperty(name);
  };
}

export function trackVisualViewport(): () => void {
  const stopComments = trackCommentViewport();
  const stopViewport = bindVisualViewport(document.documentElement);
  return () => {
    stopComments();
    stopViewport();
  };
}
