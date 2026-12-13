// WEB-PRILOZI-ISTR: invented attachments for the tests (no real person, work or file).
import type { Attachment, Listing } from "./model";

export const ASSIGNMENT = "11111111-1111-4111-8111-111111111111";
export const STUDENT = "22222222-2222-4222-8222-222222222222";
export const ATTACHMENT = "33333333-3333-4333-8333-333333333333";
export const OTHER = "44444444-4444-4444-8444-444444444444";

// SHA-256 of the three ASCII bytes "a,b".
export const AB_SHA = "1eb7c54d52831bbfe8942af0b1c56b7409523a59ed6ca99c1174fef7eb32c1b5";

export function attachment(over: Partial<Attachment> = {}): Attachment {
  return {
    attachmentId: ATTACHMENT,
    kind: "dataset",
    fileName: "izmisljeni-skup.csv",
    mediaType: "text/csv",
    byteSize: 3,
    sha256: AB_SHA,
    version: 1,
    description: {
      title: "Izmišljeni skup podataka",
      authors: ["Horvat, A.", "Istraživačka skupina {Demo} \\ ~ and"],
      year: 2026,
      versionLabel: null,
      description: null,
      license: "CC BY 4.0",
      includeInSubmission: true,
    },
    citation: { reference: "Horvat, A. (2026). Izmišljeni skup podataka [Skup podataka].", inText: "(Horvat, 2026)" },
    ...over,
  };
}

/** The wire form of an attachment (the contract adds createdAt and describedAt). */
export const wire = (a: Attachment) => ({ ...a, createdAt: "2026-12-01T10:00:00Z", describedAt: "2026-12-01T10:00:00Z" });

export function listing(over: Partial<Listing["submission"]> = {}, attachments: readonly Attachment[] = [attachment()]): Listing {
  return { attachments, submission: { state: "none", submittedAt: null, manifestSha256: null, attachments: [], ...over } };
}

export const wireListing = (l: Listing) => ({
  attachments: l.attachments.map(wire),
  submission: { ...l.submission, attachments: l.submission.attachments.map((a) => ({ ...a })) },
});
