// @vitest-environment jsdom
// /ustanova: the counts of the administrator's own institution, and what is said when they cannot be read. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";
import { OverviewPanel } from "./InstitutionPanels";
import { institutionHostMessages as h } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = messagesHr.institutionOverview;
const ORDER = ["confirmedTeachers", "teacherCandidates", "teachersWithoutAffiliation", "courses", "students"] as const;
const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const refusal = (status: number) => Response.json({ error: "x", code: "x", messageKey: "errors.x", status }, { status });

let root: Root | undefined;
let host: HTMLElement;
let paths: string[] = [];
let years: string[] = [];
/** The status of each read by the end of its path. */
let status: Record<"teachers" | "academic-years" | "courses", number>;

beforeEach(() => {
  paths = [];
  years = ["2026/2027", "2025/2026"];
  status = { teachers: 200, "academic-years": 200, courses: 200 };
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "https://ductura.example.invalid");
    paths.push(url.pathname + url.search);
    const name = url.pathname.split("/").at(-1) as keyof typeof status;
    if (status[name] !== 200) return refusal(status[name]);
    if (name === "academic-years") return Response.json({ years });
    if (name === "courses") {
      return Response.json({ academicYear: "2026/2027", courses: [
        { courseId: id(5), name: "Ogledni seminar", students: 1200, holder: null, team: [], groups: [] },
        { courseId: id(6), name: "Drugi seminar", students: 50, holder: null, team: [], groups: [] },
      ] });
    }
    return Response.json({
      pending: [{ personId: id(1), name: { givenName: "Ana", familyName: "Ogledna" }, revokedAt: null }],
      confirmed: [
        { personId: id(2), name: null, confirmedAt: "2026-10-01T08:00:00.000Z", forReview: true },
        { personId: id(3), name: { givenName: "Ivo", familyName: "Primjer" }, confirmedAt: "2026-10-02T08:00:00.000Z", forReview: false },
        { personId: id(4), name: { givenName: "Eva", familyName: "Izmišljena" }, confirmedAt: "2026-10-02T08:00:00.000Z", forReview: false },
      ],
    });
  }));
});
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

async function show() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(OverviewPanel)); });
  await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
}
const text = () => host.textContent ?? "";
const noCounts = () => { for (const key of ORDER) expect(text()).not.toContain(t.counts[key].label); };

describe("OverviewPanel", () => {
  it("shows the five counts in order, each with its own label, and nothing to press", async () => {
    await show();
    expect(text()).toContain(t.lead);
    const items = [["confirmedTeachers", "3"], ["teacherCandidates", "1"], ["teachersWithoutAffiliation", "1"], ["courses", "2"], ["students", "1.250"]] as const;
    let from = 0;
    for (const [key, value] of items) {
      const at = text().indexOf(`${t.counts[key].label}${value} `, from);
      expect(at, key).toBeGreaterThanOrEqual(from);
      from = at + 1;
    }
    expect(host.querySelectorAll("a, button, form")).toHaveLength(0);
    expect(paths.filter((path) => path.includes("/admin/courses"))).toHaveLength(1);
    expect(decodeURIComponent(paths.find((path) => path.includes("/admin/courses"))!)).toContain("2026/2027");
  });

  it("says that there is no academic year and asks for no courses", async () => {
    years = [];
    await show();
    expect(text()).toContain(h.noYear);
    expect(paths.some((path) => path.includes("/admin/courses"))).toBe(false);
  });

  it.each([[401, h.signedOut], [403, h.denied], [503, t.unavailable]])("shows no count after %i and reads again on request", async (code, message) => {
    status.teachers = code;
    await show();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(message);
    noCounts();
    status.teachers = 200;
    const retry = [...host.querySelectorAll("button")].find((b) => b.textContent === t.retry)!;
    await act(async () => { retry.click(); });
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    expect(host.querySelector("[role=alert]")).toBeNull();
    expect(text()).toContain(t.counts.students.label);
  });

  it("shows no half of the counts when only the last read is refused", async () => {
    status.courses = 401;
    await show();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(h.signedOut);
    noCounts();
  });
});
