import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));

const { FlowFrame, FlowStep } = await import("./Flow");
const { default: WorkSheet, sheetBlocks } = await import("./WorkSheet");
type Nodes = Parameters<typeof sheetBlocks>[0];

const words = (html: string) => html.replace(/<svg.*?<\/svg>/g, "").split(/<[^>]+>/).join("");
const frame = (course: string, title: string, child: ReactNode = h(FlowStep, { title: "Izjava", current: 2 })) =>
  renderToStaticMarkup(h(FlowFrame, { workHref: "/rad", course, title, label: "Izjava", children: child }));
const nodes = [
  { type: "heading", children: [{ text: "Uvod" }] },
  { type: "paragraph", children: [{ text: "Ogledna " }, { text: "rečenica." }] },
  { type: "paragraph", children: [{ text: "  " }] },
] as unknown as Nodes;

describe("the frame of the submission", () => {
  it("the path joins the course, the title and the step", () => {
    expect(words(frame("Uvod u povijest umjetnosti", "Seminarski rad 1"))).toContain("Uvod u povijest umjetnosti / Seminarski rad 1 / Izjava");
    expect(words(frame("", "Seminarski rad 1"))).toContain("Natrag na radSeminarski rad 1 / Izjava");
  });

  it("there is no path without a checked work", () => {
    expect(frame("", "")).not.toContain("Put do rada");
  });

  it("names five steps, marks the current one and what is behind it, and offers none as a control", () => {
    const list = /<ol.*?<\/ol>/.exec(frame("", "Rad"))![0];
    expect([...list.matchAll(/<li.*?<\/li>/g)].map(([item]) => words(item))).toEqual(["1 Tekst", "2 Izjava", "3 Prije predaje", "4 Predaja", "5 Potvrda"]);
    expect(list.match(/aria-current="step"/g)).toHaveLength(1);
    expect(list.match(/data-done/g)).toHaveLength(1);
    expect(list).not.toMatch(/<a|<button/);
  });

  it("no step is claimed while it is not known", () => {
    expect(frame("", "Rad", h(FlowStep, { title: "Potvrda" }))).not.toContain("<ol");
  });
});

describe("the sheet of paper", () => {
  it("holds only the text that was read, without empty blocks", () => {
    expect(sheetBlocks(nodes)).toEqual([{ kind: "h", text: "Uvod" }, { kind: "p", text: "Ogledna rečenica." }]);
  });

  it("is a picture for the eye, headed by the work's own course and title", () => {
    const html = frame("Kolegij", "Naslov rada", h(WorkSheet, { nodes }));
    const sheet = html.slice(html.indexOf('aria-hidden="true"', html.indexOf("<main")));
    expect(words(`<i ${sheet}`)).toBe("KolegijNaslov radaUvodOgledna rečenica.");
  });
});
