import { expect, test, vi } from "vitest";

const fresh = async () => {
  vi.resetModules();
  return import("./table-reader");
};
const html = "<table><tr><td>a</td></tr></table>";

test("a failed load of the reader is remembered, says so and is tried again", async () => {
  const { loadTableReader, tableReaderReady, tableReaderFailed, readCellRange } = await fresh();
  const load = vi.fn(async () => (await import("./paste-tables")).htmlCellRange).mockRejectedValueOnce(new Error("offline"));
  expect(await loadTableReader(load)).toBe(false);
  expect(tableReaderFailed()).toBe(true);
  expect(tableReaderReady()).toBe(false);
  expect(readCellRange(html)).toBeNull();
  expect(await loadTableReader(load)).toBe(true);
  expect(tableReaderFailed()).toBe(false);
  expect(readCellRange(html)).toEqual([["a"]]);
  expect(await loadTableReader(load)).toBe(true);
  expect(load).toHaveBeenCalledTimes(2);
});

test("cells are not read before the reader has loaded, and are with the default reader", async () => {
  const { readCellRange, loadTableReader } = await fresh();
  expect(readCellRange(html)).toBeNull();
  await loadTableReader();
  expect(readCellRange(html)).toEqual([["a"]]);
});
