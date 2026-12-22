import { cssZoomOf } from "@ductura/ui";
import "./comment-viewport.css";

// SharedPlan lives outside the comment tree, and PlanDialog is portalled to body.
const context = "[data-comments-root], [data-studio-comments], [data-revision-plan], section[data-role] details[data-position]";

function isReply(field: Element | null): field is HTMLTextAreaElement | HTMLInputElement {
  return (field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && field.type === "text"))
    && !field.readOnly && !field.disabled && !!field.closest(context);
}

// Unlike the writing surface, a comment can be in a native modal inside
// a drawer. Only move the nearest sheet, never the document or its selection.
export function trackCommentViewport() {
  const view = window.visualViewport;
  if (!view) return () => {};
  const phone = window.matchMedia("(any-pointer: coarse) and (max-width: 920px)");
  let fitted: HTMLElement | null = null;
  let frame = 0;
  const clear = () => {
    if (!fitted) return;
    fitted.removeAttribute("data-comment-viewport");
    fitted.style.removeProperty("--comment-top");
    fitted.style.removeProperty("--comment-height");
    fitted = null;
  };
  const fit = () => {
    frame = 0;
    const field = document.activeElement;
    if (!phone.matches || view.scale > 1.05 || view.height <= 0 ||
        Math.max(window.innerHeight - view.height, view.offsetTop) < 80) return clear();
    // A tap on Send blurs the field before click. Keep the button in place
    // until the keyboard actually retracts.
    if (!isReply(field)) {
      if (!fitted?.contains(field) && field !== document.body) clear();
      return;
    }
    const sheet = field.closest<HTMLElement>('dialog[open], [data-review-drawer]');
    if (!sheet) return clear();
    if (sheet !== fitted) clear();
    fitted = sheet;
    const zoom = cssZoomOf(sheet);
    sheet.style.setProperty("--comment-top", Math.max(0, view.offsetTop) / zoom + "px");
    sheet.style.setProperty("--comment-height", view.height / zoom + "px");
    sheet.dataset.commentViewport = view.height / zoom < 260 ? "short" : "normal";
    // Scroll a single inner pane, not all ancestors via scrollIntoView().
    for (let box = field.parentElement; box; box = box.parentElement) {
      if (box.scrollHeight > box.clientHeight && /^(auto|scroll)$/.test(getComputedStyle(box).overflowY)) {
        const rect = field.getBoundingClientRect();
        const pane = box.getBoundingClientRect();
        // Keep Send reachable alongside the input when both fit. Leave room
        // for the active line when a long form needs its own scroll.
        const actions = field.closest("details[data-position]")
          ?.querySelector<HTMLElement>(":scope > label ~ div > button[data-bare]:enabled")
          ?? field.closest("[data-reply-editor], form")
            ?.querySelector<HTMLElement>('[data-reply-actions], button[type="submit"]');
        const bar = actions?.parentElement;
        const end = bar && getComputedStyle(bar).position === "sticky"
          ? rect.bottom + bar.getBoundingClientRect().height + 12
          : actions?.getBoundingClientRect().bottom ?? rect.bottom;
        const bottom = Math.max(rect.bottom, Math.min(end, rect.top + pane.height - 16));
        const delta = bottom > pane.bottom - 8 ? bottom - pane.bottom + 8
          : rect.top < pane.top + 8 ? rect.top - pane.top - 8 : 0;
        if (delta) box.scrollTop += delta / cssZoomOf(box);
        break;
      }
      if (box === sheet) break;
    }
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(fit);
  };
  view.addEventListener("resize", schedule);
  view.addEventListener("scroll", schedule);
  window.addEventListener("resize", schedule);
  document.addEventListener("focusin", schedule);
  // An instruction grows with its contents without a viewport resize.
  // Read the new layout after React commits, never refocus or rewrite the input.
  const followInput = (event: Event) => {
    if (event.target === document.activeElement && isReply(document.activeElement)) schedule();
  };
  document.addEventListener("input", followInput);
  if (isReply(document.activeElement)) schedule();
  return () => {
    if (frame) cancelAnimationFrame(frame);
    view.removeEventListener("resize", schedule);
    view.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    document.removeEventListener("focusin", schedule);
    document.removeEventListener("input", followInput);
    clear();
  };
}
