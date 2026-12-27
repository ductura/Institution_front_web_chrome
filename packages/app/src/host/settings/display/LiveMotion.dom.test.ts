// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { previewOnPage, targets } from "./LiveMotion";

it("previews only the chosen page filter without activating it or animating navigation", () => {
  const shell = document.createElement("div");
  shell.setAttribute("data-shell", "");
  shell.innerHTML = '<aside><button aria-pressed="false">Izbornik</button></aside><main data-page="true"><div role="group"><button aria-pressed="true">Za predaju<span>7</span></button><button aria-pressed="false">Predano</button></div></main>';
  document.body.append(shell);
  const buttons = Array.from(shell.querySelectorAll("button"));
  const cancel = vi.fn();
  const click = vi.fn();
  for (const button of buttons) {
    Object.defineProperties(button, { offsetWidth:{value:90},offsetHeight:{value:44} });
    Object.assign(button, { animate: vi.fn(() => ({ cancel })) });
    button.addEventListener("click", click);
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue(new DOMRect(80, 120, 90, 44));
  }
  try {
    const items = targets("tabs");
    expect(items.map(x => x.name)).toEqual(["Za predaju","Predano"]);
    const stop = previewOnPage(items[1]!.el, "tabs", 1);
    expect(buttons[0]!.animate).not.toHaveBeenCalled();
    expect(buttons[1]!.animate).not.toHaveBeenCalled();
    expect(buttons[2]!.animate).toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
    expect(buttons[2]!.getAttribute("aria-pressed")).toBe("false");
    stop();
    expect(cancel).toHaveBeenCalled();
  } finally { shell.remove(); }
});
