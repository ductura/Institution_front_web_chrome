import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { SubmissionReceipt } from "@/client/submission";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { ReceiptPanel, studentReceiptRead, type ReceiptRead } from "./ReceiptPanel";

// WEB-27 (S: E-11). Invented identifiers, times and digests only.
const t = messagesHr.receipt;
const DIGEST = "0123456789abcdef".repeat(4);
const PAYLOAD: SubmissionReceipt["payload"] = {
  receiptSchema: "ductus-submission-receipt-v2",
  submissionId: "11111111-1111-4111-8111-111111111111",
  evidenceDomainId: "22222222-2222-4222-8222-222222222222",
  principalId: "33333333-3333-4333-8333-333333333333",
  assignmentId: "44444444-4444-4444-8444-444444444444",
  assignmentVersion: 2,
  documentId: "doc-izmisljeni-1",
  evidencePackageId: "pkg-izmisljeni-1",
  revision: 7,
  artifactSha256: DIGEST,
  evidenceHeadSegmentHash: "f".repeat(64),
  evidenceRecord: "continuous",
  requestedAt: "2026-11-19T13:05:00.000000Z",
  dueAt: "2026-11-20T22:59:00.000000Z",
  afterDeadline: false,
  signedAt: "2026-11-19T13:05:01.000000Z",
};
const receipt = (over: Partial<SubmissionReceipt["payload"]> = {}): SubmissionReceipt => ({
  payload: { ...PAYLOAD, ...over },
  payloadDigestSha256: "e".repeat(64),
  signature: { algorithm: "Ed25519", keyId: "kljuc-izmisljeni", keyVersion: "1", signatureEncoding: "raw", signatureBase64Url: "A".repeat(86) },
});

const render = (read: ReceiptRead) => renderToStaticMarkup(
  <ReceiptPanel read={read} retryHref="/student/radni-prostor/x/predaja/potvrda" summaryHref="/student/radni-prostor/x/predaja/pregled" submitHref="/student/radni-prostor/x/predaja" />,
);
const text = (markup: string) => markup.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const SAYS_SUBMITTED = /\bPredano\b|Rad je predan/;

describe("ReceiptPanel (WEB-27, S: E-11)", () => {
  it("variant puno: three rows in Zagreb time, one details block with the same instants, and the copy button without the digest", () => {
    const markup = render({ kind: "potvrdeno", receipt: receipt() });
    const shown = text(markup);
    expect(shown).toContain("Predano");
    expect(shown).toContain(`${t.submittedAt} 19. studenoga 2026. u 14:05`);
    expect(shown).toContain(`${t.dueAt} 20. studenoga 2026. u 23:59`);
    expect(shown).toContain(`${t.signingStarted} 19. studenoga 2026. u 14:05`);
    expect(markup.match(/<details/g)).toHaveLength(1);
    expect(markup).toMatch(new RegExp(`<summary[^>]*>${t.utc.replace(/[()]/g, "\\$&")}</summary>`));
    // Owner decision 27. 11. 2026.: the block shows people's form, the raw instant only in dateTime.
    for (const [iso, shownAs] of [
      [PAYLOAD.requestedAt, "19. studenoga 2026. u 14:05"],
      [PAYLOAD.dueAt, "20. studenoga 2026. u 23:59"],
      [PAYLOAD.signedAt, "19. studenoga 2026. u 14:05"],
    ]) expect(markup).toContain(`<time dateTime="${iso}">${shownAs}</time>`);
    expect(shown).not.toContain(PAYLOAD.requestedAt);
    expect(shown).not.toContain("Potvrda potpisana");
    expect(shown).toContain(`${t.assignmentVersion} 2`);
    expect(shown).toContain(`${t.revision} 7`);
    expect(shown).toContain(t.records.continuous);
    // Design alignment 27. 11. 2026. (A5): no digest for people.
    expect(markup).not.toContain(DIGEST.slice(0, 4));
    expect(markup.match(/<code[^>]*>(<span>[0-9a-f]{4}<\/span>){16}<\/code>/)).toBeNull();
    expect(shown).toContain("Otisak u međuspremnik");
    expect(shown).toContain(t.fingerprintNote);
    expect(markup).toContain(`href="/student/radni-prostor/x/predaja/pregled">${t.summary}`);
    expect(shown).toContain(t.signatureNote);
    expect(shown).not.toContain(t.late);
  });

  it("variant nakonroka says after the deadline beside predano", () => {
    const shown = text(render({ kind: "potvrdeno", receipt: receipt({ afterDeadline: true, requestedAt: "2026-11-21T08:00:00.000000Z" }) }));
    expect(shown).toContain("Nakon roka");
    expect(shown).toContain(t.late);
    expect(shown).toContain(`${t.submittedAt} 21. studenoga 2026. u 09:00`);
  });

  it("variant praznine marks the gaps as a fact that does not undo the submission", () => {
    const shown = text(render({ kind: "potvrdeno", receipt: receipt({ evidenceRecord: "with_gaps" }) }));
    expect(shown).toContain("Predano");
    expect(shown).toContain("Praznina u zapisu");
    expect(shown).toContain(t.records.with_gaps);
    expect(shown).not.toContain(t.records.continuous);
  });

  it("variant ceka never says predano and offers a fresh read", () => {
    const markup = render({ kind: "ceka", revision: 7, requestedAt: PAYLOAD.requestedAt });
    const shown = text(markup);
    expect(shown).not.toMatch(SAYS_SUBMITTED);
    expect(markup).toContain(`<h2>${t.pendingTitle}</h2>`);
    expect(shown).toContain("Čeka potvrdu");
    expect(shown).toContain("Predaja je zabilježena 19. studenoga 2026. u 14:05. Potpis potvrde još se izdaje; vrijeme predaje se time ne mijenja.");
    expect(shown).toContain(`${t.signingStarted} ${t.notYetRecorded}`);
    expect(markup).toContain(`<time dateTime="${PAYLOAD.requestedAt}">19. studenoga 2026. u 14:05</time>`);
    expect(markup).toContain(`href="/student/radni-prostor/x/predaja/potvrda">${t.check}`);
    expect(markup).not.toContain("Otisak u međuspremnik");
  });

  it("variants prazno, ucitavanje and greska show no receipt and never say predano", () => {
    const empty = render({ kind: "none" });
    expect(empty).toContain(t.empty);
    expect(empty).toContain(`href="/student/radni-prostor/x/predaja">${t.toSubmit}`);
    expect(render({ kind: "loading" })).toContain(`<p role="status">${t.loading}</p>`);
    const error = render({ kind: "error" });
    expect(error).toMatch(new RegExp(`<p role="alert"[^>]*>${t.error.replace(/[.()]/g, "\\$&")}</p>`));
    expect(error).toContain(`href="/student/radni-prostor/x/predaja/potvrda">${t.retry}`);
    for (const markup of [empty, render({ kind: "loading" }), error]) {
      expect(text(markup)).not.toMatch(SAYS_SUBMITTED);
      expect(markup).not.toContain(DIGEST.slice(0, 4));
    }
  });

  it("a reader who cannot submit gets no link to the submission", () => {
    expect(renderToStaticMarkup(<ReceiptPanel read={{ kind: "none" }} retryHref="/x" />)).not.toContain("<a ");
  });
});

