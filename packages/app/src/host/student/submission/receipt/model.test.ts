import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import type { ReceiptRead } from "../../../../../../../src/components/predaja/ReceiptPanel";
import ReceiptScreen from "./ReceiptScreen";
import { isFingerprint, receiptView, when, zoned } from "./model";

const HEX = "0123456789abcdef".repeat(4);
const receipt = (afterDeadline: boolean, evidenceRecord = "continuous"): ReceiptRead => ({
  kind: "potvrdeno",
  receipt: { payload: {
    submissionId: "5b1f0c7e-3d2a-4c8e-9a41-0f6e2d7b8c13", requestedAt: "2026-11-12T20:15:00.123456Z", dueAt: "2026-11-12T20:02:00.000000Z",
    signedAt: "2026-11-12T20:16:00.000000Z", afterDeadline, evidenceRecord, artifactSha256: HEX, revision: 3, assignmentVersion: 1,
  } },
} as never);
const html = (read: ReceiptRead) => renderToStaticMarkup(createElement(ReceiptScreen, { read, retryHref: "/r", workHref: "/w", homeHref: "/" }));

it("zone and time are Zagreb's, with the offset", () => {
  expect(zoned("2026-11-12T20:15:00Z")).toBe("12. 11. 2026. u 21:15 (UTC+1)");
  expect(zoned("2026-07-12T20:15:00Z")).toBe("12. 7. 2026. u 22:15 (UTC+2)");
  expect(when("2026-11-12T20:15:00Z")).toBe("12. 11. 2026. u 21:15");
});

it("puno: title, rows, UTC times in words and the fingerprint only copied, never shown", () => {
  const v = receiptView(receipt(false));
  expect(v.kind === "potvrdeno" && v.title).toBe("Predano 12. 11. 2026. u 21:15");
  const out = html(receipt(false));
  expect(out).toContain("Vrijeme predaje");
  expect(out).toContain("12. 11. 2026. u 21:15 (UTC+1)");
  // S-08: the UTC block gives the same instants in words, not as ISO text, and no SHA-256 string is shown.
  expect(out).toContain("Točna vremena iz potvrde (UTC)");
  expect(out).toContain("Vrijeme predaje 12. studenoga 2026. u 20:15");
  expect(out).toContain("Rok 12. studenoga 2026. u 20:02");
  expect(out).not.toContain("2026-11-12T20:15:00.123456Z");
  expect(out).not.toContain(HEX);
  expect(out).not.toContain("0123 4567");
  expect(out).toContain("Otisak predanog teksta");
  expect(out).toContain("Otisak u međuspremnik");
  expect(out).toContain("Preuzmi zapis (PDF s QR kodom)");
  expect(out).toContain("Na početnu");
  expect(out).toContain('aria-expanded="false"');
  expect(out).not.toContain("Zapis ima praznine.");
  expect(isFingerprint(HEX)).toBe(true);
  expect(isFingerprint("xyz")).toBe(false);
});

it("nakonroka and praznine add only their own words", () => {
  expect(html(receipt(true))).toContain(", nakon roka");
  expect(html(receipt(false, "with_gaps"))).toContain("Zapis ima praznine.");
});

it("ceka, prazno, ucitavanje and greska say what the prototype says", () => {
  expect(html({ kind: "ceka", revision: 2, requestedAt: "2026-11-12T20:15:00Z" })).toContain("Predaja u obradi");
  expect(html({ kind: "ceka", revision: 2, requestedAt: "2026-11-12T20:15:00Z" })).toContain("još nije zabilježeno");
  expect(html({ kind: "none" })).toContain("Ovaj rad još nije predan, pa potvrde nema.");
  expect(html({ kind: "loading" })).toContain("Učitavam potvrdu s poslužitelja.");
  expect(html({ kind: "error" })).toContain("Ako je rad predan, predaja i vrijeme predaje time se ne mijenjaju.");
});

it("K5: the load error is a role=alert frame in the error colour with a link, never an outlined button", () => {
  const out = html({ kind: "error" });
  expect(out).toMatch(/role="alert"[^>]*>.*Potvrdu trenutačno nije moguće učitati/s);
  expect(out).toContain('href="/r"');
  expect(out).toContain("Pokušaj ponovno");
  expect(out).not.toContain("btn secondary");
});

