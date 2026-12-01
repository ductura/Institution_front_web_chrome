import { expect, it } from "vitest";
import { scanBarcode } from "./barcode";

const blob = new Blob(["x"]);
const detector = (values: string[] | Error) => class { async detect() { if (values instanceof Error) throw values; return values.map((rawValue) => ({ rawValue })); } };

it("reads an ISBN, or explains why not", async () => {
  expect(await scanBarcode(blob, undefined)).toEqual({ kind: "unsupported" });
  expect(await scanBarcode(blob, detector(["4006381333931", "9780306406157"]))).toEqual({ kind: "isbn", isbn: "9780306406157" });
  expect(await scanBarcode(blob, detector([]))).toEqual({ kind: "none" });
  expect(await scanBarcode(blob, detector(["4006381333931", "9780306406159"]))).toEqual({ kind: "failed" });
  expect(await scanBarcode(blob, detector(new Error("x")))).toEqual({ kind: "failed" });
});
