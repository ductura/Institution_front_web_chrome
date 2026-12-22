// @vitest-environment jsdom
// "Dnevnik radnji operatera" around midnight: the period asked for and the time shown are on the institution's clock.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { OPERATOR_LOG, PAGES } from "../../../routes";
import { HostContext } from "../../context";
import OperatorLogPage from "./OperatorLogPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const host = document.createElement("div");

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("u pola sata iza ponoći ustanove dan je već novi, u razdoblju, u upitu i u retku", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-09T23:30:00.000Z") });
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    urls.push(String(input instanceof Request ? input.url : input));
    return Response.json({ next: null, entries: [{
      seq: 1, at: "2026-12-09T23:29:00.000Z", actorKind: "account", actorId: null, actorRole: "operator", actorName: null, systemJob: null,
      action: "log_read", subjectKind: "none", subjectId: null, requestId: null, sessionId: null, deviceLabel: null,
    }] });
  });
  document.body.append(host);
  root = createRoot(host);
  const page = PAGES.find((candidate) => candidate.path === OPERATOR_LOG)!;
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(OperatorLogPage)));
  });
  await act(async () => { await new Promise((done) => setTimeout(done, 0)); });

  expect([...host.querySelectorAll<HTMLInputElement>('input[type="date"]')].map(({ value }) => value)).toEqual(["2026-12-04", "2026-12-10"]);
  const query = new URL(urls[0]!, "https://ductura.example.invalid").searchParams;
  expect([query.get("from"), query.get("to")]).toEqual(["2026-12-03T23:00:00.000Z", "2026-12-10T22:59:59.999Z"]);
  expect(host.querySelector("tbody time")!.textContent).toMatch(/^10\. .*\b0?0:29:00$/);
});
