// @vitest-environment jsdom
import bitter from "@fontsource-variable/bitter/metadata.json" with { type: "json" };
import fraunces from "@fontsource-variable/fraunces/metadata.json" with { type: "json" };
import inter from "@fontsource-variable/inter/metadata.json" with { type: "json" };
import lora from "@fontsource-variable/lora/metadata.json" with { type: "json" };
import montserrat from "@fontsource-variable/montserrat/metadata.json" with { type: "json" };
import nunito from "@fontsource-variable/nunito/metadata.json" with { type: "json" };
import outfit from "@fontsource-variable/outfit/metadata.json" with { type: "json" };
import raleway from "@fontsource-variable/raleway/metadata.json" with { type: "json" };
import rubik from "@fontsource-variable/rubik/metadata.json" with { type: "json" };
import sora from "@fontsource-variable/sora/metadata.json" with { type: "json" };
import spacegrotesk from "@fontsource-variable/space-grotesk/metadata.json" with { type: "json" };
import worksans from "@fontsource-variable/work-sans/metadata.json" with { type: "json" };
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

it("offers locally licensed families with both Croatian character subsets", () => {
  for (const font of [bitter, fraunces, inter, lora, montserrat, nunito, outfit, raleway, rubik, sora, spacegrotesk, worksans]) {
    expect(font.license.type).toBe("OFL-1.1");
    expect(font.subsets).toEqual(expect.arrayContaining(["latin", "latin-ext"]));
    expect(parseType({face: font.family}).face).toBe(font.family);
  }
});