describe("studentReceiptRead (WEB-27)", () => {
  const signed = { kind: "potvrdeno", receipt: receipt() } as const;

  it("shows a receipt or a pending signature as read", () => {
    expect(studentReceiptRead(signed, "submitted")).toEqual(signed);
    expect(studentReceiptRead({ kind: "ceka", revision: 7, requestedAt: PAYLOAD.requestedAt }, "in_progress"))
      .toEqual({ kind: "ceka", revision: 7, requestedAt: PAYLOAD.requestedAt });
  });

  it("a submitted work without a readable receipt is an error, never prazno", () => {
    for (const read of [{ kind: "nepoznato" }, { kind: "none" }, { kind: "greska", code: "not_found" }] as const) {
      expect(studentReceiptRead(read, "submitted")).toEqual({ kind: "error" });
      expect(studentReceiptRead(read, null).kind).not.toBe("potvrdeno");
    }
    expect(studentReceiptRead({ kind: "nepoznato" }, null)).toEqual({ kind: "error" });
  });

  it("a work that is not submitted has no receipt (prazno)", () => {
    expect(studentReceiptRead({ kind: "none" }, "in_progress")).toEqual({ kind: "none" });
    expect(studentReceiptRead({ kind: "nepoznato" }, "not_started")).toEqual({ kind: "none" });
  });
});

describe("ReceiptPanel confirmation code (S-08)", () => {
  const view = (read: ReceiptRead, code?: string | null) =>
    text(renderToStaticMarkup(<ReceiptPanel read={read} retryHref="/r" code={code} />));
  it("shows the server's code as the first row of a signed receipt", () => {
    const shown = view({ kind: "potvrdeno", receipt: receipt() }, "DK7M-4Q9P-X2HT-R8VN");
    expect(shown).toContain(`${t.code} DK7M-4Q9P-X2HT-R8VN`);
    expect(shown.indexOf(t.code)).toBeLessThan(shown.indexOf(t.submittedAt));
  });
  it("shows no row without a code and none for a receipt waiting for its signature (K3)", () => {
    expect(view({ kind: "potvrdeno", receipt: receipt() })).not.toContain(t.code);
    expect(view({ kind: "potvrdeno", receipt: receipt() }, null)).not.toContain(t.code);
    expect(view({ kind: "ceka", revision: 1, requestedAt: "2026-11-19T13:05:00.000000Z" }, "DK7M-4Q9P-X2HT-R8VN")).not.toContain(t.code);
  });
});
