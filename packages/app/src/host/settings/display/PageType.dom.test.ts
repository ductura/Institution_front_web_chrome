// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { originalType, parseType, usePageType, type PageType } from "./PageType";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("restores local font pairs and lets a title override follow the profile body", () => {
  function Preview(props: PageType) {
    usePageType(props);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  const css = document.documentElement.style;
  const render = (value: unknown) => act(() => root.render(h(Preview, parseType(value))));
  try {
    render({face: "Inter", heading: "Fraunces", leading:175});
    expect(document.documentElement.dataset.typeLeading).toBe("175");
    expect(parseType({leading:-10})).toEqual(originalType);
    expect(css.getPropertyValue("--page-type-body")).toContain("Inter Variable");
    expect(css.getPropertyValue("--page-type-head")).toContain("Fraunces Variable");
    render({heading: "Lora"});
    expect(document.documentElement.dataset.typeLeading).toBeUndefined();
    expect(css.getPropertyValue("--page-type-body")).toBe("");
    expect(css.getPropertyValue("--page-type-head")).toContain("Lora Variable");
    render({face: "Manrope", heading: "missing"});
    expect(css.getPropertyValue("--page-type-head")).toContain("Manrope");
    expect(parseType({heading: "missing", face: "external"})).toEqual(originalType);
  } finally {
    act(() => root.unmount());
  }
  expect(document.documentElement.dataset.pageHeading).toBeUndefined();
  expect(css.getPropertyValue("--page-type-head")).toBe("");
});

// Fontsource 6 no longer exports metadata.json. Check the installed license
// and the same two local subsets the editor actually loads.
const resolveFont = createRequire(import.meta.url).resolve;
it.each([
  "Bitter", "Fraunces", "Inter", "Lora", "Montserrat", "Nunito",
  "Outfit", "Raleway", "Rubik", "Sora", "Space Grotesk", "Work Sans",
])("offers locally licensed %s with both Croatian character subsets", family => {
  const name = family.toLowerCase().replaceAll(" ", "-");
  const pkg = "@fontsource-variable/" + name;
  const manifest = JSON.parse(readFileSync(resolveFont(pkg + "/package.json"), "utf8"));
  expect(manifest.license).toBe("OFL-1.1");
  const css = readFileSync(resolveFont(pkg + "/index.css"), "utf8");
  expect(css).toContain(`font-family: '${family} Variable'`);
  for (const subset of ["latin", "latin-ext"]) {
    const file = `${name}-${subset}-wght-normal.woff2`;
    expect(css).toContain(file);
    expect(readFileSync(resolveFont(pkg + "/files/" + file)).toString("ascii", 0, 4)).toBe("wOF2");
  }
  expect(parseType({ face: family }).face).toBe(family);
});
