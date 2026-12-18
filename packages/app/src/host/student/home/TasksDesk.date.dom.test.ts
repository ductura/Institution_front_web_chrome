// @vitest-environment jsdom
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
import { Row } from "./TasksDesk";
import type { TaskRow } from "./model";

const receipt = { submittedAt: "2026-06-30T22:15:00Z", afterDeadline: false };
function render(kind: TaskRow["kind"], submitted: TaskRow["submitted"]) {
  const row: TaskRow = {
    id: "essay", title: "Probni esej", course: "Probni kolegij", typeLabel: "Esej", practice: false,
    originalDueAt: "2026-06-20T10:00:00Z", dueAt: "2026-08-03T08:30:00Z", extended: true, kind, ...(submitted === undefined ? {} : { submitted }),
  };
  const host = document.createElement("ul");
  host.innerHTML = renderToStaticMarkup(h(Row, { row, now: Date.parse("2026-07-02T10:00:00Z"), base: "/aplikacija" }));
  return [...host.querySelectorAll('[aria-hidden="true"] b, [aria-hidden="true"] small')].map(el => el.textContent);
}

it("uses the receipt date and time in Zagreb for both the calendar and clock", () => {
  expect(render("predano", receipt)).toEqual(["1", "srp", "00:15"]);
});

it("leaves the calendar and clock blank without a submission time", () => {
  expect(render("predano", null)).toEqual([]);
  expect(render("predano", undefined)).toEqual([]);
});

it("still shows the effective deadline for open work", () => {
  expect(render("rad", null)).toEqual(["3", "kol", "10:30"]);
});
