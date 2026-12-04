// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { StateTag } from "../../state-tag";
import { Button } from "../Button";
import { ListRow, ListRows } from "./ListRow";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  document.body.replaceChildren();
});

function mount(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(ui));
}

describe("ListRow (7A)", () => {
  it("is a list of rows with name, meta, status and action", () => {
    mount(
      <ListRows label="Predaje">
        <ListRow name="Esej o Marulu" meta="Hrvatski jezik, rok 12. 12." status={<StateTag state="submitted" />} action={<Button tone="secondary">Otvori esej</Button>} />
        <ListRow name="Bilješke" />
      </ListRows>,
    );
    const list = document.querySelector("ul")!;
    expect(list.getAttribute("role")).toBe("list");
    expect(list.getAttribute("aria-label")).toBe("Predaje");
    const rows = document.querySelectorAll("li");
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("Esej o Marulu");
    expect(rows[0]!.textContent).toContain("Hrvatski jezik, rok 12. 12.");
    expect(rows[0]!.querySelector("button")?.textContent).toBe("Otvori esej");
    // A row without meta, status or action renders only the name.
    expect(rows[1]!.querySelectorAll("span")).toHaveLength(1);
    expect(rows[1]!.querySelector("button")).toBeNull();
    // The default look keeps the rule between rows.
    expect(list.hasAttribute("data-look")).toBe(false);
  });

  it("marks the card look on the list (wave 1)", () => {
    mount(<ListRows label="Radovi" look="card"><ListRow name="Esej" /></ListRows>);
    expect(document.querySelector("ul")!.getAttribute("data-look")).toBe("card");
  });
});
