// @vitest-environment jsdom
// WEB-PRILOZI-ISTR: the read-only attachments for the mentor (N-07) and in the student's submitted work.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ASSIGNMENT, STUDENT, attachment, listing } from "./fixtures";
import { attachmentsHr as t } from "./messages.hr";
import { MentorAttachments, SubmittedAttachments } from "./mounts";
import type { AttachmentsPort, ListRead, MentorPort } from "./port";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

const settle = async () => { for (let i = 0; i < 5; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function render(node: ReturnType<typeof h>) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(node); });
  await settle();
  return host;
}

const mentor = (reads: ListRead[]) => {
  const asked: string[][] = [];
  let n = 0;
  const port: MentorPort = {
    list: async (a, s) => { asked.push([a, s]); return reads[Math.min(n++, reads.length - 1)]!; },
    file: async () => ({ kind: "unavailable" }),
  };
  return { port, asked };
};

describe("mentor's view of the attachments", () => {
  it("shows the confirmed package with its manifest and only the attachments in it", async () => {
    const inPackage = attachment({ description: { ...attachment().description, title: "U paketu" } });
    const outside = attachment({ attachmentId: "55555555-5555-4555-8555-555555555555", description: { ...attachment().description, title: "Izvan paketa", includeInSubmission: false } });
    const { port, asked } = mentor([{ kind: "ready", listing: listing({ state: "confirmed", submittedAt: "2026-12-02T09:00:00Z", manifestSha256: "c".repeat(64), attachments: [inPackage] }, [inPackage, outside]) }]);
    const host = await render(h(MentorAttachments, { assignmentId: ASSIGNMENT, studentId: STUDENT, onSignedOut: () => {}, port }));
    expect(asked).toEqual([[ASSIGNMENT, STUDENT]]);
    expect(host.querySelector("h2")?.textContent).toBe(t.mentorTitle);
    expect(host.querySelector("h3")?.textContent).toBe(t.package.title);
    expect(host.querySelector("h4")).toBeNull();
    expect(host.textContent).toContain("U paketu");
    expect(host.textContent).not.toContain("Izvan paketa");
    expect(host.textContent).toContain("c".repeat(64));
    expect(host.querySelector("[data-research-package]")?.getAttribute("data-research-package")).toBe("confirmed");
    // A reader never edits.
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === t.edit || b.textContent === t.add)).toBe(false);
  });

  it("lists the work's attachments without inferring the submission state from an absent package", async () => {
    const { port } = mentor([{ kind: "ready", listing: listing() }]);
    const host = await render(h(MentorAttachments, { assignmentId: ASSIGNMENT, studentId: STUDENT, onSignedOut: () => {}, port }));
    expect(host.querySelector('[data-research-package="none"] [role="status"]')?.textContent)
      .toBe("Potvrđeni paket priloga nije dostupan.");
    expect(host.textContent).toContain("Ogledni skup podataka");
  });

  it("a confirmed package without attachments says so", async () => {
    const { port } = mentor([{ kind: "ready", listing: listing({ state: "confirmed", submittedAt: "2026-12-02T09:00:00Z", manifestSha256: "d".repeat(64) }) }]);
    const host = await render(h(MentorAttachments, { assignmentId: ASSIGNMENT, studentId: STUDENT, onSignedOut: () => {}, port }));
    expect(host.textContent).toContain(t.package.emptyPackage);
  });

  it("a work of another relation is 404 and shown as not available, an error offers a retry", async () => {
    const { port } = mentor([{ kind: "notFound" }]);
    const host = await render(h(MentorAttachments, { assignmentId: ASSIGNMENT, studentId: STUDENT, onSignedOut: () => {}, port }));
    expect(host.textContent).toContain(t.notFound);
    act(() => root?.unmount());
    const failing = mentor([{ kind: "unavailable" }, { kind: "ready", listing: listing() }]);
    const again = await render(h(MentorAttachments, { assignmentId: ASSIGNMENT, studentId: STUDENT, onSignedOut: () => {}, port: failing.port }));
    expect(again.textContent).toContain(t.unavailable);
    const retry = [...again.querySelectorAll("button")].find((b) => b.textContent === t.retry)!;
    await act(async () => { retry.click(); });
    await settle();
    expect(failing.asked).toHaveLength(2);
    expect(again.textContent).toContain("Ogledni skup podataka");
  });
});

describe("student's submitted work", () => {
  const student = (items: ReturnType<typeof listing>): AttachmentsPort => ({
    list: async () => ({ kind: "ready", listing: items }),
    add: async () => ({ kind: "refused", reason: "failed" }),
    describe: async () => ({ kind: "refused", reason: "failed" }),
    file: async () => ({ kind: "unavailable" }),
  });

  it("does not contradict the submitted work when no confirmed package is available", async () => {
    const port = student(listing({}, []));
    const host = await render(h(SubmittedAttachments, { assignmentId: ASSIGNMENT, onSignedOut: () => {}, port }));
    expect(host.querySelector('[data-research-package="none"] [role="status"]')?.textContent)
      .toBe("Potvrđeni paket priloga nije dostupan.");
    expect(host.textContent).toContain(t.emptyReadOnly);
    expect(host.textContent).not.toContain(t.package.emptyPackage);
  });

  it("shows the pending package read-only and hands a signed-out read to the sign-in", async () => {
    const port = student(listing({ state: "pending", attachments: [attachment()] }));
    const host = await render(h(SubmittedAttachments, { assignmentId: ASSIGNMENT, onSignedOut: () => {}, port }));
    expect(host.textContent).toContain(t.package.pending);
    expect(host.querySelector("h3")?.textContent).toBe(t.title);
    expect(host.querySelector("h4")?.textContent).toBe(t.package.title);
    expect(host.textContent).toContain("Ogledni skup podataka");
    act(() => root?.unmount());
    const signedOut = vi.fn();
    await render(h(SubmittedAttachments, { assignmentId: ASSIGNMENT, onSignedOut: signedOut, port: { ...port, list: async (): Promise<ListRead> => ({ kind: "signedOut" }) } }));
    expect(signedOut).toHaveBeenCalledTimes(1);
  });
});
