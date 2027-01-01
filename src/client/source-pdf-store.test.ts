import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEVICE_OWNER_KEY } from "./device-forget";
import { dropSourcePdf, forgetSourcePdfs, keepSourcePdf, readSourcePdf } from "./source-pdf-store";

const ANA = "a".repeat(64);
const IVA = "b".repeat(64);
const pdf = () => new File(["%PDF-1.4 ogledni"], "ogledni.pdf", { type: "application/pdf" });
let owner: string | null;

beforeEach(() => {
  owner = ANA;
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key === DEVICE_OWNER_KEY ? owner : null) });
});
afterEach(async () => {
  await forgetSourcePdfs();
  vi.unstubAllGlobals();
});

describe("PDFs of sources on the device", () => {
  it("gives the same file back with its name, until it is removed", async () => {
    expect(await keepSourcePdf(ANA, "w1", "s1", pdf())).toBe(true);
    const file = await readSourcePdf(ANA, "w1", "s1");
    expect(file?.name).toBe("ogledni.pdf");
    expect(await file?.text()).toBe("%PDF-1.4 ogledni");
    expect(await readSourcePdf(ANA, "w2", "s1")).toBeNull();
    await dropSourcePdf(ANA, "w1", "s1");
    expect(await readSourcePdf(ANA, "w1", "s1")).toBeNull();
  });

  it("never gives one person's file to the next, also when the sign-out did not delete it, and deletes it then", async () => {
    await keepSourcePdf(ANA, "w1", "s1", pdf());
    owner = IVA;
    expect(await readSourcePdf(IVA, "w1", "s1")).toBeNull();
    // A page of the first person that is still open gets and writes nothing either.
    expect(await readSourcePdf(ANA, "w1", "s1")).toBeNull();
    expect(await keepSourcePdf(ANA, "w1", "s2", pdf())).toBe(false);
    owner = ANA;
    expect(await readSourcePdf(ANA, "w1", "s1")).toBeNull();
  });

  it("keeps and reads nothing while nobody is signed in", async () => {
    await keepSourcePdf(ANA, "w1", "s1", pdf());
    owner = null;
    expect(await readSourcePdf(ANA, "w1", "s1")).toBeNull();
    expect(await keepSourcePdf(null, "w1", "s2", pdf())).toBe(false);
  });

  it("forgets every file at sign-out", async () => {
    await keepSourcePdf(ANA, "w1", "s1", pdf());
    await forgetSourcePdfs();
    expect(await readSourcePdf(ANA, "w1", "s1")).toBeNull();
  });

  it("does not write when the person signs out while the file is being read", async () => {
    const file = pdf();
    vi.spyOn(file, "arrayBuffer").mockImplementation(async () => { owner = null; return new ArrayBuffer(8); });
    expect(await keepSourcePdf(ANA, "w1", "s1", file)).toBe(false);
    owner = ANA;
    expect(await readSourcePdf(ANA, "w1", "s1")).toBeNull();
  });

  it("removes a file also when the removal is asked for while the file is still being read", async () => {
    const file = pdf();
    let finish!: () => void;
    vi.spyOn(file, "arrayBuffer").mockImplementation(() => new Promise((resolve) => { finish = () => resolve(new ArrayBuffer(8)); }));
    const kept = keepSourcePdf(ANA, "w1", "s1", file);
    const dropped = dropSourcePdf(ANA, "w1", "s1");
    await new Promise((resolve) => setTimeout(resolve, 20));
    finish();
    await Promise.all([kept, dropped]);
    expect(await readSourcePdf(ANA, "w1", "s1")).toBeNull();
  });
});
