// CI-BRZ-LOKALNO-E2E: before a push, run the app e2e specs of what the branch
// touched, so an error a local run can see does not cost a whole CI round.
// CI does not change: ci-ok still runs every spec on every PR.
//
// How a changed file becomes a spec:
//   1. The import graph of packages/app (TypeScript's own resolver, with the
//      aliases of packages/app/tsconfig.json; a stylesheet by its @import) is walked from every page.tsx,
//      layout and e2e spec.
//   2. A changed spec, or an e2e helper a spec imports, selects that spec.
//   3. A file a page.tsx imports selects the page's route; a nested layout
//      selects the routes under it. The walk stops at hubs (files more than
//      half of the pages import: the route table, the texts, the shell), so a
//      change behind one counts for the pages that import it by another way.
//   4. A file only the root layouts or hubs reach, one most pages import, or
//      the build setup touches every page.
//   5. A route selects the specs whose source (and the helpers of at most
//      HELPER_SPECS specs they import) holds a path of it (an old address taken
//      to its new one, src/host/addresses.ts), matched as Next.js
//      matches: static before dynamic before catch-all; and the tests of
//      a11y/screens.spec.ts for the screens on it.
// First tier: step 2, the specs of step 5 for pages the change is within NEAR
// import steps of (the page, its host component, their parts), and the screens
// tests of step 5; run when it fits in --granica minutes. Second tier: the other
// specs of step 5 (every spec when every page is touched); run when both tiers
// fit. --sve runs both. Most specs open the student's workspace, so an editor
// change has a wide first tier.
//
// Run from the repository root:
//   node scripts/e2e-povezano.mjs                # select and run
//   node scripts/e2e-povezano.mjs --popis        # only print the selection
//   node scripts/e2e-povezano.mjs --rute         # also print the touched routes
//   node scripts/e2e-povezano.mjs --baza <ref>   # compare with <ref> (default origin/main)
//   node scripts/e2e-povezano.mjs --do <ref>     # list the changes up to <ref> (an old PR); runs nothing
//   Without --do: committed changes against the base, plus uncommitted and untracked files.
//   node scripts/e2e-povezano.mjs --sve          # run the second tier too, whatever its time
//   node scripts/e2e-povezano.mjs --granica 30   # time limit in minutes (default 20)
// The tool builds the app and starts it as playwright.config.ts does locally;
// Playwright reuses that server and runs one worker.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SEP } from "./ci/pw-shard-plan.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const APP = "packages/app/";
const APP_DIR = `${APP}app/`;
const SCREENS_SPEC = "e2e/a11y/screens.spec.ts";
const SCREENS_LIST = `${APP}e2e/a11y/screens.ts`;
const PUBLIC = `${APP}public/`;
const ADDRESSES = `${APP}src/host/addresses.ts`;
// Changes that alter how every page is built, though no page imports them. A workspace package's manifest and
// tsconfig count too: the app takes stylesheets through the UI package's exports and extends its tsconfig.
const BUILD = /^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|tsconfig[\w.-]*\.json|packages\/[^/]+\/(package\.json|tsconfig[\w.-]*\.json)|packages\/app\/(next\.config\.ts|playwright\.config\.ts|src\/rewrites\.ts))$/;
const SPEC = /^packages\/app\/(e2e\/.*|tests\/mobile\/.*)\.spec\.ts$/;
// playwright.config.ts: testIgnore "**/reference-report/**" (a command of its own, not a test of the run).
const IGNORED_SPEC = /\/reference-report\//;
const CODE = /\.(m?[jt]sx?)$/;
const STYLE = /\.css$/;
const HELPER_SPECS = 10;
const NEAR = 2;
// The entries of a route segment folder that Next.js wraps around every page under it.
const WRAPPERS = new Set(["layout.tsx", "template.tsx", "error.tsx", "global-error.tsx", "not-found.tsx", "loading.tsx"]);

const posix = (p) => p.replace(/\\/g, "/");

/** The URL pattern of a page: route groups dropped, as Next.js does. Returns segments. */
export function routeOf(page) {
  const dir = posix(page).slice(APP_DIR.length).split("/").slice(0, -1);
  return dir.filter((s) => !(s.startsWith("(") && s.endsWith(")")));
}

/** The folder a wrapper (layout...) covers, as a route prefix in segments. */
export function scopeOf(wrapper) {
  return routeOf(wrapper);
}

// A placeholder for ${...} inside a template literal: it may stand for any text of one segment.
const ANY = "\u0000";
// Names of an origin a spec puts before a path in a template.
const ORIGIN = /^(origin|baseURL|baseUrl|BASE_URL)$/;