it("a pending receipt holds its UTC time in words, and leaves out a value that is no instant", () => {
  const v = receiptView({ kind: "ceka", revision: 2, requestedAt: "2026-11-27T14:32:00Z" });
  expect(v.kind === "ceka" && v.utc).toEqual([{ id: "requestedAt", label: "Vrijeme predaje", value: "27. studenoga 2026. u 14:32" }]);
  const bad = receiptView({ kind: "ceka", revision: 2, requestedAt: "nije vrijeme" });
  expect(bad.kind === "ceka" && bad.utc).toEqual([]);
});
it("a pending receipt shows the work's deadline as \"Rok\" between the request and the signing, when the host knows it", () => {
  const v = receiptView({ kind: "ceka", revision: 1, requestedAt: "2026-11-27T14:32:00Z" }, null, "2026-11-30T22:59:00Z");
  expect(v.kind === "ceka" && v.rows.map((row) => row.id)).toEqual(["requested", "due", "signed"]);
  expect(v.kind === "ceka" && v.utc.map((row) => row.id)).toEqual(["requestedAt", "dueAt"]);
  const unknown = receiptView({ kind: "ceka", revision: 1, requestedAt: "2026-11-27T14:32:00Z" });
  expect(unknown.kind === "ceka" && unknown.rows.map((row) => row.id)).toEqual(["requested", "signed"]);
});
it("verification is stated as unavailable and links nowhere", () => {
  expect(html(receipt(false))).toContain("Provjera potvrde još nije dostupna.");
});

// S-08: "Kod potvrde" is the first row of a signed receipt, the server's code only; no code, no row.
it("Kod potvrde: first row with the server's code; none without it and none while waiting for the signature (K3)", () => {
  const v = receiptView(receipt(false), "DK7M-4Q9P-X2HT-R8VN");
  expect(v.kind === "potvrdeno" && v.rows[0]).toEqual({ id: "code", label: "Kod potvrde", value: "DK7M-4Q9P-X2HT-R8VN" });
  const bare = receiptView(receipt(false));
  expect(bare.kind === "potvrdeno" && bare.rows.map((r) => r.id)).toEqual(["requested", "due", "signed"]);
  const waiting = receiptView({ kind: "ceka", revision: 1, requestedAt: "2026-11-12T20:15:00.000000Z" }, "DK7M-4Q9P-X2HT-R8VN");
  expect(waiting.kind === "ceka" && waiting.rows.map((r) => r.id)).toEqual(["requested", "signed"]);
  const out = renderToStaticMarkup(createElement(ReceiptScreen, { read: receipt(false), code: "DK7M-4Q9P-X2HT-R8VN", retryHref: "/r", workHref: "/w", homeHref: "/" }));
  expect(out.indexOf("Kod potvrde")).toBeGreaterThan(-1);
  expect(out.indexOf("Kod potvrde")).toBeLessThan(out.indexOf("Vrijeme predaje"));
  expect(html(receipt(false))).not.toContain("Kod potvrde");
});


// B55 (prototype app.js:575): the receipt shows time, scope and the document digest; the rows carry only what the route gives and never an internal id.
it("redovi potvrde nose samo vrijeme predaje, rok i potpis, bez internih oznaka", () => {
  const v = receiptView(receipt(false));
  expect(v.kind).toBe("potvrdeno");
  const rows = v.kind === "potvrdeno" ? v.rows.map((r) => r.id) : [];
  expect(rows).toEqual(["requested", "due", "signed"]);
  const out = html(receipt(false));
  expect(out).not.toContain("5b1f0c7e-3d2a-4c8e-9a41-0f6e2d7b8c13");
});

it("explains the source of a gap without drawing a conclusion from a continuous receipt", () => {
  const reported = html(receipt(false, "with_gaps"));
  expect(reported).toContain("Zapis ima praznine. Stanje je izvedeno iz prijave preglednika");
  expect(reported).toContain("dio ranijih koraka nije stigao na poslužitelj");
  expect(reported).not.toContain("student je");
  for (const other of [html(receipt(false, "continuous")), html({ kind: "ceka", revision: 2, requestedAt: "2026-11-12T20:15:00Z" })]) {
    expect(other).not.toContain("iz prijave preglednika");
    expect(other).not.toContain("Zapis je cjelovit.");
    expect(other).not.toContain("Zapis ima praznine.");
  }
});

it("R-203: a submission with an unconfirmed record is submitted, and its receipt claims no gap and offers no check", () => {
  const ceka = { kind: "ceka", revision: 3, requestedAt: "2026-11-12T20:15:00.123456Z" } as const;
  const signed = (afterDeadline: boolean) => renderToStaticMarkup(createElement(ReceiptScreen, {
    read: ceka, retryHref: "/r", workHref: "/w", homeHref: "/", checkHref: "/provjera",
    unconfirmed: { ...(receipt(afterDeadline) as { receipt: { payload: object } }).receipt.payload, evidenceRecord: "continuity_not_confirmed" } as never,
  }));
  const out = signed(false);
  expect(out).toContain("Predano 12. 11. 2026. u 21:15");
  expect(out).toContain("Neprekinutost zapisa nastanka nije potvrđena. Predaja i njezino vrijeme vrijede");
  expect(out).toContain("12. 11. 2026. u 21:16 (UTC+1)");
  expect(out).toContain("Otisak u međuspremnik");
  for (const absent of ["Predaja u obradi", "ima praznine", "Preuzmi zapis", "/provjera", "nakon roka", HEX]) expect(out).not.toContain(absent);
  expect(signed(true)).toContain(", nakon roka");
});
