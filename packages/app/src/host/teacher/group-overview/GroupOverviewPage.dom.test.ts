// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import type { RosterRead } from "../n04/model";

const read = vi.hoisted(() => vi.fn());
vi.mock("../n04/port", () => ({ courseStudentsPort: () => ({ read }) }));

import GroupOverviewPage from "./GroupOverviewPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik" }, role: "teacher" } as unknown as HostValue;
const roster = (group: string): RosterRead => ({ kind: "ready", data: { courseName: "Izmišljeni kolegij", students: [
  { studentId: "1", name: "Ana Šarić", group, works: [] },
] } });

describe("GroupOverviewPage", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  // Next.js hands the route parameter over already decoded; decoding it again broke "Grupa 50%" and changed "Grupa%20A".
  it.each(["Grupa 50%", "Grupa%20A"])("uses the route parameter %s as the group name, without decoding it again", async (group) => {
    read.mockResolvedValue(roster(group));
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(GroupOverviewPage, { courseId: "c1", group }))); });
    expect(host.querySelector('[data-testid="grupa-nema"]')).toBeNull();
    expect(host.querySelectorAll('[data-testid="grupa-student"]').length + (host.querySelector("h1")?.textContent?.includes(group) ? 1 : 0)).toBeGreaterThan(0);
  });
});
