// Screenshots of the Word comments list: the real component with invented comments and a stand-in editor.
// From the repository root: node docs/snimke/ED-POB-169/snimke.mjs
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { copiedFrontAliases } from "../../../src/components/vitest.alias.ts";

const out = fileURLToPath(new URL("./", import.meta.url));
const root = resolve(out, "../../..");
const app = resolve(root, "packages/app");
const { build } = await import(pathToFileURL(createRequire(resolve(root, "catalog/package.json")).resolve("vite")).href);
const { chromium } = createRequire(resolve(root, "package.json"))("@playwright/test");
const temp = mkdtempSync(resolve(app, ".snimke-"));
const host = "../src/host/editor";
const comments = [
  { id: "a", nodeId: "p1", quote: "Uzorak čini trideset ispitanika.", text: "Objasnite kako ste odabrali ispitanike.", shortened: false, done: false },
  { id: "b", nodeId: "p2", quote: "Rezultati su značajni.", text: "Navedite p-vrijednost.", shortened: false, done: true },
];
writeFileSync(resolve(temp, "entry.jsx"), `
import "@ductura/ui/fonts.css";
import "@ductura/ui/tokens.css";
import "${host}/shell/ogl-base.css";
import "${host}/shell/prototype-look.css";
import "${host}/shell/editor-black.css";
import { createRoot } from "react-dom/client";
import { WordComments } from "${host}/comments/WordComments";
document.documentElement.dataset.theme = location.hash.slice(1);
document.documentElement.setAttribute("data-editor-look", "");
localStorage.setItem("ductura.word-comments.rad", ${JSON.stringify(JSON.stringify([{ importId: "i", fileName: "ogledni-rad.docx", comments, unread: [{ reason: "reply", count: 1 }] }]))});
createRoot(document.getElementById("root")).render(<div style={{ maxWidth: 340, padding: 12 }}><WordComments editor={{ isDestroyed: true }} documentId="rad" /></div>);
`);

try {
  const built = await build({
    root: temp, configFile: false, publicDir: false, envDir: false, logLevel: "error",
    resolve: { dedupe: ["react", "react-dom"], alias: copiedFrontAliases },
    oxc: { jsx: { runtime: "automatic" } },
    define: { "process.env.NODE_ENV": '"production"' },
    build: { write: false, cssCodeSplit: false, lib: { entry: resolve(temp, "entry.jsx"), formats: ["iife"], name: "s" } },
  });
  const files = (Array.isArray(built) ? built[0] : built).output;
  const code = files.find((file) => file.type === "chunk").code;
  const css = files.filter((file) => file.fileName.endsWith(".css")).map((file) => file.source).join("");
  const page0 = join(temp, "index.html");
  writeFileSync(page0, `<!doctype html><html lang="hr"><meta charset="utf-8"><style>${css}</style><body><div id="root"></div><script>${code.replaceAll("</script", "<\\/script")}</script>`);
  const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  for (const theme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 460 }, colorScheme: theme });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${pathToFileURL(page0).href}#${theme}`);
    await page.getByText("Komentari iz Worda").waitFor({ timeout: 5000 });
    await page.screenshot({ path: join(out, `komentari-${theme}.png`) });
    console.log(theme, errors.join("; ").slice(0, 200));
    await page.close();
  }
  await browser.close();
} finally {
  rmSync(temp, { recursive: true, force: true });
}
