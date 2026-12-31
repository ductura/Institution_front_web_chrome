// Screenshots of the four windows that the design-studio preview cannot open (its work is an older
// document). They are the real components, with invented data and a stand-in editor and API.
// From the repository root: node docs/snimke/UVOZ-IZVOZ/snimke.mjs
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { copiedFrontAliases } from "../../../src/components/vitest.alias.ts";

const out = fileURLToPath(new URL("./", import.meta.url));
const root = resolve(out, "../../..");
const app = resolve(root, "packages/app");
const { build } = await import(pathToFileURL(createRequire(resolve(root, "catalog/package.json")).resolve("vite")).href);
const { chromium } = createRequire(resolve(root, "package.json"))("@playwright/test");

const temp = mkdtempSync(resolve(app, ".snimke-"));
const dist = mkdtempSync(join(tmpdir(), "snimke-"));
const put = (name, data) => writeFileSync(resolve(temp, name), data);
const src = "../../../src/components/editor";
const host = "../src/host/editor";
put("index.html", `<!doctype html><html lang="hr" data-editor-look=""><meta name="viewport" content="width=device-width"><title>Snimke</title><body><div id="root"></div><script type="module" src="./entry.jsx"></script>`);
put("local.js", `
export const editor = { isDestroyed: false, isEditable: true, on() {}, off() {} };
export const useLocalEditor = () => editor;
export const useLocalEditorIfAny = () => (location.search.includes("fraze") ? null : editor);
export const useLocalSignedOutIfAny = () => false;
export const useLocalIsolatedEditIfAny = () => null;
export const useLocalUnconfirmed = () => ({ unconfirmed: false, now: () => false, edits: () => 0 });
export const useLocalDocument = () => null;
export const useLocalDocumentIfAny = () => null;
`);
put("entry.jsx", `
import "@ductura/ui/fonts.css";
import "@ductura/ui/tokens.css";
import "@ductura/ui/reading-font.css";
import "@ductura/ui/editor-fonts.css";
import "${host}/shell/ogl-base.css";
import "${host}/shell/prototype-look.css";
import "${host}/shell/editor-black.css";
import { createRoot } from "react-dom/client";
import { PhrasesDialog } from "${host}/phrases/PhrasesDialog";
import { ModelDeclaration } from "${host}/right/ModelDeclaration";
import { ImportHost } from "${host}/import/ImportHost";
import { WorkPartsDialog } from "../${src.slice(3)}/parts/WorkPartsDialog";
import { requestDialog } from "../${src.slice(3)}/commands/dialog-request";

const query = new URLSearchParams(location.search);
document.documentElement.dataset.theme = query.get("theme");
document.documentElement.setAttribute("data-editor-look", "");
const traces = [{ traceKind: "comment", count: 2 }, { traceKind: "deletion", count: 4 }, { traceKind: "insertion", count: 3 }];
const preview = { importId: "22222222-2222-4222-8222-222222222222", manifestSha256: "a".repeat(64), source: "import",
  evidenceKind: "imported", fileFormat: "docx", traces, rawByteLength: 10, fileName: "ogledni-rad.docx", baseRevision: 1,
  expiresAt: "2030-01-01T00:00:00.000Z",
  content: { schemaVersion: 2, sources: [], nodes: [{ type: "paragraph", id: "p1", children: [{ type: "text", text: "Ogledni uvezeni odlomak: čćđšž.", marks: [] }] }] } };
const api = async (route) => route === "work.imports.post" ? { ok: true, status: 201, body: preview } : { ok: false, status: 503, code: "unavailable" };
const off = { enabled: false, text: "" };
const screens = {
  fraze: <PhrasesDialog group={4} onClose={() => {}} onPick={() => {}} />,
  posveta: <WorkPartsDialog onApply={() => true} onClose={() => {}} value={{ declaration: off,
    dedication: { enabled: true, text: "Mojoj baki Đurđici." }, acknowledgments: off, biography: off,
    abbreviations: false, romanNumerals: false, endnotes: false, index: false }} />,
  modeliranje: <ModelDeclaration />,
  uvoz: <ImportHost documentId="33333333-3333-4333-8333-333333333333" api={api} />,
};
createRoot(document.getElementById("root")).render(screens[query.get("screen")]);
if (query.get("screen") === "uvoz") setTimeout(() => requestDialog("import"), 300);
`);

try {
  await build({
    root: temp, configFile: false, publicDir: false, envDir: false, logLevel: "error",
    resolve: { dedupe: ["react", "react-dom"], alias: [
      { find: /^.*components\/editor\/LocalDocument(\.tsx)?$/, replacement: resolve(temp, "local.js") },
      { find: /^\.\/LocalDocument(\.tsx)?$/, replacement: resolve(temp, "local.js") },
      ...copiedFrontAliases,
    ] },
    oxc: { jsx: { runtime: "automatic" } },
    build: { outDir: dist, emptyOutDir: true, reportCompressedSize: false },
  });

  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    try {
      const file = await readFile(join(dist, path === "/" ? "index.html" : path));
      response.writeHead(200, { "content-type": types[path === "/" ? ".html" : extname(path)] ?? "application/octet-stream" });
      response.end(file);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  const ready = {
    fraze: async (page) => { await page.locator("select").first().selectOption("en"); },
    posveta: async () => {},
    modeliranje: async (page) => {
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await page.getByRole("textbox", { name: "Naziv programa" }).fill("SCIA Engineer");
      await page.getByRole("textbox", { name: "Za što ste koristili program?" }).fill("Proračun progiba grede");
      await page.getByRole("textbox", { name: "Koje ste odluke donijeli sami?" }).fill("Odabrala sam opterećenja i uvjete oslanjanja");
    },
    uvoz: async (page) => {
      await page.locator('input[type="file"]').setInputFiles({ name: "ogledni-rad.docx", mimeType: "application/octet-stream", buffer: Buffer.from("PK") });
      await page.locator("dialog button").filter({ hasText: /Pregledaj|Učitaj|Dalje|Nastavi/ }).first().click({ timeout: 3000 }).catch(() => {});
      await page.getByText("Tragovi u Wordu").scrollIntoViewIfNeeded({ timeout: 5000 });
    },
  };
  for (const [screen, act] of Object.entries(ready)) {
    for (const width of [1440, 820, 390]) {
      for (const theme of ["light", "dark"]) {
        const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 }, colorScheme: theme, deviceScaleFactor: 1, reducedMotion: "reduce" });
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}/?screen=${screen}&theme=${theme}`);
        await page.waitForTimeout(500);
        await act(page).catch(async (error) => { throw new Error(`${screen} ${errors.join("; ")} | ${(await page.locator("body").innerText()).slice(0, 300)} | ${error.message.slice(0, 200)}`); });
        await page.waitForTimeout(200);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        await page.screenshot({ path: join(out, `${screen}-${width}-${theme}.png`) });
        // Keyboard: Tab moves to a control with a visible focus ring.
        await page.keyboard.press("Tab");
        const focus = await page.evaluate(() => {
          const at = document.activeElement;
          const style = getComputedStyle(at);
          return `${at.tagName.toLowerCase()} ${style.outlineStyle !== "none" || style.boxShadow !== "none" ? "s okvirom" : "bez okvira"}`;
        });
        await context.close();
        console.log(screen, width, theme, `prelijevanje ${wide}`, `fokus ${focus}`, errors.join("; ").slice(0, 120));
      }
    }
  }
  await browser.close();
  server.close();
} finally {
  rmSync(temp, { recursive: true, force: true });
  rmSync(dist, { recursive: true, force: true });
}
