// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import bitter from "@fontsource-variable/bitter/package.json" with { type: "json" };
import fraunces from "@fontsource-variable/fraunces/package.json" with { type: "json" };
import inter from "@fontsource-variable/inter/package.json" with { type: "json" };
import lora from "@fontsource-variable/lora/package.json" with { type: "json" };
import montserrat from "@fontsource-variable/montserrat/package.json" with { type: "json" };
import nunito from "@fontsource-variable/nunito/package.json" with { type: "json" };
import outfit from "@fontsource-variable/outfit/package.json" with { type: "json" };
import raleway from "@fontsource-variable/raleway/package.json" with { type: "json" };
import rubik from "@fontsource-variable/rubik/package.json" with { type: "json" };
import sora from "@fontsource-variable/sora/package.json" with { type: "json" };
import spacegrotesk from "@fontsource-variable/space-grotesk/package.json" with { type: "json" };
import worksans from "@fontsource-variable/work-sans/package.json" with { type: "json" };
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
  ["Bitter", bitter], ["Fraunces", fraunces], ["Inter", inter], ["Lora", lora],
  ["Montserrat", montserrat], ["Nunito", nunito], ["Outfit", outfit], ["Raleway", raleway],
  ["Rubik", rubik], ["Sora", sora], ["Space Grotesk", spacegrotesk], ["Work Sans", worksans],
] as const)("offers locally licensed %s with both Croatian character subsets", (family, manifest) => {
  const name = family.toLowerCase().replaceAll(" ", "-");
  const pkg = "@fontsource-variable/" + name;
  expect(manifest.name).toBe(pkg);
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
