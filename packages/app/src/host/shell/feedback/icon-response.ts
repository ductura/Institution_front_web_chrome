import { mayMove, run } from "./quiet";

const CONTROL = "button,a[href],summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=option],[role=switch],[role=checkbox],[role=radio],label,search";
const GLYPH = "svg,img,[data-icon],[data-art]";
const SURFACE = "dialog,[popover],[role=dialog],[role=menu]";
const SYMBOL = /^[+×−…✕←→↑↓‹›✓✎⚙▾▴▸★☆↗]$/u;
const STILL = "svg svg,figure,picture source,[role=chart],[inert]";

const sized = (el: Element, most: number) => {
  const { width, height } = el.getBoundingClientRect();
  return width >= 4 && height >= 4 && width <= most && height <= most;
};
function respond(icon: Element, press: boolean) {
  run(icon, "icon", [
    { scale: "1" }, { scale: press ? ".86" : "1.14", offset: .32 }, { scale: press ? "1.08" : "1.04", offset: .64 }, { scale: "1" },
  ], { duration: press ? 360 : 490, easing: "ease-in-out" });
}

/** The icon of a control answers the pointer, the press and the keyboard; its label and its target stay where they are. */
export function iconResponse(): () => void {
  let touched: EventTarget | null = null;
  function on(event: Event) {
    const { target, type } = event;
    if (!(target instanceof Element)) return;
    const pointer = event instanceof PointerEvent ? event : null;
    const from = event instanceof PointerEvent || event instanceof FocusEvent ? event.relatedTarget : null;
    if (type === "pointerdown") {
      if (pointer?.isPrimary === false || (pointer?.button ?? 0) > 0) return;
      touched = pointer?.pointerType === "touch" ? target : null;
    }
    // A finger's press also moves the focus; that must not replace the press by the hover.
    if (type === "focusin" && ((touched instanceof Node && target.contains(touched)) || !target.matches(":focus-visible"))) return;
    if (type === "pointerover" && pointer?.pointerType === "touch") return;
    if (event instanceof KeyboardEvent) {
      touched = null;
      if (event.repeat || (event.key !== "Enter" && event.key !== " ") || target.matches("input,textarea,select")) return;
    }
    const press = type === "pointerdown" || type === "keydown";
    const near = target.closest(CONTROL);
    const control = near?.closest(SURFACE) === target.closest(SURFACE) ? near : null;
    if (!mayMove(control ?? target)) return;
    if (control === null) {
      const icon = type === "pointerover" || type === "pointerdown" ? target.closest(GLYPH) : null;
      if (icon === null || (from instanceof Node && icon.contains(from)) || icon.closest(STILL) || !sized(icon, 76)) return;
      respond(icon, press);
      return;
    }
    if (control.matches(":disabled,[aria-disabled=true]")) return;
    if (type === "pointerover" && from instanceof Node && control.contains(from)) return;
    const icons = [...control.querySelectorAll(GLYPH + ",span,i,b")].filter((icon) =>
      icon.closest(CONTROL) === control && !icon.closest(STILL) &&
      (icon.matches(GLYPH) || SYMBOL.test(icon.textContent?.trim() ?? "")) && sized(icon, 84));
    for (const icon of icons) if (!icons.some((other) => other !== icon && other.contains(icon))) respond(icon, press);
    if (icons.length === 0 && SYMBOL.test(control.textContent?.trim() ?? "")) respond(control, press);
  }
  const types = ["pointerover", "pointerdown", "focusin", "keydown"];
  for (const type of types) document.addEventListener(type, on, true);
  return () => { for (const type of types) document.removeEventListener(type, on, true); };
}
