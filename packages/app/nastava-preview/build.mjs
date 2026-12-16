// Local, isolated specimen. Uses the same SideShell and fonts as the app.
// Run from packages/app with node nastava-preview/build.mjs /path/to/output.html.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const vite = createRequire(require.resolve("vitest")).resolve("vite");
const { build } = await import(pathToFileURL(vite).href);
const root = fileURLToPath(new URL(".", import.meta.url));
const fonts = resolve(root, "../../ui/src/fonts");
const output = process.argv[2];
if (!output?.endsWith(".html")) throw Error("Odaberite izlaznu HTML datoteku.");
const result = await build({
  root, publicDir: false, configFile: false, oxc: { jsx: { runtime: "automatic" } },
  build: { write: false, assetsInlineLimit: 1000000, rollupOptions: { output: { inlineDynamicImports: true } } },
  define: { "process.env.NODE_ENV": '"production"' },
});
const files = result.output;
const script = files.find(item => item.type === "chunk" && item.isEntry);
const style = files.find(item => item.fileName.endsWith(".css"));
const index = files.find(item => item.fileName === "index.html");
const css = style.source.toString().replace(/@font-face\s*\{[^}]*\}/g,
  rule => /Ductura UI|Ductura Display/.test(rule) ? rule : "");
let js = script.code;
for (const [,name] of js.matchAll(/\{\{([\w-]+\.woff2)\}\}/g)) {
  js = js.replaceAll("{{"+name+"}}", (await readFile(resolve(fonts, name))).toString("base64"));
}
const licenses = await Promise.all(["InstrumentSans","Newsreader"].map(name =>
  readFile(resolve(fonts, "OFL-"+name+".txt"), "utf8")));
const html = index.source.toString()
  .replace(/<script type="module".*?<\/script>/, "")
  .replace(/<link rel="stylesheet".*?>/, () => "<style>"+css+"</style>")
  .replace("</body>", () => '<script type="module">'+js.replaceAll("</script","<\\/script")+"</script></body>");
await writeFile(output, html+"\n<!--"+licenses.join("\n")+"-->", {flag:"wx"});