/**
 * Source text with every ${...} of a template literal written as ANY, braces counted, so an interpolation with
 * quotes, spaces or braces of its own (`${encodeURIComponent("Grupa A")}`) keeps its literal one piece. Strings
 * and comments of the code are copied whole, so a quote or backtick in them opens nothing. consts: name -> value of
 * the path constants of the file (pathConstsOf), written in place of ${NAME}.
 */
export function withPlaceholders(text, consts = new Map()) {
  let out = "";
  const stack = [{ depth: 0 }]; // "tpl": inside a template literal; { depth }: code, with its open braces
  let code = 1; // code frames open: more than one is the inside of a ${...}, which ANY stands for
  const emit = (t) => { if (code === 1) out += t; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const top = stack.at(-1);
    if (top === "tpl") {
      if (c === "\\") { emit(text.slice(i, i + 2)); i++; }
      else if (c === "`") { emit(c); stack.pop(); }
      else if (c === "$" && text[i + 1] === "{") {
        // ${NAME} of a path constant of the file stands for its value, an origin (${origin}/aplikacija/..., with
        // origin from Playwright's baseURL) for nothing, so the path after it is read; any other interpolation for ANY.
        const name = /^\$\{\s*([A-Za-z_$][\w$]*)\s*\}/.exec(text.slice(i, i + 80))?.[1];
        emit(name !== undefined && consts.has(name) ? consts.get(name) : name !== undefined && ORIGIN.test(name) ? "" : ANY);
        stack.push({ depth: 0 }); code++; i++;
      }
      else emit(c);
    } else if (c === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) {
      const end = text[i + 1] === "/" ? text.indexOf("\n", i) : text.indexOf("*/", i + 2) + 2;
      const j = end <= 1 || end < i ? text.length : end;
      emit(text.slice(i, j));
      i = j - 1;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1;
      emit(text.slice(i, j + 1));
      i = j;
    } else if (c === "`") { emit(c); stack.push("tpl"); }
    else if (c === "{") { top.depth++; emit(c); }
    else if (c === "}" && top.depth === 0 && stack.length > 1) { stack.pop(); code--; }
    else { if (c === "}") top.depth = Math.max(0, top.depth - 1); emit(c); }
  }
  return out;
}

/**
 * The path constants of source text (const PATH = `/aplikacija/student/${ID}`): name -> value, ${...} of the value
 * written as an earlier constant or ANY, so a template that starts with ${PATH} keeps the path it builds on.
 */
