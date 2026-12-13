import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ProblemReportForm } from "@ductura/ui";

import { messagesHr } from "../../../../../locales/hr.ts";
import { messagesEn as en } from "../../../../../locales/en.ts";

const view = { categories: [], counter: "0 od 1000 znakova", check: null, alert: null, status: null, sent: null, ended: null, button: null };
const labels = (hint?: string) => ({
  intro: "i", categoryLegend: "c", description: "Opis", descriptionHint: hint, attachedTitle: "a", attached: [], noContent: "n",
});
const render = (hint?: string) =>
  renderToStaticMarkup(createElement(ProblemReportForm, { view, labels: labels(hint), description: "", onDescription: () => {}, onCategory: () => {}, onSubmit: () => {} }));

describe("problem report description hint", () => {
  it("catalogue carries the instruction", () => {
    expect(messagesHr.support.descriptionHint).toBe("Ne upisujte imena ni osobne podatke.");
    expect(en.support.descriptionHint).toBeTruthy();
  });
  it("is shown with the description field, before the counter", () => {
    expect(render(messagesHr.support.descriptionHint)).toContain("Ne upisujte imena ni osobne podatke. 0 od 1000 znakova");
  });
  it("is absent without the label", () => {
    expect(render()).not.toContain("Ne upisujte imena");
  });
});
