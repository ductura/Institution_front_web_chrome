// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { SubmissionReceipt } from "@/client/submission";
import { SubmissionRules } from "./SubmissionRules";
import { submissionStyleHr } from "./submission-style/messages.hr";

const assignmentId = "00000000-0000-4000-8000-0000000000a1";
const documentId = "ogledni-rad";
const first = "00000000-0000-4000-8000-0000000000b1";
const next = "00000000-0000-4000-8000-0000000000b2";
const rows = [{ submissionId: next, citationStyle: "ieee", printVersion: 4 }, { submissionId: first, citationStyle: "apa", printVersion: 2 }];
/** The application of a submission when the server sends neither field. */
const UNSENT = ["Nije navedeno.", "Nije navedeno."];
const answer = (submissions: object[] = rows) => Response.json({ submissions });
const receipt = (submissionId: string, version?: number) => ({
  payload: { documentId, assignmentId, assignmentVersion: version, submissionId, revision: 3 },
} as SubmissionReceipt);

function fixture(role: "student" | "teacher") {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const fetcher = vi.fn<typeof fetch>();
  const onSignedOut = vi.fn();
  let active = true;
  vi.stubGlobal("fetch", fetcher);
  const render = (id: string | null, version?: number, task = assignmentId) => act(() => {
    root.render(id === null ? null : h(SubmissionRules, {
      ...(role === "student" ? { role } : { role, documentId, current: () => active }),
      receipt: receipt(id, version), assignmentId: task, onSignedOut,
    }));
  });
  const click = async () => { await act(async () => host.querySelector("button")!.click()); };
  const cells = () => [...host.querySelectorAll("dd")].map(node => node.textContent);
  const stop = () => { active = false; };
  const cleanup = () => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); };
  return { host, render, click, fetcher, cells, stop, cleanup, onSignedOut };
}

for (const role of ["student", "teacher"] as const) {
  it(`${role} only asks about the chosen submission and distinguishes the receipt from separate reads`, async () => {
    const { host, render, click, fetcher, cells, cleanup } = fixture(role);
    try {
      render(first, 9, "drugi");
      expect(host.querySelector("button")).toBeNull();
      render(first, 9);
      expect(fetcher).not.toHaveBeenCalled();
      fetcher.mockResolvedValueOnce(answer());
      await click();
      expect(cells()).toEqual(["APA", "2", ...UNSENT]);
      expect(host.textContent).not.toContain(submissionStyleHr.unknownPrint);
      expect(host.textContent).toContain("Verzija zadatka na potvrdi: 9.");
      expect(host.textContent).toContain("Nisu dio potpisane potvrde.");
      expect(host.textContent).not.toContain(first);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(new URL(String(fetcher.mock.calls[0]![0])).pathname).toBe(role === "student"
        ? `/api/v1/student/assignments/${assignmentId}/submissions/citation-styles`
        : `/api/v1/teacher/works/${documentId}/submissions/citation-styles`);
      await click();
      expect(cells()).toEqual([]);
      render(next);
      fetcher.mockResolvedValueOnce(answer([{ submissionId: next, citationStyle: "fusnote" }]));
      await click();
      expect(cells()).toEqual(["Fusnote", "Nije navedena.", ...UNSENT]);
      expect(host.textContent).toContain("Verzija zadatka na potvrdi: nije navedena.");
      act(() => {
        window.dispatchEvent(new Event("pagehide"));
        expect(cells()).toEqual([]);
      });
      expect(cells()).toEqual([]);
      fetcher.mockResolvedValueOnce(answer([rows[1]!]));
      await click();
      expect(cells()).toEqual([]);
      expect(host.textContent).toContain("nisu dostupni");
    } finally { cleanup(); }
  });

  it(`${role} ignores old responses after withdrawal, replacement, cancellation or loss of access`, async () => {
    const { host, render, click, fetcher, cells, stop, cleanup } = fixture(role);
    try {
      for (const action of ["cancel", "withdraw", "replace", "revoke"]) {
        render(first, 7);
        let release!: (response: Response) => void;
        fetcher.mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
        await click();
        if (action === "replace") {
          render(next, 7);
          fetcher.mockResolvedValueOnce(answer());
          await click();
          expect(cells()).toEqual(["IEEE", "4", ...UNSENT]);
          expect(host.textContent).toContain(submissionStyleHr.unknownPrint);
        } else if (action === "cancel") await click();
        else if (action === "withdraw") render(null);
        else if (role === "teacher") stop();
        else act(() => { document.dispatchEvent(new Event("visibilitychange")); });
        await act(async () => { release(answer()); });
        expect(cells()).toEqual(action === "replace" ? ["IEEE", "4", ...UNSENT] : []);
      }
    } finally { cleanup(); }
  });
}

it("shows the recorded application, and an unrecorded one without claiming more than the reader was told", async () => {
  const apiVersion = "1.537.0";
  const componentsSha256 = "a".repeat(64);
  const hidden = "Nije zabilježeno ili je skriveno dok su imena studenata skrivena.";
  for (const [role, unrecorded, fingerprint] of [["student", "Nije zabilježeno.", "Zabilježen je."], ["teacher", hidden, componentsSha256]] as const) {
    const { render, click, fetcher, cells, cleanup } = fixture(role);
    try {
      render(first, 9);
      for (const [row, shown] of [
        [{ apiVersion, componentsSha256 }, [apiVersion, fingerprint]],
        [{ apiVersion, componentsSha256: null }, [apiVersion, "Nije zabilježeno."]],
        [{ apiVersion: null, componentsSha256: null }, [unrecorded, unrecorded]],
      ] as const) {
        fetcher.mockResolvedValueOnce(answer([{ ...rows[1]!, ...row }]));
        await click();
        expect(cells()).toEqual(["APA", "2", ...shown]);
        await click();
      }
    } finally { cleanup(); }
  }
});

it("does not restore the request control after rejected credentials and a page return", async () => {
  const { host, render, click, fetcher, cleanup, onSignedOut } = fixture("student");
  try {
    render(first, 1);
    fetcher.mockResolvedValueOnce(Response.json({ code: "unauthenticated" }, { status: 401 }));
    await click();
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
      window.dispatchEvent(new Event("pageshow"));
    });
    expect(host.querySelector("button")).toBeNull();
    expect(host.textContent).toBe("");
  } finally { cleanup(); }
});
