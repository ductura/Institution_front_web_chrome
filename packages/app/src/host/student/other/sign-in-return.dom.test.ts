// @vitest-environment jsdom
// NAZ-ULOGE-ADRESE: a session that has expired on one of the work's pages sends the student to AAI@EduHr
// with a return address that is that very page under its new name, never an address that is no page.
// The pages are mounted in jsdom with a client that answers 401 to every read. Invented ids only.
import { act, createElement as h, type FunctionComponent } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resolve } from "../../../routes";
import { WORK_DOCUMENT_PAGES, workPagePath, type WorkDocumentPage } from "./work-pages";

const signIn = vi.hoisted(() => vi.fn());
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  notFound: () => { throw new Error("notFound"); },
}));
vi.mock("../../../../../../src/client/api.ts", async (actual) => ({
  ...(await actual<object>()),
  createApi: () => async () => ({ ok: false, status: 401, code: "unauthorized" }),
  browserTransport: async () => new Response(null, { status: 401 }),
  goToSignIn: signIn,
}));

const { AccessLogPage, ReplayPage } = await import("./index");
const { default: OriginPage } = await import("../work/origin/OriginPage");
const { default: StudentSimilarityPage } = await import("../similarity/StudentSimilarityPage");
const { default: CommentReplyPage } = await import("../comment-reply/CommentReplyPage");
const { default: StudentInterviewPage } = await import("../interview/StudentInterviewPage");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "33333333-3333-4333-8333-333333333333";
const PAGE_OF: Record<WorkDocumentPage, FunctionComponent<{ assignmentId: string }>> = {
  "dnevnik-pristupa": (props) => h(AccessLogPage, { ...props, cursor: null }),
  reprodukcija: ReplayPage,
  "podrijetlo-teksta": OriginPage,
  "razgovor-o-radu": StudentInterviewPage,
  podudarnost: StudentSimilarityPage,
  komentari: CommentReplyPage,
};

describe("the work's pages when the session has expired (NAZ-ULOGE-ADRESE)", () => {
  let root: Root | undefined;
  let host: HTMLDivElement;
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); signIn.mockClear(); });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  it.each(WORK_DOCUMENT_PAGES)("%s returns the student to itself after sign-in, a page of the student's own", async (page) => {
    await act(async () => { root?.render(h(PAGE_OF[page], { assignmentId: A })); });
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    const expected = `/aplikacija/student/radni-prostor/${A}/${page}`;
    expect(signIn).toHaveBeenCalledWith(expected);
    for (const [target] of signIn.mock.calls as [string][]) {
      expect(target).toBe(expected);
      expect(resolve(target.slice("/aplikacija".length), "student")).toMatchObject({ kind: "page" });
    }
  });

  it("are each a page for the student and for nobody else", () => {
    for (const page of WORK_DOCUMENT_PAGES) {
      const path = workPagePath(A, page);
      expect(resolve(path, "student"), path).toMatchObject({ kind: "page" });
      expect(resolve(path, "teacher"), path).not.toMatchObject({ kind: "page" });
    }
  });
});