export function pathConstsOf(text) {
  const consts = new Map();
  for (const m of text.matchAll(/\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*(["'`])(\/[^"'`\n]*)\2/g)) {
    const value = m[2] === "`" ? m[3].replace(/\$\{\s*([^}]*?)\s*\}/g, (_, n) => consts.get(n) ?? ANY) : m[3];
    consts.set(m[1], value);
  }
  return consts;
}

/**
 * A path built by concatenation ("/a/" + id + "/b", "/a/" + id) as one template literal (`/a/${id}/b`), so it is
 * read like the template it stands for.
 */
export function joinedOf(text) {
  const part = String.raw`[A-Za-z_$][\w$.]*(?:\([^()\n]*\))?`;
  const joined = new RegExp(String.raw`(["'])(\/[^"'\n]*)\1((?:\s*\+\s*(?:${part}|(["'])[^"'\n]*\4))+)`, "g");
  return text.replace(joined, (all, q, head, rest) => {
    let out = head;
    for (const m of rest.matchAll(new RegExp(String.raw`\s*\+\s*(?:(["'])([^"'\n]*)\1|(${part}))`, "g"))) out += m[3] === undefined ? m[2] : "${" + m[3] + "}";
    return `\`${out}\``;
  });
}

/** Paths in source text: string and template literals that start with "/", without base, query and hash. */
export function literalsOf(text) {
  const out = new Set();
  for (const m of withPlaceholders(joinedOf(text), pathConstsOf(text)).matchAll(/(["'`])(\/[^"'`\s]*)\1/g)) {
    let p = m[1] === "`" ? m[2].replace(/\$\{[^}]*\}/g, ANY) : m[2]; // ${...} left in a comment
    p = p.replace(/[?#].*$/, "").replace(/^\/aplikacija(?=\/|$)/, "");
    if (p === "") p = "/";
    if (p.length > 1) p = p.replace(/\/$/, "");
    out.add(p);
  }
  return [...out];
}

/** Runtime assets source text names as files of the public folder ("public/sw.js"), as the addresses they are served at. */
export function publicFilesOf(text) {
  return [...new Set([...text.matchAll(/(?<![\w-])public\/([\w.\/-]*\w\.\w+)/g)].map((m) => `/${m[1]}`))];
}

/**
 * The moves of packages/app/src/host/addresses.ts: old address -> new addresses (a shared move has one per role).
 * Read as text, as next.config.ts does not import it either: string constants of the file are filled in, an entry
 * whose ends are not strings or those constants is left out.
 */
export function movesOf(source) {
  const consts = new Map([...source.matchAll(/export const (\w+) = "([^"]*)";/g)].map((m) => [m[1], m[2]]));
  const value = (raw) => {
    raw = raw.trim();
    if (/^"[^"]*"$/.test(raw)) return raw.slice(1, -1);
    if (/^`[^`]*`$/.test(raw)) {
      const out = raw.slice(1, -1).replace(/\$\{(\w+)\}/g, (m, n) => consts.get(n) ?? m);
      return out.includes("${") ? null : out;
    }
    return consts.get(raw) ?? null;
  };
  const moves = [];
  for (const m of source.matchAll(/\{\s*from:\s*("[^"]*"|`[^`]*`|\w+),\s*to:\s*("[^"]*"|`[^`]*`|\w+|\{[^}]*\})\s*\}/g)) {
    const from = value(m[1]);
    const to = m[2].startsWith("{") ? [...m[2].matchAll(/\w+:\s*("[^"]*"|`[^`]*`|\w+)/g)].map((t) => value(t[1])) : [value(m[2])];
    if (from !== null && to.length > 0 && to.every((t) => t !== null)) moves.push({ from, to });
  }
  return moves;
}

/** The paths a path literal really opens: the new addresses when it is an old one (a segment in brackets is carried over), else itself. */
export function movedLiterals(literal, moves) {
  const have = literal.split("/");
  for (const { from, to } of moves) {
    const want = from.split("/");
    if (want.length !== have.length) continue;
    const bound = new Map();
    const fits = want.every((w, i) => {
      if (/^\[\w+\]$/.test(w)) { bound.set(w, have[i]); return have[i] !== ""; }
      return w === have[i];
    });
    if (fits) return to.map((t) => t.split("/").map((x) => bound.get(x) ?? x).join("/"));
  }
  return [literal];
}

/**
 * The paths of the screens of screens.ts a source takes by name (`SCREENS.find(({ name }) => name === "student: rad")`):
 * it opens them through the screen object (`${work.path}`, `otvori(page, work)`), which no literal of its own names.
 * Returned as path literals, ${...} of the screen path as a placeholder.
 */
export function screenPathsOf(text, screens) {
  const pathOf = new Map(screens.map((x) => [x.name, x.path]));
  const out = new Set();
  for (const [, name] of text.matchAll(/SCREENS\.find\([^;`]*?===\s*"([^"]+)"\s*\)/g)) {
    const path = pathOf.get(name);
    if (path !== undefined) for (const l of literalsOf(`\`${path}\``)) out.add(l);
  }
  return [...out];
}

/** How well a route matches a path literal: null when it does not; lower is more specific. */
export function matchScore(route, literal) {
  const segs = literal === "/" ? [] : literal.slice(1).split("/");
  let score = 0;
  for (let i = 0; i < route.length; i++) {
    const r = route[i];
    if (r.startsWith("[[...") || r.startsWith("[...")) {
      const rest = segs.length - i;
      if (rest < (r.startsWith("[[") ? 0 : 1)) return null;
      return score + 1000;
    }
    if (i >= segs.length) return null;
    const s = segs[i];
    if (r.startsWith("[")) {
      if (s === "") return null;
      score += 1;
    } else if (s.includes(ANY)) {
      // A template piece: the static parts around ${...} must fit the segment.
      const re = new RegExp(`^${s.split(ANY).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
      if (!re.test(r)) return null;
      // Unknown at run time: as specific as a dynamic segment, so both kinds are selected.
      score += 1;
    } else if (s !== r) return null;
  }
  return segs.length === route.length ? score : null;
}

/** The routes a path literal would open: the most specific of those that match. */
export function routesOfLiteral(literal, routes) {
  let best = Infinity;
  let hit = [];
  for (const [key, route] of routes) {
    const s = matchScore(route, literal);
    if (s === null) continue;
    if (s < best) [best, hit] = [s, [key]];
    else if (s === best) hit.push(key);
  }
  return hit;
}

/** Hubs: files more than half of the pages import, directly or not. */
export function hubsOf(pageFiles, edges) {
  const count = new Map();
  for (const p of pageFiles) {
    const seen = new Set();
    const stack = [p];
    while (stack.length > 0) {
      const f = stack.pop();
      if (seen.has(f)) continue;
      seen.add(f);
      stack.push(...(edges.get(f) ?? []));
    }
    for (const f of seen) count.set(f, (count.get(f) ?? 0) + 1);
  }
  return new Set([...count].filter(([, n]) => n > pageFiles.length / 2).map(([f]) => f));
}

/**
 * Reverse walk: which entries (pages, wrappers, specs) import each changed file,
 * directly or not. The walk does not go on past a hub (a file most pages import:
 * the route table, the texts, the signed-in shell): a change behind a hub is the
 * hub's only if nothing else imports it; then it stands for the root layout.
 */
export function entriesReaching(changed, edges, isEntry, isHub = () => false, rootEntry = "packages/app/app/layout.tsx") {
  const back = new Map();
  for (const [from, tos] of edges) for (const to of tos) {
    if (!back.has(to)) back.set(to, []);
    back.get(to).push(from);
  }
  const hit = new Map();
  for (const f of changed) {
    const seen = new Set([f]);
    const stack = [f];
    while (stack.length > 0) {
      const g = stack.pop();
      if (g !== f && isHub(g)) { seen.add(rootEntry); continue; }
      for (const h of back.get(g) ?? []) if (!seen.has(h)) { seen.add(h); stack.push(h); }
    }
    const entries = [...seen].filter((e) => isEntry(e) || e === rootEntry);
    if (entries.length > 0) hit.set(f, entries);
  }
  return hit;
}

/**
 * Pages a changed file is close to: the page itself, or a file it imports within
 * NEAR import steps (page.tsx -> its host component -> that component's parts).
 * Their specs are the first tier. Hubs do not count and are not walked through:
 * every page is close to the route table.
 */
export function nearPages(changed, edges, pageFiles, hubs = new Set(), steps = NEAR) {
  const want = new Set(changed);
  const near = new Set();
  for (const p of pageFiles) {
    let ring = [p];
    const seen = new Set(ring);
    for (let d = 0; d <= steps && ring.length > 0 && !near.has(p); d++) {
      if (ring.some((f) => want.has(f))) near.add(p);
      ring = ring.flatMap((f) => edges.get(f) ?? []).filter((f) => !hubs.has(f) && !seen.has(f) && seen.add(f));
    }
  }
  return near;
}

/**
 * The selection, from facts gathered elsewhere (pure, so the tests feed it).
 * changed: repository paths; reach: changed file -> entries it reaches;
 * pages: page path -> route segments; specs: spec path (repo) -> path literals
 * of the spec and its helpers; screens: [{ name, path }] of screens.ts.
 */
export function select({ changed, reach, pages, specs, screens, near = new Set() }) {
  const every = [];
  const loose = [];
  const shared = [];
  const routes = new Set();
  const chosen = new Set(); // changed specs and specs of changed e2e helpers: always run
  const byRoute = new Set(); // specs that open a touched route: run when within the time limit
  const routeList = [...pages];
  for (const f of changed) {
    if (BUILD.test(f)) { every.push(f); continue; }
    if (f.startsWith(PUBLIC)) {
      // A runtime asset (public/sw.js) is in no import graph: the specs that fetch its address or name the file run.
      const served = `/${f.slice(PUBLIC.length)}`;
      const hits = [...specs].filter(([, lits]) => lits.some((l) => l === served || l.startsWith(`${served}/`) || (l.length > 1 && served.startsWith(`${l}/`))));
      if (hits.length === 0) loose.push(f);
      for (const [spec] of hits) chosen.add(spec);
      continue;
    }
    // A changed spec runs only when it still exists and the config runs it (specs holds exactly those).
    if (SPEC.test(f) && specs.has(f)) chosen.add(f);
    const entries = reach.get(f) ?? [];
    if (entries.length === 0 && !SPEC.test(f)) { loose.push(f); continue; }
    // The root layouts reach the shell, the route table and the texts of every
    // area, so nearly every file is "in" them. A file some pages also import
    // belongs to those pages; it touches every page only when no page imports
    // it (the shell itself) or more than half of them do (shared components).
    const hitPages = entries.filter((e) => pages.has(e));
    const viaRoot = entries.some((e) => !SPEC.test(e) && !pages.has(e) && scopeOf(e).length === 0);
    if (hitPages.length > pages.size / 2 || (viaRoot && hitPages.length === 0)) { every.push(f); continue; }
    if (viaRoot) shared.push(f);
    for (const p of hitPages) routes.add(p);
    for (const e of entries) {
      if (SPEC.test(e)) chosen.add(e);
      else if (!pages.has(e)) {
        // A nested wrapper: every route under its folder.
        const scope = scopeOf(e);
        if (scope.length > 0) for (const [p, r] of routeList) if (scope.every((s, i) => r[i] === s)) routes.add(p);
      }
    }
  }
  const screenNames = new Set();
  for (const [spec, lits] of specs) {
    const isScreens = spec === `${APP}${SCREENS_SPEC}`;
    if (isScreens) continue;
    if (chosen.has(spec)) continue;
    const opened = lits.flatMap((l) => routesOfLiteral(l, routeList));
    if (opened.some((p) => near.has(p) && routes.has(p))) chosen.add(spec);
    else if (opened.some((p) => routes.has(p))) byRoute.add(spec);
  }
  for (const s of screens) {
    if (routesOfLiteral(literalsOf(JSON.stringify(s.path))[0] ?? s.path, routeList).some((p) => routes.has(p))) screenNames.add(s.name);
  }
  // A changed e2e helper screens.spec imports (a11y/check.ts, viz/otvori.ts) reaches it like a changed spec: every
  // screens test uses that helper, so the whole spec runs, not only the screens of touched routes (none, for a helper).
  const screensReached = chosen.delete(`${APP}${SCREENS_SPEC}`);
  const screensWhole = screensReached || changed.includes(SCREENS_LIST);
  return {
    every: [...new Set(every)].sort(),
    loose: loose.sort(),
    shared: shared.sort(),
    routes: [...routes].sort(),
    specs: [...chosen].sort(),
    byRoute: [...byRoute].filter((s) => s !== `${APP}${SCREENS_SPEC}`).sort(),
    screens: screensWhole ? "all" : [...screenNames].sort(),
  };
}

/** Test-list lines of the screens tests to run: titles that start with "<name>: ". Throws on a title that cannot be listed. */
export function screenLines(titles, names) {
  const lines = [];
  for (const name of names) {
    // Screen names hold ": " themselves ("nastavnik: predaja"), so the whole name is the prefix.
    const mine = titles.filter((t) => t.startsWith(`${name}: `));
    if (mine.length === 0) throw new Error(`e2e-povezano: no screens test for screen ${name}`);
    for (const t of mine) {
      if (t.includes("›") || t.includes(">") || t !== t.trim()) throw new Error(`e2e-povezano: screens test title cannot be listed: ${t}`);
      lines.push(`${SCREENS_SPEC}${SEP}${t}`);
    }
  }
  return [...new Set(lines)];
}

/** Screens of screens.ts: name and route path (the source is read, not imported: it pulls in the fake server). */
export function screensOf(source) {
  return [...source.matchAll(/\{\s*name:\s*"([^"]+)",\s*path:\s*("[^"]*"|`[^`]*`)/g)].map((m) => ({ name: m[1], path: m[2].slice(1, -1) }));
}

/** Estimated seconds of a selection, from the shard timing table (files not in it: the median). */
export function estimate(specFiles, screenShare, timings) {
  const ms = Object.values(timings).sort((a, b) => a - b);
  const median = ms.length > 0 ? ms[Math.floor(ms.length / 2)] : 0;
  let total = 0;
  for (const f of specFiles) total += timings[f] ?? median;
  total += (timings[SCREENS_SPEC] ?? median) * screenShare;
  return Math.round(total / 1000);
}

// ---- gathering facts from the repository ----

function walkFiles(dir, keep, out = []) {
  for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) { if (e.name !== "node_modules") walkFiles(p, keep, out); } else if (keep(p, e.name)) out.push(p);
  }
  return out;
}

/** The files a stylesheet @imports: @import "x" and @import url(x), as written. */
export function cssImportsOf(text) {
  const bare = text.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...bare.matchAll(/@import\s+(?:url\(\s*)?(["']?)([^"')\s;]+)\1\s*\)?/g)].map((m) => m[2]);
}

/** The import graph reachable from the entries: repo path -> repo paths it imports (inside the repository). */
export function importGraph(entries) {
  const ts = createRequire(join(ROOT, "package.json"))("typescript");
  const host = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(String(d.messageText)); } };
  const options = ts.getParsedCommandLineOfConfigFile(join(ROOT, APP, "tsconfig.json"), {}, host).options;
  const cache = ts.createModuleResolutionCache(ROOT, (x) => x, options);
  const edges = new Map();
  const stack = [...entries];
  while (stack.length > 0) {
    const f = stack.pop();
    if (edges.has(f) || !(CODE.test(f) || STYLE.test(f))) continue;
    const abs = join(ROOT, f);
    const deps = [];
    if (STYLE.test(f)) {
      // A stylesheet's own @import (tokens.css pulls in globals.css, prototype.css...): relative files only.
      for (const spec of cssImportsOf(readFileSync(abs, "utf8"))) {
        const p = resolve(dirname(abs), spec);
        if (spec.startsWith(".") && existsSync(p) && statSync(p).isFile()) deps.push(posix(relative(ROOT, p)));
      }
      edges.set(f, deps);
      stack.push(...deps);
      continue;
    }
    for (const { fileName } of ts.preProcessFile(readFileSync(abs, "utf8"), true, true).importedFiles) {
      let r = ts.resolveModuleName(fileName, abs, options, ts.sys, cache).resolvedModule?.resolvedFileName;
      // Stylesheets and other non-code imports: a relative path that exists.
      if (!r && fileName.startsWith(".")) {
        const p = resolve(dirname(abs), fileName);
        if (existsSync(p) && statSync(p).isFile()) r = p;
      }
      // A stylesheet of a workspace package (@ductura/ui/tokens.css): Node's resolver reads the package's exports.
      if (!r && STYLE.test(fileName)) try { r = createRequire(abs).resolve(fileName); } catch { /* not resolvable */ }
      if (!r) continue;
      const rr = posix(relative(ROOT, ts.sys.realpath ? ts.sys.realpath(r) : r));
      if (rr.startsWith("..") || rr.includes("node_modules/")) continue;
      deps.push(rr);
    }
    edges.set(f, deps);
    stack.push(...deps);
  }
  return edges;
}

/**
 * Pages and wrappers the branch deleted are in no walk of the working tree: they are put back into the page map
 * (by their route) and reach themselves, so the specs that open the removed route still run.
 */
export function addDeleted(deleted, pages, reach) {
  for (const f of deleted) {
    if (!f.startsWith(APP_DIR) || !CODE.test(f)) continue;
    const name = f.slice(f.lastIndexOf("/") + 1);
    if (name === "page.tsx") pages.set(f, routeOf(f));
    else if (!WRAPPERS.has(name)) continue;
    reach.set(f, [f]);
  }
}

/** Files the branch deleted against base, plus uncommitted deletions (only when head is HEAD). */
function deletedFiles(base, head) {
  const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 }).split("\n").filter(Boolean);
  return [...new Set([...git("diff", "--no-renames", "--name-only", "--diff-filter=D", `${base}...${head}`), ...(head !== "HEAD" ? [] : git("diff", "--no-renames", "--name-only", "--diff-filter=D", "HEAD"))])].map(posix);
}

/** Changed files of the branch against base, plus uncommitted ones (only when head is HEAD). */
function changedFiles(base, head) {
  const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 }).split("\n").filter(Boolean);
  return [...new Set([...git("diff", "--no-renames", "--name-only", `${base}...${head}`), ...(head !== "HEAD" ? [] : [...git("diff", "--no-renames", "--name-only", "HEAD"), ...git("ls-files", "--others", "--exclude-standard")])])].map(posix).sort();
}

/** All test titles of screens.spec.ts, from playwright --list. */
function screenTitles() {
  const r = spawnSync("pnpm", ["exec", "playwright", "test", "--list", "--reporter=json", SCREENS_SPEC], { cwd: join(ROOT, APP), encoding: "utf8", maxBuffer: 64 << 20, shell: process.platform === "win32" });
  if (r.status !== 0) throw new Error(`e2e-povezano: playwright --list failed\n${r.stderr}`);
  const report = JSON.parse(r.stdout.slice(r.stdout.indexOf("{")));
  const titles = [];
  const walk = (s) => { for (const sp of s.specs ?? []) titles.push(sp.title); for (const c of s.suites ?? []) walk(c); };
  for (const s of report.suites ?? []) walk(s);
  return titles;
}

/**
 * Builds the app and starts `next start` as packages/app/playwright.config.ts
 * does locally (same port, same build env), so Playwright reuses the server
 * (reuseExistingServer) instead of building inside its 60 s webServer timeout.
 * Returns a stop function, or null when the build or the start failed.
 */
async function answers(url) {
  try { return (await fetch(url)).status < 500; } catch { return false; }
}

async function startApp() {
  const cwd = join(ROOT, APP);
  const config = readFileSync(join(cwd, "playwright.config.ts"), "utf8");
  const issuer = /ISSUER = "([^"]+)"/.exec(readFileSync(join(cwd, "e2e/fixtures/issuer.ts"), "utf8"))?.[1];
  const port = /const port = (\d+);/.exec(config)?.[1];
  const server = /const institutionServer = "([^"]+)";/.exec(config)?.[1];
  if (!issuer || !port || !server) { console.error("e2e-povezano: playwright.config.ts changed; cannot start the app as it does."); return null; }
  const env = { ...process.env, INSTITUTION_SERVER_URL: server, OIDC_ISSUER: issuer };
  const win = process.platform === "win32";
  const url = `http://127.0.0.1:${port}/aplikacija/`;
  // A server already on the port would be tested instead of this build.
  if (await answers(url)) { console.error(`e2e-povezano: something already answers on ${url}; stop it first.`); return null; }
  console.log("  building the app (pnpm run build)...");
  if (spawnSync("pnpm", ["run", "build"], { cwd, env, stdio: "inherit", shell: win }).status !== 0) return null;
  // Detached off Windows, so the whole process group (pnpm and next under it) is stopped.
  const child = spawn("pnpm", ["exec", "next", "start", "--hostname", "127.0.0.1", "-p", port], { cwd, env, stdio: "ignore", shell: win, detached: !win });
  const stop = () => {
    if (child.exitCode !== null) return;
    if (win) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else try { process.kill(-child.pid, "SIGTERM"); } catch { /* gone */ }
  };
  const onSignal = () => { stop(); process.exit(130); };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    if ((await answers(url)) && child.exitCode === null) return stop;
    await new Promise((r) => setTimeout(r, 500));
  }
  console.error(`e2e-povezano: next start did not answer on ${url}.`);
  stop();
  return null;
}

async function main(argv) {
  const flag = (n) => argv.includes(n);
  const value = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const base = value("--baza", "origin/main");
  const limit = Number(value("--granica", "20"));
  const changed = changedFiles(base, value("--do", "HEAD"));

  const appFiles = walkFiles(`${APP}app`, (p) => CODE.test(p));
  const pageFiles = appFiles.filter((p) => p.endsWith("/page.tsx"));
  const wrappers = appFiles.filter((p) => WRAPPERS.has(p.slice(p.lastIndexOf("/") + 1)));
  const specFiles = [...walkFiles(`${APP}e2e`, (p) => SPEC.test(p) && !IGNORED_SPEC.test(p)), ...(existsSync(join(ROOT, APP, "tests/mobile")) ? walkFiles(`${APP}tests/mobile`, (p) => SPEC.test(p)) : [])];
  const edges = importGraph([...pageFiles, ...wrappers, ...specFiles]);
  const entries = new Set([...pageFiles, ...wrappers, ...specFiles]);
  const hubs = hubsOf(pageFiles, edges);
  const isHub = (f) => !entries.has(f) && hubs.has(f);
  const reach = entriesReaching(changed, edges, (f) => entries.has(f), isHub);

  // A spec's paths: its own source and the e2e helpers it imports (not app code).
  // A helper most specs import (the fake server, shared fixtures) names paths for
  // all of them, so only helpers of at most HELPER_SPECS specs count.
  const importers = new Map();
  for (const s of specFiles) for (const d of edges.get(s) ?? []) importers.set(d, (importers.get(d) ?? 0) + 1);
  const moves = movesOf(readFileSync(join(ROOT, ADDRESSES), "utf8"));
  const screens = screensOf(readFileSync(join(ROOT, SCREENS_LIST), "utf8"));
  const specs = new Map();
  for (const s of specFiles) {
    const seen = new Set();
    const stack = [s];
    while (stack.length > 0) {
      const f = stack.pop();
      if (seen.has(f)) continue;
      seen.add(f);
      for (const d of edges.get(f) ?? []) if (/^packages\/app\/(e2e|tests)\//.test(d) && !SPEC.test(d) && (importers.get(d) ?? 0) <= HELPER_SPECS) stack.push(d);
    }
    // An old address a spec opens (/rad/<id>) is redirected (next.config.ts) to the page that answers it.
    // A screen the spec takes from screens.ts by name opens that screen's path (screens.ts itself is imported by too
    // many specs to count as their helper).
    const sources = [...seen].map((f) => readFileSync(join(ROOT, f), "utf8"));
    // A runtime asset the spec names as a file (public/sw.js) counts as its address (/sw.js).
    specs.set(s, sources.flatMap((t) => [...literalsOf(t), ...screenPathsOf(t, screens), ...publicFilesOf(t)]).flatMap((l) => movedLiterals(l, moves)));
  }
  const pages = new Map(pageFiles.map((p) => [p, routeOf(p)]));
  addDeleted(deletedFiles(base, value("--do", "HEAD")), pages, reach);
  const sel = select({ changed, reach, pages, specs, screens, near: nearPages(changed, edges, pageFiles, hubs) });

  const timings = JSON.parse(readFileSync(join(ROOT, "scripts/ci/pw-shard-timings.json"), "utf8"));
  const local = (list) => list.map((s) => s.slice(APP.length));
  const minutes = (sec) => `~${Math.ceil(sec / 60)} min`;
  const few = (list) => `${list.slice(0, 8).join(", ")}${list.length > 8 ? ", ..." : ""}`;
  const allScreens = sel.every.length > 0 || sel.screens === "all";
  const screenShare = allScreens ? 1 : sel.screens.length / Math.max(1, screens.length);

  console.log(`e2e-povezano: ${changed.length} changed file(s) against ${base}`);
  // Unit tests and other files no page or spec imports: CI checks them, e2e does not.
  const loose = sel.loose.filter((f) => !/\.(test|spec)\.[cm]?[jt]sx?$/.test(f));
  if (loose.length > 0) console.log(`  reached by no page or spec (${loose.length}): ${few(loose)}`);
  if (sel.shared.length > 0) console.log(`  also behind shared files, taken for their own pages only: ${few(sel.shared)}`);
  if (sel.every.length > 0) console.log(`  every page is touched by: ${few(sel.every)}`);
  if (flag("--rute")) for (const r of sel.routes) console.log(`    route ${r}`);

  // First tier: changed specs, specs of changed helpers and of pages close to the
  // change, screens tests of the touched routes; run when it fits the limit.
  // Second tier: every other spec of the touched routes (or, when every page is
  // touched, every spec); run when both tiers fit. --sve runs both regardless.
  const first = local(sel.specs);
  const second = sel.every.length > 0 ? local(specFiles).filter((s) => s !== SCREENS_SPEC && !first.includes(s)) : local(sel.byRoute);
  const firstSec = estimate(first, screenShare, timings);
  const secondSec = estimate(second, 0, timings);
  const takeFirst = flag("--sve") || firstSec <= limit * 60;
  const takeSecond = flag("--sve") || firstSec + secondSec <= limit * 60;
  console.log(`  routes: ${sel.every.length > 0 ? "all" : sel.routes.length}; first tier: ${first.length} spec(s) + screens tests: ${allScreens ? "all" : sel.screens.length} (${minutes(firstSec)}); second tier: ${second.length} spec(s) (${minutes(secondSec)})`);
  for (const s of first) console.log(`    ${s}`);
  if (allScreens) console.log(`    ${SCREENS_SPEC} (whole)`);
  else for (const n of sel.screens) console.log(`    ${SCREENS_SPEC}${SEP}${n}`);
  if (second.length > 0) {
    if (takeSecond) for (const s of second) console.log(`    ${s}`);
    else console.log(`  second tier left to CI (over --granica ${limit} min; add --sve to run it): ${few(second)}`);
  }
  console.log("  times: sums of the CI per-file times (scripts/ci/pw-shard-timings.json); a local run differs, and the app is built first. CI still runs every spec.");
  const run = [...first, ...(takeSecond ? second : [])];
  if (run.length === 0 && !allScreens && sel.screens.length === 0) { console.log("  no e2e spec to run."); return 0; }
  if (flag("--popis")) return 0;
  if (value("--do", "HEAD") !== "HEAD") { console.log("  --do <ref>: listed only; the build would be the working tree, not <ref>. Check out <ref> to run it."); return 0; }
  if (!takeFirst) { console.log(`  the first tier alone is over --granica ${limit} min: nothing run. Add --sve, or --granica <min>, or rely on CI.`); return 0; }

  const lines = [...run];
  if (allScreens) lines.push(SCREENS_SPEC);
  else if (sel.screens.length > 0) lines.push(...screenLines(screenTitles(), sel.screens));
  const stop = await startApp();
  if (!stop) return 1;
  const dir = mkdtempSync(join(tmpdir(), "e2e-povezano-"));
  try {
    const list = join(dir, "list.txt");
    writeFileSync(list, `${lines.join("\n")}\n`);
    const r = spawnSync("pnpm", ["exec", "playwright", "test", `--test-list=${list}`], { cwd: join(ROOT, APP), stdio: "inherit", shell: process.platform === "win32" });
    return r.status ?? 1;
  } finally {
    stop();
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).then((code) => process.exit(code));
