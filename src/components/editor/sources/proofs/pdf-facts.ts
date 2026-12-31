/// <reference path="./pdf-worker.d.ts" />
/**
 * What the pages of a PDF paint: the thinnest and lightest line or text, the box of the content and the fonts
 * the file does not carry (TEH-117). Read from the operator list on the device, with every fetching option off,
 * as in `pdf-pages.ts`. Loaded only when the student picks a file.
 */
import { getDocument, OPS, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import * as worker from "pdfjs-dist/legacy/build/pdf.worker.mjs";

/** At most this many pages are read. */
export const FACT_PAGES_MAX = 30;

/** Lengths are PDF points on the page as it is shown, measured from its top left corner. */
export type PageFacts = {
  readonly width: number;
  readonly height: number;
  /** The thinnest stroked line; 0 is a hairline. Null when nothing is stroked. */
  readonly thinnest: number | null;
  /** The lightest colour of a line or a text that is not white, as "#rrggbb". */
  readonly lightest: string | null;
  readonly box: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number } | null;
  readonly missingFonts: number;
};
export type PdfFacts = { readonly total: number; readonly pages: readonly PageFacts[] };

type Matrix = readonly [number, number, number, number, number, number];
const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

const luminance = (hex: string): number => {
  const channel = (at: number) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};
const isWhite = (hex: string) => hex.toLowerCase() === "#ffffff";

async function factsOf(page: PDFPageProxy): Promise<PageFacts> {
  const viewport = page.getViewport({ scale: 1 });
  const { fnArray, argsArray } = await page.getOperatorList();
  let state = { matrix: viewport.transform as unknown as Matrix, width: 1, stroke: "#000000", fill: "#000000" };
  const stack: (typeof state)[] = [];
  let thinnest: number | null = null;
  let lightest: string | null = null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const fonts = new Set<string>();

  const cover = (matrix: Matrix, x1: number, y1: number, x2: number, y2: number) => {
    for (const [x, y] of [[x1, y1], [x2, y1], [x1, y2], [x2, y2]] as const) {
      const px = matrix[0] * x + matrix[2] * y + matrix[4];
      const py = matrix[1] * x + matrix[3] * y + matrix[5];
      minX = Math.min(minX, px); maxX = Math.max(maxX, px);
      minY = Math.min(minY, py); maxY = Math.max(maxY, py);
    }
  };
  const ink = (hex: string) => {
    if (!isWhite(hex) && (lightest === null || luminance(hex) > luminance(lightest))) lightest = hex;
  };
  const strokes = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const fills = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);

  fnArray.forEach((fn, i) => {
    const args = argsArray[i] as unknown[];
    switch (fn) {
      case OPS.save: stack.push({ ...state }); break;
      case OPS.restore: case OPS.paintFormXObjectEnd: state = stack.pop() ?? state; break;
      case OPS.transform: state.matrix = times(state.matrix, args as unknown as Matrix); break;
      case OPS.paintFormXObjectBegin:
        stack.push({ ...state });
        if (args?.[0]) state.matrix = times(state.matrix, Array.from(args[0] as ArrayLike<number>) as unknown as Matrix);
        break;
      case OPS.setLineWidth: state.width = args[0] as number; break;
      case OPS.setGState:
        for (const [key, value] of args[0] as [string, unknown][]) if (key === "LW") state.width = value as number;
        break;
      case OPS.setStrokeRGBColor: state.stroke = args[0] as string; break;
      case OPS.setFillRGBColor: state.fill = args[0] as string; break;
      case OPS.setFont: fonts.add(args[0] as string); break;
      case OPS.showText: ink(state.fill); break;
      case OPS.constructPath: {
        const paint = args[0] as number;
        const box = args[2] as ArrayLike<number> | null;
        const stroked = strokes.has(paint) && !isWhite(state.stroke);
        const filled = fills.has(paint) && !isWhite(state.fill);
        if (stroked) {
          const m = state.matrix;
          const width = state.width * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
          thinnest = thinnest === null ? width : Math.min(thinnest, width);
          ink(state.stroke);
        }
        if ((stroked || filled) && box) cover(state.matrix, box[0]!, box[1]!, box[2]!, box[3]!);
        break;
      }
      case OPS.paintImageXObject: case OPS.paintInlineImageXObject: case OPS.paintImageMaskXObject:
        cover(state.matrix, 0, 0, 1, 1);
        break;
    }
  });

  for (const item of (await page.getTextContent()).items) {
    if (!("str" in item) || item.str.trim() === "") continue;
    const [a = 1, b = 0, c = 0, d = 1, x = 0, y = 0] = item.transform as number[];
    // Along the direction the text runs and across it, so rotated text (a vertical dimension) has its own box.
    const along = item.width / (Math.hypot(a, b) || 1), up = item.height / (Math.hypot(c, d) || 1);
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const px = x + u * a * along + v * c * up, py = y + u * b * along + v * d * up;
      cover(viewport.transform as unknown as Matrix, px, py, px, py);
    }
  }
  let missingFonts = 0;
  for (const id of fonts) {
    if (page.commonObjs.has(id) && (page.commonObjs.get(id) as { missingFile?: boolean }).missingFile) missingFonts += 1;
  }
  page.cleanup();
  return {
    width: viewport.width, height: viewport.height, thinnest, lightest,
    box: minX <= maxX ? { top: minY, left: minX, right: maxX, bottom: maxY } : null, missingFonts,
  };
}

/** Reads the pages of a PDF from its bytes; throws when pdf.js cannot read it. */
export async function readPdfFacts(bytes: ArrayBuffer): Promise<PdfFacts> {
  globalThis.pdfjsWorker = worker;
  const task = getDocument({
    data: new Uint8Array(bytes), disableAutoFetch: true, disableStream: true, disableRange: true,
    useWorkerFetch: false, enableXfa: false, stopAtErrors: false,
  });
  try {
    const doc = await task.promise;
    const pages: PageFacts[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, FACT_PAGES_MAX); n += 1) pages.push(await factsOf(await doc.getPage(n)));
    return { total: doc.numPages, pages };
  } finally {
    await task.destroy();
  }
}
