// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";

import { useFocusAfterWrite } from "./focus-after-write";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let answered: () => void;
/** `button`: how the control that started the write is drawn now. */
function View({ button }: { button: "live" | "disabled" | "gone" }) {
  const focus = useFocusAfterWrite<HTMLParagraphElement>(button);
  answered = focus.answered;
  return h("div", null, h("p", { ref: focus.ref, tabIndex: -1 }, "odgovor"), h("input"),
    button === "gone" ? null : h("button", { disabled: button === "disabled" }, "Radnja"));
}
const draw = (button: "live" | "disabled" | "gone") => act(() => root.render(h(View, { button })));
const at = () => document.activeElement?.tagName;

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  draw("live");
  document.querySelector("button")!.focus();
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

it.each(["disabled", "gone"] as const)("the focus goes to the answer when the button is %s only after the value is read again", (later) => {
  act(() => answered());
  expect(at()).toBe("BUTTON");
  draw(later);
  expect(at()).toBe("P");
});
it("a focus the person has moved stays where it is", () => {
  act(() => answered());
  document.querySelector("input")!.focus();
  draw("gone");
  expect(at()).toBe("INPUT");
});
it("nothing moves the focus before a write has been answered", () => {
  draw("gone");
  expect(at()).toBe("BODY");
});
