/** "Skeniraj crtični kod" (sources2.js): BarcodeDetector ean_13 on a photo of the back of a book. */
import { parseIdentifier } from "./identifier";

export type ScanResult = { kind: "isbn"; isbn: string; filled?: boolean } | { kind: "unsupported" | "none" | "failed" };

type Detector = { detect(image: Blob): Promise<{ rawValue: string }[]> };
type DetectorCtor = new (options: { formats: string[] }) => Detector;

declare global {
  /** Only some browsers have it; read as a property so a missing one is undefined, not a ReferenceError. */
  var BarcodeDetector: DetectorCtor | undefined;
}

export async function scanBarcode(file: Blob, ctor: DetectorCtor | undefined = globalThis.BarcodeDetector): Promise<ScanResult> {
  if (!ctor) return { kind: "unsupported" };
  try {
    const found = await new ctor({ formats: ["ean_13"] }).detect(file);
    if (found.length === 0) return { kind: "none" };
    for (const { rawValue } of found) {
      const id = parseIdentifier(rawValue);
      if (id?.kind === "isbn" && /^97[89]\d{10}$/.test(id.value)) return { kind: "isbn", isbn: id.value };
    }
    return { kind: "failed" };
  } catch { return { kind: "failed" }; }
}
