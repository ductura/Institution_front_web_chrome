// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { firstField } from "./first-field";

afterEach(() => { document.body.innerHTML = ""; });

describe("firstField", () => {
  it("is the first field that can be written in, in the window on top", () => {
    document.body.innerHTML = `<input id="page"><dialog open><input id="below"></dialog><dialog open><button>X</button><input disabled><textarea id="top"></textarea></dialog>`;
    expect(firstField.current?.id).toBe("top");
  });
  it("is nothing without an open window or without a field in it, so the close button keeps the focus", () => {
    document.body.innerHTML = `<input><dialog><input></dialog>`;
    expect(firstField.current).toBeNull();
    document.body.innerHTML = `<input><dialog open><button>X</button></dialog>`;
    expect(firstField.current).toBeNull();
  });
});
