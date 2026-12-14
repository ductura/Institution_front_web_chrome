// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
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
  vi.restoreAllMocks();
  localStorage.clear();
});
const click = (selector: string) => act(() => host.querySelector<HTMLElement>(selector)!.click());

it("filters in Croatian, counts results and leaves the query out of storage", () => {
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
  click("input[type=search] + button");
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
