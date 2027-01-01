// @vitest-environment jsdom
import { expect, it } from "vitest";
import { measureAtPageWidth } from "./pages";

it.each([0.81, 1])("restores the reading scale and leaves the text size and scroll offsets alone at %s", fit => {
  const port = document.createElement("section");
  port.style.setProperty("--sheet-fit", String(fit));
  port.style.setProperty("--tz", "1.25");
  port.scrollLeft = 19;
  port.scrollTop = 703;
  const read = () => {
    expect(port.style.getPropertyValue("--sheet-fit")).toBe("1");
    expect(port.style.getPropertyValue("--tz")).toBe("1.25");
    return 17;
  };
  expect(measureAtPageWidth(port, fit, read)).toBe(17);
  expect(port.style.getPropertyValue("--sheet-fit")).toBe(String(fit));
  expect(() => measureAtPageWidth(port, fit, () => { read(); throw new Error("budget"); })).toThrow("budget");
  expect(port.style.getPropertyValue("--sheet-fit")).toBe(String(fit));
  expect(port.style.getPropertyValue("--tz")).toBe("1.25");
  expect([port.scrollLeft, port.scrollTop]).toEqual([19, 703]);
});
