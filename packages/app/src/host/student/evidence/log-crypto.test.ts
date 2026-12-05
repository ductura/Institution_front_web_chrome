// EVID-KLIJENT-PROVJERA-WEB: the browser's RFC 9162 checks against proofs built the RFC's way,
// every size and position up to 24 leaves, and the signed note and receipt of an invented key.
import { describe, expect, it } from "vitest";

import { consistencyProof, digests, inclusionPath, mth, receipt, signedNote, signer } from "./log.fixture";
import {
  decodeBase64, decodeBase64Url, ed25519Supported, parseNote, verifyConsistency, verifyInclusion, verifyNoteSignature, verifyReceipt,
} from "./log-crypto";

const flip = (bytes: Uint8Array) => { const c = new Uint8Array(bytes); c[0] = c[0]! ^ 1; return c; };

describe("inclusion proof (RFC 9162 §2.1.3.2)", () => {
  it("accepts every leaf of every tree up to 24 and refuses a changed leaf, path, root or index", async () => {
    const { leaves } = await digests(24);
    for (let n = 1; n <= 24; n += 1) {
      const tree = leaves.slice(0, n);
      const root = await mth(tree);
      for (let m = 0; m < n; m += 1) {
        const path = await inclusionPath(m, tree);
        expect(await verifyInclusion(tree[m]!, m, n, path, root)).toBe(true);
        expect(await verifyInclusion(tree[m]!, m, n, path, flip(root))).toBe(false);
        if (path.length > 0) expect(await verifyInclusion(tree[m]!, m, n, [flip(path[0]!), ...path.slice(1)], root)).toBe(false);
        if (n > 1) expect(await verifyInclusion(tree[m]!, (m + 1) % n, n, path, root)).toBe(false);
        expect(await verifyInclusion(flip(tree[m]!), m, n, path, root)).toBe(false);
      }
    }
  });

  it("refuses an index outside the tree, a path that is too long and sizes that are not safe integers", async () => {
    const { leaves } = await digests(4);
    const root = await mth(leaves);
    const path = await inclusionPath(1, leaves);
    expect(await verifyInclusion(leaves[1]!, 4, 4, path, root)).toBe(false);
    expect(await verifyInclusion(leaves[1]!, 1, 4, [...path, root], root)).toBe(false);
    expect(await verifyInclusion(leaves[1]!, -1, 4, path, root)).toBe(false);
    expect(await verifyInclusion(leaves[1]!, 1, 2 ** 53, path, root)).toBe(false);
    expect(await verifyInclusion(leaves[0]!, 0, 1, [], leaves[0]!)).toBe(true);
  });
});

describe("consistency proof (RFC 9162 §2.1.4.2)", () => {
  it("accepts every pair of sizes up to 20 and refuses a changed proof or either root", async () => {
    const { leaves } = await digests(20);
    const roots = [await mth([])];
    for (let n = 1; n <= 20; n += 1) roots.push(await mth(leaves.slice(0, n)));
    for (let n = 1; n <= 20; n += 1) {
      for (let m = 0; m <= n; m += 1) {
        const proof = await consistencyProof(m, leaves.slice(0, n));
        expect(await verifyConsistency(m, n, proof, roots[m]!, roots[n]!)).toBe(true);
        if (m > 0 && m < n) {
          expect(await verifyConsistency(m, n, proof, flip(roots[m]!), roots[n]!)).toBe(false);
          expect(await verifyConsistency(m, n, proof, roots[m]!, flip(roots[n]!))).toBe(false);
          expect(await verifyConsistency(m, n, [flip(proof[0]!), ...proof.slice(1)], roots[m]!, roots[n]!)).toBe(false);
          expect(await verifyConsistency(m, n, proof.slice(0, -1), roots[m]!, roots[n]!)).toBe(false);
        }
      }
    }
  });

  it("refuses a tree that is not a prefix: a rewritten leaf and a first size larger than the second", async () => {
    const { leaves } = await digests(8);
    const { leaves: other } = await digests(8, "rewritten");
    const rewritten = [...leaves.slice(0, 2), other[2]!, ...leaves.slice(3)];
    const proof = await consistencyProof(3, rewritten);
    expect(await verifyConsistency(3, 8, proof, await mth(leaves.slice(0, 3)), await mth(rewritten))).toBe(false);
    expect(await verifyConsistency(8, 3, [], await mth(leaves), await mth(leaves.slice(0, 3)))).toBe(false);
    expect(await verifyConsistency(3, 3, [], await mth(leaves.slice(0, 3)), await mth(rewritten.slice(0, 3)))).toBe(false);
    expect(await verifyConsistency(0, 3, [leaves[0]!], await mth([]), await mth(leaves.slice(0, 3)))).toBe(false);
  });
});

