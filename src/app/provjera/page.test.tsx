import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../scripts/forbidden-terms/terms";
import { publicVerificationHr as t } from "../../components/public-verification/messages.hr";
import { VerificationFeedback } from "../../components/public-verification/VerificationForm";

import PublicVerificationPage, { metadata } from "./page";

describe("WEB-9C public verification page", () => {
  it("offers the code field and submit button without account or navigation links", () => {
    const html = renderToStaticMarkup(<PublicVerificationPage />);
    expect(html).toContain("<h1");
    expect(html).toContain(t.title);
    expect(html).toContain(t.receiptId);
    expect(html).toContain(t.fingerprint);
    expect(html).toContain(t.submit);
    expect(html).not.toMatch(/href=|\baction=|\bname=/);
    expect(metadata.referrer).toBe("no-referrer");
  });

  it("shows the permitted receipt metadata with a confirmed match", () => {
    const html = renderToStaticMarkup(<VerificationFeedback state={{
      kind: "matched",
      submittedAt: "2026-11-20T12:05:00Z",
      signedAt: "2026-11-20T12:06:00Z",
      keyId: "06e3fd8fda29bb60",
    }} />);
    expect(html).toContain('role="status"');
    expect(html).toContain(t.matched);
    expect(html).toContain('<time dateTime="2026-11-20T12:05:00Z">20. studenoga 2026. u 13:05</time>');
    expect(html).toContain('<time dateTime="2026-11-20T12:06:00Z">20. studenoga 2026. u 13:06</time>');
    expect(html).toContain("<dd>06e3fd8fda29bb60</dd>");
  });

  it.each(["invalid", "pending", "notMatched", "unavailable", "rateLimited"] as const)(
    "shows %s without asserting a match or exposing receipt details",
    (kind) => {
      const html = renderToStaticMarkup(<VerificationFeedback state={{ kind }} />);
      expect(html).toContain(t[kind]);
      expect(html).not.toContain(t.matched);
      expect(html).not.toContain("<time");
      expect(html).not.toContain(t.keyId);
    },
  );

  it("says an unanswered check in the alert box, the other outcomes in the status line", () => {
    expect(renderToStaticMarkup(<VerificationFeedback state={{ kind: "unavailable" }} />))
      .toMatch(new RegExp(`role="alert"[^>]*>${t.unavailable}`));
    expect(renderToStaticMarkup(<VerificationFeedback state={{ kind: "notMatched" }} />)).not.toContain('role="alert"');
  });

  it("keeps the Croatian copy within PRODUCT §5", () => {
    for (const message of Object.values(t)) expect(findForbiddenTerms(message, "hr")).toEqual([]);
  });
});
