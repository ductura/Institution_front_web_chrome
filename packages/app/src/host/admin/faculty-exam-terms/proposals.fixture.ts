// Invented data only.
export const proposal = (over: Record<string, unknown> = {}) => ({
  proposalId: "00000000-0000-4000-8000-000000000001", name: "Zimski redovni rok", startsOn: "2027-01-25", endsOn: "2027-02-05",
  kind: "regular", granularity: "period", "parent": null, scopeNote: null, sourceUrl: "https://izmisljeni-fakultet.example.invalid/ispiti",
  sourceSha256: "a".repeat(64), fetchedAt: "2026-12-01T08:00:00.000Z", tool: "izmisljeni-alat/1", loadedAt: "2026-12-01T09:00:00.000Z", ...over,
});
