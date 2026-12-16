// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { UiLocaleContext } from "../i18n";
import { DataTable, type DataTableColumn } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rows = [{ name: "Žir", total: 4 }, { name: "List", total: 2 }];
type Row = typeof rows[number];
const columns: DataTableColumn<Row>[] = [
  { id: "name", rowHeader: true, header: "Naziv", cell: r => r.name },
  { id: "status", header: "Status", cell: () => "Otvoreno" },
  { id: "total", header: "Ukupno", cell: r => r.total, sortValue: r => r.total },
];
const host = document.createElement("div");
let root: Root;
const key = "ductura.table.columns.v1.demo";
function mount(scope = "demo") {
  root = createRoot(host);
  act(() => root.render(<DataTable caption="Primjer" columns={columns} rows={rows}
    rowKey={r => r.name} empty="Prazno" searchText={r => r.name} summaryColumn="status"
    columnPicker={{ scope, optional: ["name", "total", "status"] }} />));
}
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  localStorage.clear();
});
const click = (selector: string) => act(() => host.querySelector<HTMLElement>(selector)!.click());

it("filters in Croatian, counts results and leaves the query out of storage", () => {
  document.body.append(host);
  mount();
  const field = host.querySelector<HTMLInputElement>("input[type=search]")!;
  function type(value: string) {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  type(" ŽI ");
  expect(host.querySelector("tbody")?.textContent).not.toContain("List");
  expect(host.textContent).toContain("Rezultati: 1");
  type("zir");
  expect(host.querySelector("tbody")?.textContent).toContain("Žir");
  type("Kamen");
  expect(host.textContent).toContain("Nema rezultata");
  expect(document.getElementById(field.getAttribute("aria-describedby")!)?.textContent).toContain("Nema rezultata");
  expect(Array.from(host.querySelectorAll("button")).filter(button => button.textContent === "Očisti pretragu")).toHaveLength(1);
  host.querySelector<HTMLButtonElement>("input[type=search] + button")!.focus();
  click("input[type=search] + button");
  expect(document.activeElement).toBe(field);
  expect(field.hasAttribute("aria-describedby")).toBe(false);
  expect(host.textContent).toContain("Rezultati: 2");
  expect(localStorage.length).toBe(0);
});

it("stores only optional ids, preserves mobile labels and clears a hidden sort", () => {
  mount();
  expect(host.querySelectorAll("input[type=checkbox]")).toHaveLength(1);
  click("thead button");
  expect(host.querySelector("tbody th")?.textContent).toContain("List");
  click("input[type=checkbox]");
  expect(host.querySelector("tbody th")?.textContent).toContain("Žir");
  expect(host.querySelectorAll("thead th")).toHaveLength(2);
  expect(localStorage.getItem(key)).toBe('["total"]');
  act(() => root.unmount());
  mount();
  expect(host.querySelectorAll("thead th")).toHaveLength(2);
  click("details button");
  expect(host.querySelectorAll("thead th")).toHaveLength(3);
  expect(localStorage.getItem(key)).toBeNull();
  click("tbody th button");
  expect(host.querySelector("tr[data-fold]")?.getAttribute("data-fold")).toBe("open");
});

it("respects schema boundaries even with stale or inaccessible storage", () => {
  localStorage.setItem(key, '["status","name","total"]');
  mount();
  expect(host.querySelectorAll("thead th")).toHaveLength(2);
  act(() => root.unmount());
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("disabled"); });
  mount("other");
  expect(host.querySelectorAll("thead th")).toHaveLength(3);
  click("input[type=checkbox]");
  expect(host.querySelectorAll("thead th")).toHaveLength(2);
});

it("reports changes to the host without overriding restored state", () => {
  const onSortChange = vi.fn();
  const onExpandedRowsChange = vi.fn();
  root = createRoot(host);
  act(() => root.render(<DataTable caption="Primjer" columns={columns} rows={rows}
    rowKey={r => r.name} empty="Prazno" summaryColumn="status" expandedRows={["List"]}
    sortState={{ column: "total", direction: "ascending" }} onSortChange={onSortChange}
    onExpandedRowsChange={onExpandedRowsChange} />));
  click("thead button");
  expect(onSortChange).toHaveBeenCalledWith({ column: "total", direction: "descending" });
  expect(host.querySelector("tbody th")?.textContent).toContain("List");
  click("tbody th button");
  expect(onExpandedRowsChange).toHaveBeenCalledWith([]);
  expect(host.querySelector("tr[data-fold]")?.getAttribute("data-fold")).toBe("open");
});

it("updates every picker sharing a schema on one page", () => {
  root = createRoot(host);
  act(() => root.render(<>{["A", "B"].map(caption => <DataTable key={caption} caption={caption}
    columns={columns} rows={rows} rowKey={r => r.name} empty="Prazno"
    columnPicker={{ scope: "demo", optional: ["total"] }} />)}</>));
  click("input[type=checkbox]");
  expect(host.querySelectorAll("thead th")).toHaveLength(4);
  expect(host.querySelectorAll("input:checked")).toHaveLength(0);
});

it("clears a controlled query once on Escape and leaves paginated lists to the host", () => {
  root = createRoot(host);
  const change = vi.fn();
  const render = (paged: boolean) => act(() => root.render(<UiLocaleContext.Provider value="en">
    <DataTable caption="Example" columns={columns} rows={rows} rowKey={r => r.name} empty="Empty"
      searchText={r => r.name} searchQuery="Stone" onSearchChange={change}
      {...(paged ? { range: { start: 0, end: 1 } } : {})} />
  </UiLocaleContext.Provider>));
  render(false);
  expect(host.textContent).toContain("No matching results.");
  const field = host.querySelector<HTMLInputElement>("input[type=search]")!;
  const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  act(() => { field.dispatchEvent(escape); });
  expect(escape.defaultPrevented).toBe(true);
  expect(change).toHaveBeenCalledExactlyOnceWith("");
  render(true);
  expect(host.querySelector("input[type=search]")).toBeNull();
  expect(host.textContent).not.toContain("Clear search");
  expect(host.querySelector("tbody")?.textContent).toContain("Žir");
});

it("Escape returns focus to the column summary without dismissing the surrounding dialog", () => {
  document.body.append(host);
  mount();
  const outer = vi.fn();
  document.addEventListener("keydown", outer);
  try {
    click("summary");
    const box = host.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    box.focus();
    click("input[type=checkbox]");
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => { box.dispatchEvent(escape); });
    expect(host.querySelector("details")!.open).toBe(false);
    expect(document.activeElement).toBe(host.querySelector("summary"));
    expect(escape.defaultPrevented).toBe(true);
    expect(outer).not.toHaveBeenCalled();
    expect(localStorage.getItem(key)).toBe('["total"]');
  } finally {
    document.removeEventListener("keydown", outer);
  }
});

it("keeps the picker open during changes and closes after an outside click without taking focus", () => {
  document.body.append(host);
  mount();
  click("summary");
  click("input[type=checkbox]");
  expect(host.querySelector("details")!.open).toBe(true);
  const search = host.querySelector<HTMLInputElement>("input[type=search]")!;
  search.focus();
  click("input[type=search]");
  expect(host.querySelector("details")!.open).toBe(false);
  expect(document.activeElement).toBe(search);
  expect(host.querySelectorAll("thead th")).toHaveLength(2);
});
