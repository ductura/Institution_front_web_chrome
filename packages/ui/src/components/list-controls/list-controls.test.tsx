// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { ListControls, type ListSort } from "./ListControls";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

const SORTS = [{ value: "rok", label: "Po roku" }, { value: "naziv", label: "Po nazivu" }] as const;

function Bar() {
  const [sort, setSort] = useState<ListSort>("rok");
  const [completed, setCompleted] = useState(true);
  return (
    <>
      <ListControls label="Prikaz popisa"
        sort={{ label: "Poredaj", value: sort, options: SORTS, onChange: setSort }}
        completed={{ label: "Prikaži dovršeno", checked: completed, onChange: setCompleted }} />
      <output>{`${sort} ${completed}`}</output>
    </>
  );
}

function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<Bar />));
  return host;
}

describe("ListControls", () => {
  it("shows only the controls it is given, in one named group", () => {
    const html = renderToStaticMarkup(<ListControls label="Prikaz popisa"><span>Grupiranje</span></ListControls>);
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Prikaz popisa"');
    expect(html).toContain("Grupiranje");
    expect(html).not.toContain("<select");
    expect(html).not.toContain('type="checkbox"');
  });

  it("reports the chosen order and the completed switch to the page", () => {
    const view = mount();
    const select = view.querySelector("select")!;
    const box = view.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(view.querySelector("output")!.textContent).toBe("rok true");
    act(() => {
      select.value = "naziv";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    act(() => box.click());
    expect(view.querySelector("output")!.textContent).toBe("naziv false");
    expect(box.checked).toBe(false);
  });

  it("keeps a disabled completed switch out of use", () => {
    const html = renderToStaticMarkup(<ListControls label="Prikaz popisa"
      completed={{ label: "Prikaži dovršeno", checked: true, disabled: true, hint: "Odabrano je samo predano.", onChange: () => undefined }} />);
    expect(html).toContain("disabled");
    expect(html).toContain("Odabrano je samo predano.");
  });
});