describe("signed note and receipt", () => {
  it("runs where Ed25519 is in Web Crypto", async () => {
    expect(await ed25519Supported()).toBe(true);
  });

  it("accepts a note signed by the server's key under its origin and nothing else", async () => {
    const key = await signer();
    const other = await signer();
    const { leaves } = await digests(5);
    const note = await signedNote(key, "demo.ustanova.example/evidencija", 5, await mth(leaves));
    const parsed = parseNote(note)!;
    expect(parsed.treeSize).toBe(5);
    expect(await verifyNoteSignature(parsed, [key.spki])).toBe(true);
    expect(await verifyNoteSignature(parsed, [other.spki])).toBe(false);
    // The size changed after signing: the text no longer matches the signature.
    expect(await verifyNoteSignature(parseNote(note.replace("\n5\n", "\n6\n"))!, [key.spki])).toBe(false);
    // Signed under another name than the note's origin.
    const renamed = note.replace("— demo.ustanova.example/evidencija ", "— demo.drugo.example ");
    expect(await verifyNoteSignature(parseNote(renamed)!, [key.spki])).toBe(false);
  });

  it("reads a note in its one spelling only", () => {
    const ok = "demo\n1\n" + "A".repeat(43) + "=\n\n— demo " + "A".repeat(92) + "\n";
    expect(parseNote(ok)).not.toBeNull();
    for (const bad of [
      ok.replace("\n1\n", "\n01\n"), ok.replace("\n\n", "\n"), ok.slice(0, -1), "demo extra\n1\n" + ok.slice(7),
      ok.replace("=\n\n", "\n\n"), ok.replace("— demo", "- demo"), "",
    ]) expect(parseNote(bad)).toBeNull();
    expect(decodeBase64("AA==")).toEqual(new Uint8Array([0]));
    expect(decodeBase64("AB==")).toBeNull();
    expect(decodeBase64Url("AA")).toEqual(new Uint8Array([0]));
    expect(decodeBase64Url("AA==")).toBeNull();
  });

  it("checks a receipt's digest and signature with the key it names", async () => {
    const key = await signer();
    const keys = [{ algorithm: "Ed25519", keyId: "demo-receipt-key", keyVersion: "1", spki: key.spki }];
    const { envelope, digest } = await receipt(key, "2026-12-03T10:00:00.000000Z");
    expect(await verifyReceipt(envelope, keys)).toEqual({ ok: true, digest });

    const changed = { ...envelope, payload: { ...(envelope.payload as object), revision: 4 } };
    expect(await verifyReceipt(changed, keys)).toEqual({ ok: false, problem: "digest" });
    const other = await signer();
    expect(await verifyReceipt(envelope, [{ ...keys[0]!, spki: other.spki }])).toEqual({ ok: false, problem: "signature" });
    expect(await verifyReceipt(envelope, [{ ...keys[0]!, keyVersion: "2" }])).toEqual({ ok: false, problem: "key" });
    expect(await verifyReceipt({ payload: (envelope as { payload: unknown }).payload }, keys)).toEqual({ ok: false, problem: "malformed" });
    expect(await verifyReceipt(null, keys)).toEqual({ ok: false, problem: "malformed" });
  });
});
