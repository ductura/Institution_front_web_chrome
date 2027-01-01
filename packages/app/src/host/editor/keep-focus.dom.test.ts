// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { keepFocus } from "./keep-focus";

const undo: (() => void)[] = [];
afterEach(() => { for (const stop of undo.splice(0)) stop(); document.body.innerHTML = ""; });

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function card() {
  document.body.innerHTML = `<section id="root"><ul><li id="card"><button id="go">Go</button><button id="other">Other</button></li></ul></section><button id="out">Out</button>`;
  const byId = (id: string) => document.getElementById(id)!;
  undo.push(keepFocus(byId("root")));
  return byId;
}

describe("keepFocus (GR-80)", () => {
  it("moves the focus to the card when the focused control goes away", async () => {
    const byId = card();
    byId("go").focus();
    byId("go").remove();
    await tick();
    expect(document.activeElement).toBe(byId("card"));
  });

  it("moves it to the section when the whole card goes away", async () => {
    const byId = card();
    byId("go").focus();
    byId("card").remove();
    await tick();
    expect(document.activeElement).toBe(byId("root"));
  });

  it("moves it off a control that is switched off", async () => {
    const byId = card();
    byId("go").focus();
    byId("go").setAttribute("disabled", "");
    await tick();
    expect(document.activeElement).toBe(byId("card"));
  });

  it("leaves the focus where the person took it", async () => {
    const byId = card();
    byId("go").focus();
    byId("out").focus();
    byId("go").remove();
    await tick();
    expect(document.activeElement).toBe(byId("out"));
  });

  it("does not take the focus back after a press elsewhere", async () => {
    const byId = card();
    byId("go").focus();
    byId("out").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    (document.activeElement as HTMLElement).blur();
    byId("go").remove();
    await tick();
    expect(document.activeElement).toBe(document.body);
  });
});
