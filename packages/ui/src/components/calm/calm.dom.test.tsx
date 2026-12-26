// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CalmFilters, CalmGroup, CalmRow, CalmRows, Highlight, RowAction } from "./Calm";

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
  act(() => root?.render(ui));
  return host;
}

describe("CalmFilters", () => {
  it("draws each view as a pressed-state button with its count for assistive technology", () => {
    const onChange = vi.fn();
    const el = mount(<CalmFilters label="Prikaz" value="all" onChange={onChange}
      filters={[{ value: "all", label: "Sve", count: 4 }, { value: "late", label: "Rok prošao", count: 1, disabled: true }]} />);
    const group = el.querySelector('[role="group"]');
    expect(group?.getAttribute("aria-label")).toBe("Prikaz");
    const buttons = [...el.querySelectorAll("button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Sve, 4", "Rok prošao, 1"]);
    expect(buttons[0]?.getAttribute("aria-pressed")).toBe("true");
    expect(buttons[1]?.disabled).toBe(true);
    // The rolling number is for the eye; its value is set through the CSSOM, never a style attribute in markup.
    const num = buttons[0]?.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(num.style.getPropertyValue("--calm-n")).toBe("4");
    act(() => buttons[0]?.click());
    expect(onChange).toHaveBeenCalledWith("all");
  });

  it("puts the sort at the end of the line, outside the group of views", () => {
    const el = mount(<CalmFilters label="Prikaz" value="all" onChange={() => undefined} end="Po roku" filters={[{ value: "all", label: "Sve", count: 4 }]} />);
    expect(el.querySelector('[role="group"]')?.textContent).not.toContain("Po roku");
    expect(el.firstElementChild?.lastElementChild?.textContent).toBe("Po roku");
  });
});

describe("CalmFilters without a count", () => {
  it("shows the word alone while the count is not known, with no zero and no dash", () => {
    const el = mount(<CalmFilters label="Prikaz" value="all" onChange={() => undefined} filters={[{ value: "all", label: "Sve" }, { value: "late", label: "Kasni", count: 0 }]} />);
    expect([...el.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Sve", "Kasni, 0"]);
  });
});

describe("RowAction", () => {
  it("is a link where it leads somewhere and a button where it does something, with a decorative arrow", () => {
    const onClick = vi.fn();
    const el = mount(<><RowAction href="/rad" label="Otvori rad Esej">Otvori</RowAction><RowAction onClick={onClick}>Pokušaj ponovno</RowAction></>);
    const link = el.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/rad");
    expect(link?.getAttribute("aria-label")).toBe("Otvori rad Esej");
    expect(link?.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    const button = el.querySelector("button");
    expect(button?.type).toBe("button");
    expect(button?.textContent).toBe("Pokušaj ponovno");
    act(() => button?.click());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does nothing while it is busy but keeps the focus, and is no link when disabled", () => {
    const onClick = vi.fn();
    const el = mount(<><RowAction busy onClick={onClick}>Pokušaj ponovno</RowAction><RowAction disabled href="/rad">Otvori</RowAction></>);
    const [busy, disabled] = [...el.querySelectorAll("button")];
    busy?.focus();
    act(() => busy?.click());
    expect(onClick).not.toHaveBeenCalled();
    expect(busy?.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(busy);
    expect(disabled?.disabled).toBe(true);
    expect(el.querySelector("a")).toBeNull();
  });
});

describe("CalmGroup", () => {
  it("folds under a summary, open at first, and says the count in words after the name", () => {
    const el = mount(<CalmGroup heading="Biologija" count={3} countText={(n) => `${n} zadatka`} note="1 od 3 predano"><p>retci</p></CalmGroup>);
    const details = el.querySelector("details");
    expect(details?.open).toBe(true);
    expect(el.querySelector("summary h3")?.textContent).toBe("Biologija3, 3 zadatka");
    expect(el.textContent).toContain("1 od 3 predano");
  });

  it("stands as a plain section when it does not fold", () => {
    const el = mount(<CalmGroup heading="Arhiva" foldable={false}><p>retci</p></CalmGroup>);
    expect(el.querySelector("details")).toBeNull();
    expect(el.querySelector("section h3")?.textContent).toBe("Arhiva");
  });

  it("names the non-folding section by its heading, so it is a named region", () => {
    const el = mount(<CalmGroup heading="Arhiva" foldable={false}><p>retci</p></CalmGroup>);
    const section = el.querySelector("section");
    const heading = el.querySelector("section h3");
    expect(heading?.id).toBeTruthy();
    expect(section?.getAttribute("aria-labelledby")).toBe(heading?.id);
  });
});

describe("CalmRows and CalmRow", () => {
  it("is a named list whose rows carry only the slots they are given", () => {
    const el = mount(
      <CalmRows label="Zadaci" dense>
        <CalmRow title="Esej" meta="Hrvatski" />
        <CalmRow title="Seminar" lead={<b>18</b>} trail={<b>23:59</b>} actions={<a href="/x">Nastavi</a>} details={<p>Upute</p>} />
      </CalmRows>,
    );
    const list = el.querySelector("ul");
    expect(list?.getAttribute("role")).toBe("list");
    expect(list?.getAttribute("aria-label")).toBe("Zadaci");
    expect(list?.hasAttribute("data-dense")).toBe(true);
    const [plain, full] = [...el.querySelectorAll("li")];
    expect(plain?.hasAttribute("data-lead")).toBe(false);
    expect(plain?.hasAttribute("data-trail")).toBe(false);
    expect(plain?.children).toHaveLength(1);
    expect(full?.hasAttribute("data-lead")).toBe(true);
    expect(full?.hasAttribute("data-trail")).toBe(true);
    expect(full?.querySelector("a")?.textContent).toBe("Nastavi");
    expect(full?.textContent).toContain("Upute");
  });
});

describe("CalmRows in look A", () => {
  it("marks the list, and only when asked", () => {
    const el = mount(<><CalmRows line><CalmRow title="Esej" /></CalmRows><CalmRows><CalmRow title="Esej" /></CalmRows></>);
    expect([...el.querySelectorAll("ul")].map((list) => list.hasAttribute("data-line"))).toEqual([true, false]);
  });
});

describe("Highlight", () => {
  it("is a region named by its label, with the aside only when given", () => {
    const el = mount(<Highlight id="po-n" label="Sljedeći rok" title="Esej" aside={<b>23:59</b>} actions={<a href="/x">Nastavi</a>} />);
    const region = el.querySelector("section");
    expect(region?.getAttribute("aria-labelledby")).toBe("po-n");
    expect(el.querySelector("#po-n")?.textContent).toBe("Sljedeći rok");
    expect(region?.hasAttribute("data-aside")).toBe(true);
    act(() => root?.render(<Highlight label="Sljedeći rok" title="Esej" />));
    expect(el.querySelector("section")?.hasAttribute("data-aside")).toBe(false);
  });
});
