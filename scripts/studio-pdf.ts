/**
 * Build-time reader for the two static Studio ES modules. Both come from the
 * editor's pinned PDF.js version, with the original Apache notice intact.
 * The app is built from packages/app. No request path enters the file lookup.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function studioPdfModule(kind: "reader" | "worker"): Promise<Response> {
  const dir = join(process.cwd(), "../../src/components/node_modules/pdfjs-dist/build");
  const source = kind === "reader"
    ? await readFile(join(dir, "pdf.min.mjs"), "utf8")
    : await readFile(join(dir, "pdf.worker.min.mjs"), "utf8");
  return new Response(source, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      // The script-only sandbox has an opaque origin. These are public, static, credential-free files.
      "Access-Control-Allow-Origin": "*",
    },
  });
}
