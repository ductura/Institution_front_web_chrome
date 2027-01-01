// No API call outside the generated client (DAN-752, web 2.c3). Every source
// file that ships to the browser (src, public, packages, catalog, app) is read
// and any network primitive, request-making element, HTTP library, way around
// a static name, or API URL fails the test, except in src/client/api.ts and
// the closed list below. Text is normalised first (escapes and HTML entities
// decoded, comments dropped, adjacent string pieces joined), and a bare import
// must be on an allowlist, so an unlisted library cannot bring its own fetch.
// Known limit: this is a text scan, not an AST lint (the web has no ESLint yet);
// review still reads new code. Test files and catalog/e2e (and the same in a
// package) are not scanned, and no app file may import a test file. Paths are
// compared in POSIX form: on Windows "\\" is read as "/" (list keys always), so
// the scan is the same there; elsewhere "\\" is part of a name. A rule is
// waived only for a file whose whole content was reviewed and frozen by its
// SHA-256 (WAIVED_RULES); any other byte makes the waiver stale.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, posix, relative, resolve, sep, win32 } from "node:path";
import { describe, expect, it } from "vitest";
import baselineJson from "./no-direct-api.baseline.json" with { type: "json" };

const ROOT = resolve(import.meta.dirname, "../..");
const SCANNED = ["src", "public", "packages", "catalog", "app"];
/** Skipped by name at any depth (installed or built output). */
const SKIP_ANYWHERE = new Set(["node_modules", ".git"]);
/** Skipped only directly under catalog/ or packages/<name>/ (their own e2e and build output). */
const SKIP_TOP = new Set(["e2e", "dist", "test-results", "playwright-report"]);
/**
 * The one "tests" directory that is skipped (WEB-LEKTA-PAKET, PR #1941): packages/lekta/tests holds Lekta's
 * test helpers and setup, which import fast-check, happy-dom and node:*. Every other package's tests/ is scanned.
 * Like e2e, nothing shipped may import it ("test file import", the bare "../tests" included).
 */
const LEKTA_TESTS = /(?:^|\/)packages\/lekta$/;
const SOURCE = /\.(?:[cm]?[jt]sx?|html?|xhtml|svg|css|svelte|vue)$/;
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
/** A stylesheet: "global alias" reads `top;` in `vertical-align: top;` as the window alias, so it is not checked there. */
const STYLESHEET = /\.css$/;
const CONFIG = /^(?:catalog|packages\/[^/]+|src\/[^/]+)\/(?:vite|vitest|playwright)\.config\.[cm]?[jt]s$/;

/** The client itself. */
const CLIENT = "src/client/api.ts";
/**
 * Closed list (POTVRDA UGOVORA w752a t. 3); a new entry fails "the exception
 * list is closed". public/app.js: the npm skeleton calls its in-memory
 * /api/documents (not in the contract) until E-0.3, and only its three
 * existing fetch calls. Evidence ingest (README.md) joins this list with its
 * module, limited to evidence/open and evidence/commit.
 */
export const EXCEPTIONS: Readonly<Record<string, { readonly fetchCalls: number }>> = {
  "public/app.js": { fetchCalls: 3 },
};

/**
 * Known findings of the pages copied from the database front and not yet moved
 * onto src/client, by file. It only shrinks: a file may break no rule outside its entry, a file
 * that no longer breaks any rule must leave the list, and a new file has no
 * entry. Each page PR (WEB-xx) deletes its files' entries.
 */
export const BASELINE: Readonly<Record<string, readonly string[]>> = baselineJson;

/**
 * Closed list of rules waived for one exact file (ODLUKA Ductus#2028
 * c.6989236137, DAN-888): POSIX path, the rules, and contentSha256 of the
 * file as reviewed. Every other rule, the network ones included, still applies
 * to a listed file. PERF-6 (Daniel 8. 12.): the one file that starts the
 * evidence worker, from this origin's build file only. PERF-12 (ORKESTRATOR
 * c. 9. 12.): the same file also starts the text checks worker, the same way.
 * REPRO-BRZINA-WEB (plan approved on Ductus#2083, c.8053225986): and the replay worker, the same way, with no network.
 * Daniel 10. 12., NF-S-OFFLINE-WEB-1: the shell service worker (sw.js: same-origin GETs under /aplikacija, keeps
 * only the static shell, never a page or an API answer) and its page side (shell-cache.ts: registers
 * /aplikacija/sw.js and deletes the "ductura-ljuska-" caches at sign-out). Only these two files, only these rules.
 * NF-S-OFFLINE-WEB-1B (orchestrator 13. 12., decision delegated by Daniel): the new sw.js hash. The worker also keeps
 * the app shell, the base page it fetches itself without credentials (no cookie, so the same HTML for everyone and no
 * person's data) with the build files that page loads, and opens a top-level page of the host on it without a
 * network. It still keeps no page a person opened and no API answer; the rules stay "fetch" and "Cache API".
 * Daniel 11. 12., WEB-LEKTA-PAKET PR #1941 (c.7628271805, c.7628491958): the files of packages/lekta that are
 * Lekta's code byte for byte (or as PRILAGODBE.patch leaves them), each only for the rules it hits: its two
 * analysis workers, reading own property descriptors in repair/contract/*, the tool's blob download, and text
 * that only looks like a rule (top/parent/self, .action ===, location, entry.data ===, words in comments).
 */
export const WAIVED_RULES: Readonly<Record<string, { readonly rules: readonly string[]; readonly sha256: string }>> =
  Object.freeze({
    "src/client/evidence-worker-start.ts": {
      rules: Object.freeze(["worker"]),
      sha256: "921eeff0753785267960ffe0166e9e1143745f639b98ce478db1bae1d3ad23a5",
    },
    // Daniel 10. 12., NF-S-OFFLINE-WEB-1; hash of NF-S-OFFLINE-WEB-1B (orchestrator 13. 12., delegated by Daniel)
    // M5-12: message-only transfer in worker memory. Fetch and cache handlers are unchanged.
    // IDE-T5: the two install icons joined the static precache list. Fetch and cache handlers are unchanged.
    "packages/app/public/sw.js": {
      rules: Object.freeze(["fetch", "Cache API"]),
      sha256: "81dc44fb1c6a42385e8657abf947f7045c80a660b966cb49efad863730005e20",
    },
    // Daniel 10. 12., NF-S-OFFLINE-WEB-1
    "src/client/shell-cache.ts": {
      rules: Object.freeze(["worker", "Cache API"]),
      sha256: "1a46c98ccaf4b4a94f3e8f9370313845c018fdf10306bf4a17e4972a0b09576d",
    },
    // Daniel 11. 12., PR #1941: worker: starts its one module worker ./analyze-docx.worker.ts from this build (inline fallback without it).
    "packages/lekta/src/analysis/analyze-docx-client.ts": {
      rules: Object.freeze(["worker"]),
      sha256: "24ea675308b8f27382626abf66bc6ffa9504d05125a236a74de0ead2fee9ecf7",
    },
    // Daniel 11. 12., PR #1941: global alias: a local variable named parent.
    "packages/lekta/src/analysis/analyze-docx.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "daf560056b87993ced66eef0b7f541deb62bcc8c9beb3aa1c18fa72ee3bc0063",
    },
    // Daniel 11. 12., PR #1941: test file import: test files named in comments.
    "packages/lekta/src/analysis/check-fixer-map.ts": {
      rules: Object.freeze(["test file import"]),
      sha256: "0ffc384307e7eb895f29134a66f8cc01d965e4a6e9bcd9651e71b35e9754377f",
    },
    // DAN-1626 (Lekta v2.2.95), the class approved in PR #1941: global alias: a local variable named parent, the chapter number before (such as 2.1).
    "packages/lekta/src/analysis/chapter-recovery.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "39661227e04ce8a8073da7055acfa23ded22cc7c1e9de32abfabe85783d5d319",
    },
    // DAN-1626 (Lekta v2.2.95), the class approved in PR #1941: global alias: a local variable named parent, the chapter number without its last part.
    "packages/lekta/src/analysis/chapter-sequence.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "53b29ad261b52f2eca38c3df1a6927005a4c89de793c78849e55c1abe8540b59",
    },
    // Daniel 11. 12., PR #1941: global alias: a local variable named top; API URL: the word 'api' in a keyword list.
    "packages/lekta/src/analysis/domains.ts": {
      rules: Object.freeze(["global alias", "API URL"]),
      sha256: "82db7c58fb02d79242982f393a85597663cd15bc4d05ca01c0eeae57d84f5a38",
    },
    // Daniel 11. 12., PR #1941: global alias: a local variable named parent.
    "packages/lekta/src/analysis/element-structure.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "1ccd7ef36136aeda80874aff7306c535510a6cc7dc3aef08e3bcaaa9c9f09290",
    },
    // Daniel 11. 12., PR #1941: global alias: the margin key 'top' (w:top).
    "packages/lekta/src/analysis/section-structure.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "807340a1f2ab73befc2c07634e34dba8ea156e3b9df7f77b715cae5fd0dcdd2a",
    },
    // Daniel 11. 12., PR #1941: worker: starts its one module worker ./source-cross-check.worker.ts from this build (inline fallback without it).
    "packages/lekta/src/analysis/source-cross-check-client.ts": {
      rules: Object.freeze(["worker"]),
      sha256: "8d1b5a7d37ee3e5ecf8536b904adbd979bfe2c16e6c584ebccf1994873b2adef",
    },
    // DAN-1657 (Lekta v2.2.18): fetch: the words fetchImpl and typeof fetch only (a caller option and its type, no call to the global); without the option the default transport comes from config/network.ts (Ductura zamjena: closed unless ductura/adapteri.ts sets one).
    "packages/lekta/src/citations/bibliography-enrichment.ts": {
      rules: Object.freeze(["fetch"]),
      sha256: "367cacc7ca3327b6d0d93c7a6cf5306f0f7e0f9b18880f7a8e595d4da20d39dc",
    },
    // Daniel 11. 12., PR #1941: eval: the word eval-om in a comment.
    "packages/lekta/src/citations/citation-web.ts": {
      rules: Object.freeze(["eval"]),
      sha256: "ad2095bc72f937596ba14049014a6e4a52f494bdef52ead02a8cbd816547e745",
    },
    // Daniel 11. 12., PR #1941: global alias: an option field named top.
    "packages/lekta/src/citations/corpus-verify.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "cecfce7fef8d2a2ecc1e731253f33ed8b3221e522c70b7f47ba4602db9eabb86",
    },
    // Daniel 11. 12., PR #1941: global alias: the word self-DoS in a comment.
    "packages/lekta/src/citations/parse-reference.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "7856e0c65f4f7fe79641292718343eb33749988ad4b21a2b789e1e1767d9a28f",
    },
    // Daniel 11. 12., PR #1941: fetch: the word fetch in comments; requests go only through the transport of config/network.ts (Ductura zamjena since DAN-1657: closed unless ductura/adapteri.ts sets one).
    "packages/lekta/src/citations/verify-existence.ts": {
      rules: Object.freeze(["fetch"]),
      sha256: "19c35ad343493f618a8e245586d68ea6a787185ec9ce6ffa2826b413cb0d72c1",
    },
    // Daniel 11. 12., PR #1941: global alias: a local variable named parent.
    "packages/lekta/src/mentor/comment-tasks.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "f3894fa23f1a0107b9b36399112e691301828b58d6a51702565fe5aa9702ad6c",
    },
    // Daniel 11. 12., PR #1941: global alias: the words top-level in a comment.
    "packages/lekta/src/profiles/profile-registry.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "5fcf2d125d9d738fa38f3387d15e7e2e9be33490c6eb565eb8055289da447fbb",
    },
    // Daniel 11. 12., PR #1941: global alias: the words top-level in a comment.
    "packages/lekta/src/profiles/profile-runtime-maps.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "8c8fea5bfa2299880394aa0bc919ff9cffb849f4ad553137a45d0c0f3dd5f8c8",
    },
    // Daniel 11. 12., PR #1941: test file import: a test file named in a comment; form submit: compares a fixer operation field .action.
    "packages/lekta/src/repair/apply-fixers.ts": {
      rules: Object.freeze(["test file import", "form submit"]),
      sha256: "851dc5a3034feb867e49a141fe0971120f57c9b0aee48b6e6fcdca9deba9d13d",
    },
    // Daniel 11. 12., PR #1941: form submit: compares a fixer operation field .action.
    "packages/lekta/src/repair/citation-bibliography-sync-fixer.ts": {
      rules: Object.freeze(["form submit"]),
      sha256: "b21b3554cf745d4a34d3465a9e7b799334c2a9495a26649135031159fd9d478e",
    },
    // Daniel 11. 12., PR #1941: Reflect: Reflect.ownKeys over own descriptors checks plain data without running getters; property descriptor: reads own descriptors to check plain data without running getters; form submit: compares a repair operation field .action.
    "packages/lekta/src/repair/contract/assisted-request-policy.ts": {
      rules: Object.freeze(["Reflect", "property descriptor", "form submit"]),
      sha256: "203efaa78950a0c499a78da33a426d09d630d29cf36aec7dad055eb680e5a4c5",
    },
    // Daniel 11. 12., PR #1941: Reflect: Reflect.ownKeys over own descriptors checks plain data without running getters; property descriptor: reads own descriptors to check plain data without running getters.
    "packages/lekta/src/repair/contract/canonical-json.ts": {
      rules: Object.freeze(["Reflect", "property descriptor"]),
      sha256: "a0950ab87e3dd38def93589325ba2eee6704114788277dd8d3545683ddcecfbf",
    },
    // Daniel 11. 12., PR #1941: Reflect: Reflect.ownKeys over own descriptors checks plain data without running getters; property descriptor: reads own descriptors to check plain data without running getters.
    "packages/lekta/src/repair/contract/contract-v1.ts": {
      rules: Object.freeze(["Reflect", "property descriptor"]),
      sha256: "0975f9e30a93d8487d9ca547ffff3021da6c028ae37d6b93744ba428daadadae",
    },
    // Daniel 11. 12., PR #1941: Reflect: Reflect.ownKeys over own descriptors checks plain data without running getters; property descriptor: reads own descriptors to check plain data without running getters.
    "packages/lekta/src/repair/contract/request-policy.ts": {
      rules: Object.freeze(["Reflect", "property descriptor"]),
      sha256: "f6c696f73be8aaea9d5769dabe2b1da029ccbef3c6038b280e31d99fb1ed0e09",
    },
    // Daniel 11. 12., PR #1941: Reflect: Reflect.ownKeys over own descriptors checks plain data without running getters; property descriptor: reads own descriptors to check plain data without running getters.
    "packages/lekta/src/repair/contract/signature.ts": {
      rules: Object.freeze(["Reflect", "property descriptor"]),
      sha256: "d1f4bbe95bc02a561b1b068fb7d729178f03914caf3ce370dc647fdb6af84576",
    },
    // Daniel 11. 12., PR #1941: form submit: compares a fixer operation field .action.
    "packages/lekta/src/repair/field-integrity-fixer.ts": {
      rules: Object.freeze(["form submit"]),
      sha256: "34b9cf56a0295030b9190d2e5dc2cd125343dea69d557f7496a0085cec88407b",
    },
    // Daniel 11. 12., PR #1941: navigation: a local variable named location.
    "packages/lekta/src/repair/final-document-inspector-fixer.ts": {
      rules: Object.freeze(["navigation"]),
      sha256: "6b669974ac4780420ea37cfd9555986652612c3a4cbf530cf4780c8c6df876b9",
    },
    // Daniel 11. 12., PR #1941: global alias: a tree node field and local variable named parent/top.
    "packages/lekta/src/repair/fixed-box-guard.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "998ffcb38bf213a9ae86d09d1af65a2787ec731b793cec17635e873b1f006ff8",
    },
    // Daniel 11. 12., PR #1941: test file import: a test file named in a comment; global alias: the margin key 'w:top'.
    "packages/lekta/src/repair/fixers.ts": {
      rules: Object.freeze(["test file import", "global alias"]),
      sha256: "c67c40d250a826e1c763aee20d5158223148590997ef99585db995a5e19efc57",
    },
    // Daniel 11. 12., PR #1941: form submit: compares a fixer operation field .action.
    "packages/lekta/src/repair/link-doi-fixer.ts": {
      rules: Object.freeze(["form submit"]),
      sha256: "1c460ae983619ec990e7bed13b47dcdcd7f088e34726a09f0f0422f58fb9f2a0",
    },
    // Daniel 11. 12., PR #1941: test file import: a test file named in a comment.
    "packages/lekta/src/repair/local-runner/feature-flag.ts": {
      rules: Object.freeze(["test file import"]),
      sha256: "2172e7b207b4d2bcd85817f0c892ed83387c1af87ebf9082142afc8df24333dd",
    },
    // Daniel 11. 12., PR #1941: global alias: a local variable named parent.
    "packages/lekta/src/repair/ooxml-child-order.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "e7042b8013d9c161b5ab8f691257761cd6b7ac69edb5e28845ff4d02b1a2afba",
    },
    // DAN-1626 (Lekta v2.2.26), the class approved in PR #1941: test file import: a test file named in a comment.
    "packages/lekta/src/repair/page-tail.ts": {
      rules: Object.freeze(["test file import"]),
      sha256: "bdbb7f60d429f9ac1591b9c7e81b3cded6df069946173b40c0506633282d66e8",
    },
    // DAN-1626 (Lekta v2.2.28), the class approved in PR #1941: global alias: a tree node field named parent.
    "packages/lekta/src/repair/paragraph-enumeration.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "502dd19a3c3e2b688374af7199d5607795cd324a53f8e2115d151a6504ed0382",
    },
    // Daniel 11. 12., PR #1941: form submit: compares a fixer operation field .action.
    "packages/lekta/src/repair/param-authority.ts": {
      rules: Object.freeze(["form submit"]),
      sha256: "52b8422ee07484c22f516d67604440e260b1e5b80c87bafebcb7e867a7012d10",
    },
    // Daniel 11. 12., PR #1941: test file import: a test file named in the recipe's text line.
    "packages/lekta/src/repair/recipe.ts": {
      rules: Object.freeze(["test file import"]),
      sha256: "688ca7c4a28ba61cee08850955dacef2d3e381a0ecbeee072f8e1bd0d2e54bb2",
    },
    // Daniel 11. 12., PR #1941: navigation: a local variable named location.
    "packages/lekta/src/repair/section-surgery-fixer.ts": {
      rules: Object.freeze(["navigation"]),
      sha256: "e427b7fb9297746107d3f4aa5a609b63537f7d4694d97977dcd2016439db6b14",
    },
    // Daniel 11. 12., PR #1941: global alias: the word self-closing in a comment and the margin key top.
    "packages/lekta/src/repair/xml-patch.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "ee556e42ac6cc6df8ef911197917914580dc926778db4779b083a7d73696fad1",
    },
    // Daniel 11. 12., PR #1941: image or src: compares entry.data === (identity of a zip entry).
    "packages/lekta/src/repair/zip-codec.ts": {
      rules: Object.freeze(["image or src"]),
      sha256: "2d063140c623661adcb562d2261459e2a5af1439b3ea5371f2f2ea65dedaf214",
    },
    // Daniel 11. 12., PR #1941: code from URL: the words 'import (' in a comment.
    "packages/lekta/src/scoring/evaluate/measurements.ts": {
      rules: Object.freeze(["code from URL"]),
      sha256: "a76ba09f693af3fae4d57db1f26d62a3c8469b6b77419c1e26bc7396297af1a4",
    },
    // Daniel 11. 12., PR #1941: global alias: a local margin variable named top.
    "packages/lekta/src/scoring/lines-per-page.ts": {
      rules: Object.freeze(["global alias"]),
      sha256: "165507b2f19ec41c9859e3b49b4a0cbfb3facd1b8e57413bc3bb551fae87eb51",
    },
    // DAN-1657 (Lekta v2.2.18): test file import: a test file named in a comment.
    "packages/lekta/src/shared/cover-section.ts": {
      rules: Object.freeze(["test file import"]),
      sha256: "36d6368b275379baa5f27014837cda5cfcd5a1b6b9717ab393719d673a8b6455",
    },
    // Daniel 11. 12., PR #1941: test file import: a test file named in a comment; code from URL: URL.createObjectURL of the tool's own generated file for download; image or src: a.href set to that object URL for download.
    "packages/lekta/src/tools/tool-ui.ts": {
      rules: Object.freeze(["test file import", "code from URL", "image or src"]),
      sha256: "169d3acff922681f86a51a22948173f709da0c3cf3451ec0767ce3e28b2484d4",
    },
    // Daniel 11. 12., PR #1941: test file import: a test file named in a comment.
    "packages/lekta/src/ui/mentor-override.ts": {
      rules: Object.freeze(["test file import"]),
      sha256: "607e2858b6ac8fc5c58f4fb009d177872c40eea0c02c6b48b1325e430aca8b4f",
    },
    // Daniel 11. 12., PR #1941: form submit: compares a repair field .action; navigation: compares a finding field .location.
    "packages/lekta/src/ui/repair-items.ts": {
      rules: Object.freeze(["form submit", "navigation"]),
      sha256: "db2d38cec78ccff9ec2576c0029d74d1ca052296bdb8b945c673568dfd3e358f",
    },
    // Daniel 11. 12., PR #1941: code from URL: the word javascript: in a comment about rejecting it.
    "packages/lekta/src/utils/helpers.ts": {
      rules: Object.freeze(["code from URL"]),
      sha256: "02f4887367756632c5dcfb98e3ec1db178a13b997249938ace63cbf4e5c52018",
    },
  });

/** The waived files of packages/lekta (Daniel 11. 12., PR #1941), in the order of WAIVED_RULES. */
const LEKTA_WAIVED = [
  "packages/lekta/src/analysis/analyze-docx-client.ts",
  "packages/lekta/src/analysis/analyze-docx.ts",
  "packages/lekta/src/analysis/check-fixer-map.ts",
  "packages/lekta/src/analysis/chapter-recovery.ts",
  "packages/lekta/src/analysis/chapter-sequence.ts",
  "packages/lekta/src/analysis/domains.ts",
  "packages/lekta/src/analysis/element-structure.ts",
  "packages/lekta/src/analysis/section-structure.ts",
  "packages/lekta/src/analysis/source-cross-check-client.ts",
  "packages/lekta/src/citations/bibliography-enrichment.ts",
  "packages/lekta/src/citations/citation-web.ts",
  "packages/lekta/src/citations/corpus-verify.ts",
  "packages/lekta/src/citations/parse-reference.ts",
  "packages/lekta/src/citations/verify-existence.ts",
  "packages/lekta/src/mentor/comment-tasks.ts",
  "packages/lekta/src/profiles/profile-registry.ts",
  "packages/lekta/src/profiles/profile-runtime-maps.ts",
  "packages/lekta/src/repair/apply-fixers.ts",
  "packages/lekta/src/repair/citation-bibliography-sync-fixer.ts",
  "packages/lekta/src/repair/contract/assisted-request-policy.ts",
  "packages/lekta/src/repair/contract/canonical-json.ts",
  "packages/lekta/src/repair/contract/contract-v1.ts",
  "packages/lekta/src/repair/contract/request-policy.ts",
  "packages/lekta/src/repair/contract/signature.ts",
  "packages/lekta/src/repair/field-integrity-fixer.ts",
  "packages/lekta/src/repair/final-document-inspector-fixer.ts",
  "packages/lekta/src/repair/fixed-box-guard.ts",
  "packages/lekta/src/repair/fixers.ts",
  "packages/lekta/src/repair/link-doi-fixer.ts",
  "packages/lekta/src/repair/local-runner/feature-flag.ts",
  "packages/lekta/src/repair/ooxml-child-order.ts",
  "packages/lekta/src/repair/page-tail.ts",
  "packages/lekta/src/repair/paragraph-enumeration.ts",
  "packages/lekta/src/repair/param-authority.ts",
  "packages/lekta/src/repair/recipe.ts",
  "packages/lekta/src/repair/section-surgery-fixer.ts",
  "packages/lekta/src/repair/xml-patch.ts",
  "packages/lekta/src/repair/zip-codec.ts",
  "packages/lekta/src/scoring/evaluate/measurements.ts",
  "packages/lekta/src/scoring/lines-per-page.ts",
  "packages/lekta/src/shared/cover-section.ts",
  "packages/lekta/src/tools/tool-ui.ts",
  "packages/lekta/src/ui/mentor-override.ts",
  "packages/lekta/src/ui/repair-items.ts",
  "packages/lekta/src/utils/helpers.ts",
];
/** Rules a packages/lekta file may have waived: the approved ones (worker, Reflect, property descriptor, blob download) and text look-alikes. */
const LEKTA_RULES = new Set(["worker", "Reflect", "property descriptor", "code from URL", "image or src", "global alias", "form submit",
  "navigation", "API URL", "eval", "fetch", "test file import"]);
/** The two Lekta files that start a worker, and the one worker each starts beside it. */
const LEKTA_WORKERS: Readonly<Record<string, string>> = {
  "packages/lekta/src/analysis/analyze-docx-client.ts": "analyze-docx.worker.ts",
  "packages/lekta/src/analysis/source-cross-check-client.ts": "source-cross-check.worker.ts",
};

/** Closed list of the workers the waived file starts, in its order: build files beside it in src/client. */
const WORKER_FILES = ["evidence-compute.worker.ts", "checks.worker.ts", "replay.worker.ts", "copilot.worker.ts"];

/** The one form of a worker start: a .worker.ts file beside the starter, as a module, from this build. */
const WORKER_START = /new Worker\(new URL\("\.\/([a-z][a-z-]*\.worker\.ts)", import\.meta\.url\), \{ type: "module" \}\)/g;

/**
 * The files a text starts workers from, if every mention of `Worker` is a start in the one form (so never from blob:,
 * data: or another origin), and nothing names a shared or service worker or an object URL; else null.
 */
function workerStarts(text: string): string[] | null {
  const files = [...text.matchAll(WORKER_START)].map((m) => m[1]!);
  if ((text.match(/\bWorker\b/g) ?? []).length !== files.length) return null;
  if (/SharedWorker|serviceWorker|createObjectURL/.test(text)) return null;
  return files;
}

/**
 * Rules about what a file imports: the imported module is not frozen by the hash, so they are never waived.
 * One narrow case (Daniel 11. 12., PR #1941): "test file import" may be waived on a file whose module
 * specifiers (from, import, import(), require, @import, new URL) name no test file and no skipped
 * directory, so the hit is only text (a test file named in a comment or a message). Any real import of
 * such a path still cannot be waived.
 */
const UNWAIVABLE = new Set(["test file import", "test fakes", "generated client outside api.ts"]);

/** A test file or a path through a directory the scan skips, as a module specifier. */
const TEST_PATH = /\.(?:test|spec)(?:\.[cm]?[jt]sx?)?$|(?:^|[/\\])(?:e2e|dist|test-results|playwright-report|tests)(?:[/\\]|$)/i;

/** Whether a text, raw or normalised, has a module specifier that names a test file or a skipped directory. */
export function importsTestPath(text: string): boolean {
  const specifier = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|@import\s+(?:url\()?|\bnew\s+URL\s*\(\s*)["'`]([^"'`]+)["'`]/g;
  return [text, normalise(text)].some((t) => [...t.matchAll(specifier)].some((m) => TEST_PATH.test(m[1] ?? "")));
}

/** SHA-256 (lower-case hex) of a file's bytes with CRLF read as LF, so a Windows checkout hashes the same. */
export function contentSha256(bytes: Uint8Array): string {
  const lf = Buffer.from(Buffer.from(bytes).toString("latin1").replaceAll("\r\n", "\n"), "latin1");
  return createHash("sha256").update(lf).digest("hex");
}

/** The path in POSIX form; "\\" is a separator only where the platform says so. */
export function toPosix(path: string, separator: string = sep): string {
  return separator === "\\" ? path.replaceAll("\\", "/") : path;
}

/** The own key of a closed list that names a POSIX path; keys are read with "\\" as "/", and two that meet fail. */
export function listed(list: object, file: string): string | undefined {
  const keys = Object.keys(list).filter((key) => toPosix(key, "\\") === file);
  if (keys.length > 1) throw new Error(`${file} is listed ${keys.length} times: ${keys.join(", ")}`);
  return keys[0];
}

/** Own keys of a list not already in POSIX form, on any platform. */
export function nonPosixKeys(list: object): string[] {
  return Reflect.ownKeys(list).map(String).filter((key) => key !== toPosix(key, "\\"));
}

/** Whether a directory is a packages/ directory, whose children skip their own e2e and build output. */
export function isPackagesDir(dir: string, separator: string = sep): boolean {
  return /\/packages\/*$/.test(toPosix(dir, separator));
}

const BARE_IMPORTS = new Set(["react", "react-dom/client", "react/jsx-runtime", "@ductura/ui", "@ductura/ui/fonts.css",
  "@ductura/ui/tokens.css", "@ductura/ui/reading-font.css",
  // ED-CIJELI: the editor's own serif (Newsreader, as the prototype loads it); @font-face rules only, no network primitive.
  "@ductura/ui/editor-fonts.css", "@ductura/ui/assistant-thread", "@ductura/ui/save-status",
  "@ductura/contracts/openapi/v1.json", "katex/dist/katex.min.css",
  // ED-128: KaTeX's own mhchem macros (\ce, \pu); the file only requires "katex", no network primitive.
  "katex/contrib/mhchem"]);
/** Bare imports that are not network libraries: the Next, editor and storage stack of the app trees (WEB-01), and the "@/" alias. */
const BARE_PREFIXES = ["@/", "next/", "@tiptap/", "highlight.js/lib/"];
const BARE_PACKAGES = new Set(["next", "dexie", "react-dom", "katex",
  // The landing page's hand-drawn SVG (DAN-1520): drawing only, no fetch, XMLHttpRequest or WebSocket in the packages.
  "perfect-freehand", "roughjs", "rough-notation",
  // IP-3: steps of other writers over one's own (packages/editor-core/src/editor/foreign-steps.ts); computes only,
  // no fetch, XMLHttpRequest or WebSocket in the package. No other file may import it (foreign-steps.test.ts).
  "prosemirror-collab",
  // WEB-LEKTA-PAKET (PR #1941): Lekta's XML parser for .docx (packages/lekta/src/docx/xml-dom-install.ts);
  // parsing only, no fetch, XMLHttpRequest or WebSocket in the package.
  "@xmldom/xmldom",
  // IDE-2FA-WEB-LOGIKA: the QR encoder of the TOTP enrolment (packages/app/src/host/account/qr.ts); a pure matrix
  // encoder, no fetch, XMLHttpRequest or WebSocket in the package.
  "uqr"]);
// The browser-local classifier is consumed only through the shared shortcut adapter.
const DEVICE_PLATFORM_ADAPTER = "packages/app/src/host/shared/platform/shortcut-platform.ts";
// Only this reader converts clipboard tables to plain text without loading HTML into the DOM.
const CLIPBOARD_TABLE_READER = "packages/editor-core/src/editor/paste-tables.ts";
const CONFIG_IMPORTS = new Set(["vite", "vitest/config", "@playwright/test", "@vitejs/plugin-react"]);

const RULES: readonly (readonly [string, RegExp])[] = [
  ["fetch", /\bfetch\b/],
  ["XMLHttpRequest", /\bXMLHttpRequest\b/],
  ["sendBeacon", /\bsendBeacon\b/],
  ["EventSource", /\bEventSource\b/],
  ["WebSocket", /\bWebSocket(?:Stream)?\b/],
  ["WebTransport", /\bWebTransport\b/],
  ["RTCPeerConnection", /\bRTCPeerConnection\b/],
  ["importScripts", /\bimportScripts\b/],
  ["Cache API", /\bcaches\b/],
  ["worker", /\b(?:Shared)?Worker\s*\(|serviceWorker/],
  ["axios", /\baxios\b/],
  ["generated client outside api.ts", /["'`]@ductura\/contracts["'`]/],
  ["test fakes", /@ductura\/test-fakes/],
  // A test file or anything in a directory the scan skips (catalog/e2e, dist ...).
  ["test file import", /["'`](?!katex\/dist\/katex\.min\.css["'`])[^"'`\n]*(?:\.(?:test|spec)(?:\.[cm]?[jt]sx?)?|(?:^|[/\\"'`])(?:e2e|dist|test-results|playwright-report)(?:[/\\][^"'`\n]*)?|(?:^|[/\\"'`])tests[/\\][^"'`\n]*|[/\\]tests)["'`]/i],
  ["computed global", /\b(?:globalThis|window|self|top|parent|frames|opener|defaultView)\s*(?:\?\.)?\s*\[/],
  ["global alias", /(?:[=(,:]|\breturn)\s*(?:globalThis|window|self|top|parent|frames|opener)\b\s*(?![\s.?\w])|\(\s*(?:globalThis|window|self)\s+as\b/],
  ["Reflect", /\bReflect\b/],
  ["property descriptor", /\bgetOwnPropertyDescriptors?\b|\b__lookupGetter__\b/],
  ["eval", /(?<![\w-])eval\b/],
  ["Function constructor", /\bFunction\s*\(|\.constructor\s*(?:\(|\[)/],
  ["string timer", /\bset(?:Timeout|Interval)\s*\(\s*["'`]/],
  ["code from URL", /\bimport\s*\(\s*(?!["'`]\.)|createObjectURL|["'`](?:data|blob|javascript):/],
  ["form submit", /\.(?:requestS|s)ubmit\s*\(|\.action\s*=|\bformAction\b/],
  ["image or src", /\bnew\s+Image\b|\.(?:src|srcset|href|data|poster)\s*=|setAttribute\s*\(\s*["'`](?:src|srcset|href|action|formaction|ping|data|poster)["'`]/],
  ["window.open", /\b(?:window|globalThis|self)\s*\.\s*open\s*\(|\bopen\s*\(\s*["'`]/],
  ["navigation", /\blocation\s*(?:\.\s*(?:href|assign|replace)\b|=)/],
  ["ping", /\bping\s*=/],
  ["API URL", /["'`}(=]\s*\/?api(?:\/|\b)|\bapi\/v\d|(?<![.\w])\/api["'`)\s]/],
];

const ENTITY = /&#(?:x([0-9a-f]+)|(\d+));?/gi;
const ESCAPE = /\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})|%([0-9a-f]{2})/gi;

/** Decoded text: escapes and entities resolved, comments dropped, string pieces joined. */
export function normalise(text: string): string {
  const decoded = text
    .replace(ENTITY, (_, hex: string | undefined, dec: string | undefined) => String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)))
    .replace(ESCAPE, (_, a?: string, b?: string, c?: string, d?: string) => String.fromCodePoint(parseInt((a ?? b ?? c ?? d) as string, 16)));
  return decoded
    .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, "")
    .replace(/(["'`])\s*\+\s*(["'`])/g, "")
    .replace(/(["'`])\s*,\s*(["'`])/g, "$1/$2");
}

// An "import" or "from" inside a string literal (a generated enum value "kind": "import", a generated key "from": string) is not a statement.
function bareImports(text: string): string[] {
  const found = [...text.matchAll(/(?:(?<!["'`])\bfrom\s*|(?<!["'`])\bimport\s*\(?\s*|\brequire\s*\(\s*|@import\s+(?:url\()?)["'`]([^"'`]+)["'`]/g)];
  return found.map((m) => m[1] ?? "").filter((spec) => !spec.startsWith(".") && !spec.startsWith("/"));
}

/** The rules a text breaks. */
export function directCalls(text: string, file = ""): string[] {
  const plain = normalise(text);
  const config = CONFIG.test(file);
  const broken = RULES.filter(([name, rule]) => !(config && name === "test file import") && !(STYLESHEET.test(file) && name === "global alias")
    && (rule.test(text) || rule.test(plain)))
    .map(([name]) => name);
  const allowed = config ? new Set([...BARE_IMPORTS, ...CONFIG_IMPORTS]) : BARE_IMPORTS;
  for (const spec of bareImports(plain)) {
    if (spec === "parse5" && file === CLIPBOARD_TABLE_READER) continue;
    if (spec === "@ductura/device-platform" && file === DEVICE_PLATFORM_ADAPTER) continue;
    if (!allowed.has(spec) && !BARE_PACKAGES.has(spec) && !BARE_PREFIXES.some((prefix) => spec.startsWith(prefix))) broken.push(`import ${spec}`);
  }
  return broken;
}

/** The file system and path functions the scan walks with; a test passes path.win32 and a tree of its own. */
export interface Walk {
  readonly readdir: (dir: string) => string[];
  readonly isDirectory: (path: string) => boolean;
  readonly join: (...parts: string[]) => string;
  readonly relative: (from: string, to: string) => string;
  readonly sep: string;
}
/** The real file system with the path functions of api (node:path by default). */
export function nodeWalk(api: Pick<Walk, "join" | "relative" | "sep"> = { join, relative, sep }): Walk {
  return { readdir: (dir) => readdirSync(dir), isDirectory: (path) => statSync(path).isDirectory(),
    join: api.join, relative: api.relative, sep: api.sep };
}

function sources(dir: string, top: boolean, walk: Walk): string[] {
  let entries: string[];
  try {
    entries = walk.readdir(dir);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    const path = walk.join(dir, name);
    if (walk.isDirectory(path)) {
      if (SKIP_ANYWHERE.has(name) || (top && SKIP_TOP.has(name))) return [];
      if (top && name === "tests" && LEKTA_TESTS.test(toPosix(dir, walk.sep))) return [];
      return sources(path, isPackagesDir(dir, walk.sep), walk);
    }
    return SOURCE.test(name) && !TEST.test(name) ? [path] : [];
  });
}

/** Every scanned file, relative to the root and in POSIX form. */
export function scannedFiles(root: string, walk: Walk = nodeWalk()): string[] {
  return SCANNED.flatMap((dir) => sources(walk.join(root, dir), dir === "catalog", walk))
    .map((path) => toPosix(walk.relative(root, path), walk.sep));
}

/** The files checked for direct calls: all but the client and the closed exception list. */
export function checkedFiles(files: readonly string[], list: object = EXCEPTIONS): string[] {
  return files.filter((file) => file !== CLIENT && listed(list, file) === undefined);
}

/**
 * The findings that the BASELINE entry of their file does not name. Both lists
 * hold together: a finding passes only if the file's BASELINE entry names its
 * rule or a current SHA-256 waiver (violations) lifted it; anything else is left.
 */
export function outsideBaseline(found: readonly (readonly [string, readonly string[]])[],
  baseline: Readonly<Record<string, readonly string[]>> = BASELINE): [string, string[]][] {
  return found.flatMap(([file, rules]): [string, string[]][] => {
    const listed = Object.prototype.hasOwnProperty.call(baseline, file) ? baseline[file] ?? [] : [];
    const left = rules.filter((rule) => !listed.includes(rule));
    return left.length > 0 ? [[file, left]] : [];
  });
}

/** A waiver's rules if it is a plain object of exactly two own data fields, a 64-digit lower-case sha256 and distinct rule names; else why not. */
function waiverEntry(entry: unknown): { rules: string[]; sha256: string } | string {
  const own = (value: object, key: string) => Object.getOwnPropertyDescriptor(value, key);
  if (typeof entry !== "object" || entry === null) return "not exactly rules and sha256";
  const proto: unknown = Object.getPrototypeOf(entry);
  const keys = Reflect.ownKeys(entry);
  const rulesField = own(entry, "rules");
  const shaField = own(entry, "sha256");
  if ((proto !== Object.prototype && proto !== null) || keys.length !== 2 || !rulesField || !("value" in rulesField)
    || !shaField || !("value" in shaField)) return "not exactly rules and sha256";
  const sha256: unknown = shaField.value;
  if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) return "sha256 is not 64 lower-case hex digits";
  // Copied by own index, not by iterator, so the names checked are the names used.
  const list: unknown = rulesField.value;
  const length = Array.isArray(list) ? own(list, "length") : undefined;
  const rules = length && typeof length.value === "number"
    ? Array.from({ length: length.value }, (_, i) => own(list as object, String(i))) : [];
  const names = rules.map((field) => (field && "value" in field && typeof field.value === "string" ? field.value : undefined));
  if (names.length === 0 || names.some((name) => name === undefined) || new Set(names).size !== names.length) {
    return "rules is not a list of distinct rule names";
  }
  return { rules: names as string[], sha256 };
}

/**
 * The rules each checked file breaks once its waiver is applied, and what is
 * wrong with the waiver list. Each file is read once; its findings and hash come
 * from the same bytes. A waiver is looked up by its exact own key and lifts its
 * rules only if the whole list has no problem (so the hash matches).
 */
export function violations(files: readonly string[], read: (file: string) => Uint8Array, list: object = WAIVED_RULES):
  { found: [string, string[]][]; problems: string[] } {
  const scanned = new Map(files.map((file) => {
    const bytes = read(file);
    // Hash and findings now, before the next read can reuse the same buffer.
    const text = Buffer.from(bytes).toString("utf8");
    return [file, { sha256: contentSha256(bytes), broken: directCalls(text, file), importsTest: importsTestPath(text) }] as const;
  }));
  const problems: string[] = [];
  if (Object.getPrototypeOf(list) !== Object.prototype) problems.push("the waiver list has another prototype");
  const waived = new Map<string, string[]>();
  for (const key of Reflect.ownKeys(list)) {
    if (typeof key !== "string") problems.push(`${String(key)}: a waiver key that is not a string`);
    else if (!Object.prototype.propertyIsEnumerable.call(list, key)) problems.push(`${key}: a hidden waiver key`);
    else if (key !== toPosix(key, "\\")) problems.push(`${key}: not in POSIX form`);
    else {
      const file = scanned.get(key);
      const entry = waiverEntry(Object.getOwnPropertyDescriptor(list, key)?.value);
      if (!file) problems.push(`${key}: not a checked file`);
      else if (typeof entry === "string") problems.push(`${key}: ${entry}`);
      else {
        for (const rule of entry.rules) {
          if (!RULES.some(([name]) => name === rule)) problems.push(`${key}: no such rule: ${rule}`);
          else if (UNWAIVABLE.has(rule) && !(rule === "test file import" && !file.importsTest)) problems.push(`${key}: ${rule} cannot be waived`);
          else if (!file.broken.includes(rule)) problems.push(`${key}: ${rule} has no hit`);
        }
        if (file.sha256 !== entry.sha256) problems.push(`${key}: stale, the content changed (sha256)`);
        waived.set(key, entry.rules);
      }
    }
  }
  // Any problem in the list lifts nothing anywhere.
  const found = [...scanned].flatMap(([file, { broken }]): [string, string[]][] => {
    const lifted = problems.length === 0 ? waived.get(file) ?? [] : [];
    const left = broken.filter((rule) => !lifted.includes(rule));
    return left.length > 0 ? [[file, left]] : [];
  });
  return { found, problems };
}

describe("no API call outside src/client/api.ts", () => {
  const files = scannedFiles(ROOT);

  it("reads the app sources, the client and the skeleton included", () => {
    for (const file of [CLIENT, "public/app.js", "public/index.html", "src/client/schema-check.ts", "catalog/src/main.tsx"]) {
      expect(files).toContain(file);
    }
  });

  it("finds no direct call in any other file outside the baseline, and every waiver is current", () => {
    const { found, problems } = violations(checkedFiles(files), (file) => readFileSync(join(ROOT, file)));
    expect(problems).toEqual([]);
    expect(outsideBaseline(found)).toEqual([]);
    // The scan reads every shipped file once and runs about thirty rules on each, on the raw and
    // on the normalised text. It already reads each file once and its regexes are compiled once,
    // so it cannot be made cheaper without changing what it checks. It timed out at the default
    // 5000 ms on a loaded CI runner, so this one test has 30000 ms.
  }, 30000);

  it("the waiver list is closed: only the workers' start, and only for starting them (PERF-6, PERF-12, NF-S-OFFLINE-WEB-1, PR #1941)", () => {
    expect(Reflect.ownKeys(WAIVED_RULES)).toEqual([
      "src/client/evidence-worker-start.ts",
      // Daniel 10. 12., NF-S-OFFLINE-WEB-1
      "packages/app/public/sw.js",
      "src/client/shell-cache.ts",
      // Daniel 11. 12., WEB-LEKTA-PAKET PR #1941
      ...LEKTA_WAIVED,
    ]);
    expect(WAIVED_RULES["src/client/evidence-worker-start.ts"]?.rules).toEqual(["worker"]);
    expect(WAIVED_RULES["packages/app/public/sw.js"]?.rules).toEqual(["fetch", "Cache API"]);
    expect(WAIVED_RULES["src/client/shell-cache.ts"]?.rules).toEqual(["worker", "Cache API"]);
    // The page side of the shell worker starts no dedicated or shared worker and no object URL: its "worker" hit is
    // only registration and lookup of the one same-origin script.
    const shell = readFileSync(join(ROOT, "src/client/shell-cache.ts"), "utf8");
    expect(shell).not.toMatch(/\b(?:Shared)?Worker\s*\(|createObjectURL/);
    expect(shell).toContain('export const SHELL_WORKER_URL = "/aplikacija/sw.js";');
    // The waived file starts exactly the listed workers, each from a file of this build, never blob: or data:.
    const start = readFileSync(join(ROOT, "src/client/evidence-worker-start.ts"), "utf8");
    expect(workerStarts(start)).toEqual(WORKER_FILES);
    for (const file of WORKER_FILES) expect(existsSync(join(ROOT, "src/client", file))).toBe(true);
    // packages/lekta: only approved rules; "worker" only in the two analysis clients, each starting exactly its one
    // worker beside it as a module of this build (never blob:, data: or another origin), and nothing else.
    for (const file of LEKTA_WAIVED) {
      const rules = WAIVED_RULES[file]?.rules ?? [];
      expect(rules.filter((rule) => !LEKTA_RULES.has(rule)), file).toEqual([]);
      if (rules.includes("worker")) expect(Object.keys(LEKTA_WORKERS)).toContain(file);
    }
    for (const [file, worker] of Object.entries(LEKTA_WORKERS)) {
      const text = readFileSync(join(ROOT, file), "utf8");
      const form = `new Worker(new URL('./${worker}', import.meta.url), { type: 'module' })`;
      expect(text.split(form).length - 1, file).toBe(1);
      expect((text.match(/\bWorker\s*\(/g) ?? []).length, file).toBe(1);
      expect(text, file).not.toMatch(/SharedWorker|serviceWorker|createObjectURL|["'`](?:data|blob):/);
      expect(existsSync(join(ROOT, file, "..", worker))).toBe(true);
    }
    expect(Object.isFrozen(WAIVED_RULES)).toBe(true);
    expect(Object.getPrototypeOf(WAIVED_RULES)).toBe(Object.prototype);
  });

  it("a worker start counts only in its one exact form (PERF-12)", () => {
    const form = (file: string) => `new Worker(new URL("./${file}", import.meta.url), { type: "module" })`;
    expect(workerStarts(`${form("a.worker.ts")};\n${form("b-c.worker.ts")}`)).toEqual(["a.worker.ts", "b-c.worker.ts"]);
    for (const text of [
      'new Worker(URL.createObjectURL(new Blob(["self.fe" + "tch(u)"])))',
      'new Worker("blob:https://x/1", { type: "module" })',
      'new Worker(new URL("blob:./a.worker.ts", import.meta.url), { type: "module" })',
      'new Worker("data:text/javascript,fe%74ch(1)")',
      'new Worker(new URL("data:,1//./a.worker.ts", import.meta.url), { type: "module" })',
      'new Worker(new URL("https://elsewhere.example/a.worker.ts"), { type: "module" })',
      'new Worker(new URL("../a.worker.ts", import.meta.url), { type: "module" })',
      'new Worker(new URL("./a.worker.ts", "https://elsewhere.example/"), { type: "module" })',
      'new Worker(new URL("./a.worker.js", import.meta.url), { type: "module" })',
      'new Worker(new URL("./a.worker.ts", import.meta.url))',
      'new Worker(new URL(name, import.meta.url), { type: "module" })',
      `${form("a.worker.ts")}; new Worker(url)`,
      `${form("a.worker.ts")}; const W = Worker; new W(u)`,
      `${form("a.worker.ts")}; Worker (u)`,
      `${form("a.worker.ts")}; new SharedWorker(u)`,
      `${form("a.worker.ts")}; navigator.serviceWorker.register(u)`,
      `${form("a.worker.ts")}; URL.createObjectURL(b)`,
    ]) expect(workerStarts(text), text).toBeNull();
  });

  it("the baseline lists only files that still break the rule it names", () => {
    const stale = Object.entries(BASELINE).flatMap(([file, rules]) => {
      if (!files.includes(file)) return [`${file}: not scanned`];
      const now = new Set(directCalls(readFileSync(join(ROOT, file), "utf8"), file));
      return rules.filter((rule) => !now.has(rule)).map((rule) => `${file}: ${rule}`);
    });
    expect(stale).toEqual([]);
  });

  it("the baseline holds no file of the client or the closed exception list", () => {
    expect(Object.keys(BASELINE).filter((file) => file === CLIENT || listed(EXCEPTIONS, file) !== undefined)).toEqual([]);
  });

  it("the exception list is closed", () => {
    expect(Object.keys(EXCEPTIONS).sort()).toEqual(["public/app.js"]);
  });

  it("every list key is already in POSIX form, and no scanned path holds a backslash", () => {
    expect([...nonPosixKeys(EXCEPTIONS), ...nonPosixKeys(WAIVED_RULES)]).toEqual([]);
    expect(files.filter((file) => file.includes("\\"))).toEqual([]);
  });

  it("the skeleton keeps its three calls to /api/documents, no more", () => {
    const text = readFileSync(join(ROOT, "public/app.js"), "utf8");
    expect(text.match(/\bfetch\b/g)).toHaveLength(EXCEPTIONS["public/app.js"]?.fetchCalls ?? 0);
    expect(new Set(directCalls(text, "public/app.js"))).toEqual(new Set(["fetch", "API URL", "image or src"]));
    expect([...text.matchAll(/`\$\{API\}([^`]*)`/g)].map((m) => m[1]?.split("/")[1])).toEqual(["documents", "documents", "documents"]);
  });
});

describe("paths read the same with Windows separators", () => {
  /** A walk over a synthetic tree: absolute path -> entries (a directory) or null (a file); the drive letter case is not kept. */
  const tree = (api: typeof win32, root: string, entries: readonly string[], join = api.join): Walk => {
    const key = (path: string) => {
      // Only a path the injected join made: a "/" in a Windows path means the platform join slipped in.
      if (api === win32 && path.includes("/")) throw new Error(`not a Windows path: ${path}`);
      return api.join(path).replace(/^[a-z]:/, (drive) => drive.toUpperCase());
    };
    const nodes = new Map<string, string[] | null>([[key(root), []]]);
    for (const entry of entries) {
      const parts = entry.split("/");
      parts.forEach((name, i) => {
        const dir = key(api.join(root, ...parts.slice(0, i)));
        const path = key(api.join(dir, name));
        if (!nodes.has(path)) nodes.set(path, i === parts.length - 1 ? null : []);
        if (!nodes.get(dir)?.includes(name)) nodes.get(dir)?.push(name);
      });
    }
    return { readdir: (dir) => [...(nodes.get(key(dir)) ?? [])], isDirectory: (path) => Array.isArray(nodes.get(key(path))),
      join, relative: api.relative, sep: api.sep };
  };
  const ENTRIES = ["public/app.js", "public/index.html", "src/client/api.ts", "src/client/x.test.ts", "src/a/e2e/b.ts",
    "packages/x/vite.config.ts", "packages/x/src/y.ts", "packages/x/e2e/z.ts", "packages/x/dist/z.js", "packages/x/node_modules/m/i.js",
    "packages/x/tests/helpers/h.ts", "packages/lekta/tests/helpers/h.ts", "packages/lekta/src/l.ts",
    "catalog/e2e/v.ts", "catalog/src/main.tsx", "app/x.svg"];
  const LISTED = ["src/client/api.ts", "src/a/e2e/b.ts", "public/app.js", "public/index.html", "packages/x/vite.config.ts",
    "packages/x/src/y.ts", "packages/x/tests/helpers/h.ts", "packages/lekta/src/l.ts", "catalog/src/main.tsx", "app/x.svg"];

  it("reads a synthetic tree through path.win32 as the same POSIX list, a C:, UNC or trailing root alike", () => {
    for (const root of ["C:\\repo", "C:\\repo\\", "C:\\work\\..\\repo", "\\\\srv\\share\\repo", "\\\\srv\\share\\repo\\"]) {
      expect(scannedFiles(root, tree(win32, root, ENTRIES))).toEqual(LISTED);
    }
    expect(scannedFiles("/repo", tree(posix, "/repo", ENTRIES))).toEqual(LISTED);
  });

  it("the drive letter case of a walked path does not change the list", () => {
    const lower = (...parts: string[]) => win32.join(...parts).replace(/^C:/, "c:");
    expect(scannedFiles("C:\\repo", tree(win32, "C:\\repo", ENTRIES, lower))).toEqual(LISTED);
  });

  it("the real file list reads the same through path.win32, exceptions and the client left out", () => {
    const toReal = (path: string) => resolve(ROOT, win32.relative(WIN_ROOT, path).replaceAll("\\", "/"));
    const WIN_ROOT = "C:\\work\\web";
    const real = scannedFiles(ROOT);
    const winFiles = scannedFiles(WIN_ROOT, { ...nodeWalk(win32), readdir: (dir) => readdirSync(toReal(dir)),
      isDirectory: (path) => statSync(toReal(path)).isDirectory() });
    expect(winFiles).toEqual(real);
    expect(winFiles).toContain("public/app.js");
    expect(checkedFiles(winFiles)).toEqual(checkedFiles(real));
    expect(checkedFiles(winFiles)).not.toContain("public/app.js");
    expect(checkedFiles(winFiles)).not.toContain(CLIENT);
  });

  it.each([["a\\b\\c.ts", "a/b/c.ts"], ["a/b\\c.ts", "a/b/c.ts"], ["a/b/c.ts", "a/b/c.ts"], ["a\\b\\", "a/b/"]])(
    "%s reads as %s on Windows", (path, posixPath) => {
      expect(toPosix(path, win32.sep)).toBe(posixPath);
    });

  it("reads config files and packages directories with Windows separators, a trailing one included", () => {
    const vite = 'import { defineConfig } from "vite";';
    expect(directCalls(vite, toPosix("catalog\\vite.config.ts", win32.sep))).toEqual([]);
    expect(directCalls(vite, toPosix("packages/ui\\vite.config.ts", win32.sep))).toEqual([]);
    expect(directCalls(vite, toPosix("catalog\\src\\main.tsx", win32.sep))).toEqual(["import vite"]);
    expect(directCalls('type T = { "kind": "import" | "ai-transfer"; "at": { "from": string; "to": string } };', "src/x.ts")).toEqual([]);
    expect(directCalls('import{a}from"evil-net";', "src/x.ts")).toEqual(["import evil-net"]);
    expect(["C:\\repo\\packages", "C:\\repo\\packages\\", "/repo/packages", "/repo/packages/", "C:\\repo\\src", "C:\\repo\\mypackages"]
      .map((dir) => isPackagesDir(dir, dir.startsWith("C:") ? win32.sep : posix.sep))).toEqual([true, true, true, true, false, false]);
  });

  it("keeps a backslash as part of a name where the separator is /", () => {
    expect(toPosix("packages/ui\\vite.config.ts", posix.sep)).toBe("packages/ui\\vite.config.ts");
    expect(directCalls('import { defineConfig } from "vite";', "packages/ui\\vite.config.ts")).toEqual(["import vite"]);
    expect(isPackagesDir("/repo\\packages", posix.sep)).toBe(false);
    expect(scannedFiles("/repo", tree(posix, "/repo", ["public/a\\b.js"]))).toEqual(["public/a\\b.js"]);
  });

  it("a list key is read with \\ as /, two keys for one path fail, and nothing else matches", () => {
    expect(checkedFiles(["public/app.js", "public/x.js"], Object.fromEntries([["public\\app.js", {}]]))).toEqual(["public/x.js"]);
    expect(listed(EXCEPTIONS, "public/app.js")).toBe("public/app.js");
    expect(() => listed(Object.fromEntries([["public/app.js", 1], ["public\\app.js", 2]]), "public/app.js")).toThrow(/2 times/);
    expect(() => checkedFiles(["public/app.js"], Object.fromEntries([["public/app.js", 1], ["public\\app.js", 2]]))).toThrow(/2 times/);
    for (const file of ["public/app.jsx", "./public/app.js", "Public/app.js", "public/app.js ", "public/app.js/", "public\\app.js",
      "__proto__", "constructor", "toString", "hasOwnProperty"]) {
      expect(listed(EXCEPTIONS, file)).toBeUndefined();
    }
    expect(nonPosixKeys(Object.fromEntries([["packages\\qa\\json.ts", {}], ["a/b\\c.ts", {}], ["a/b.ts", {}]])))
      .toEqual(["packages\\qa\\json.ts", "a/b\\c.ts"]);
  });
});

describe("a waiver lifts its rules only from the file whose content it froze", () => {
  const FILE = "pkg/a/json.ts";
  const TEXT = "export function keys(value: object) {\n  return Reflect.ownKeys(value);\n}\n";
  const bytes = (text: string) => Buffer.from(text, "utf8");
  const SHA = contentSha256(bytes(TEXT));
  const disk = new Map<string, Buffer>([[FILE, bytes(TEXT)], ["pkg/a/other.ts", bytes(TEXT)], ["pkg/a/plain.ts", bytes("export const a = 1;\n")]]);
  const read = (file: string) => {
    const found = disk.get(file);
    if (!found) throw new Error(`no such file: ${file}`);
    return found;
  };
  const run = (list: object, files = [...disk.keys()], reader = read) => violations(files, reader, list);
  const entry = (rules: unknown = ["Reflect"], sha256: unknown = SHA) => ({ rules, sha256 });

  it("a current waiver lifts only its rule in only its file", () => {
    expect(run({ [FILE]: entry() })).toEqual({ found: [["pkg/a/other.ts", ["Reflect"]]], problems: [] });
    for (const call of ['fetch("/x")', "new XMLHttpRequest()", "navigator.sendBeacon(u, d)", "new WebSocket(u)",
      'new Image().src = "/ap" + "i/v1/health"', 'Object.getOwnPropertyDescriptor(globalThis, "fe" + "tch")!.value(u)',
      'import mande from "mande"']) {
      const text = `${TEXT}${call}\n`;
      const result = violations([FILE], () => bytes(text), { [FILE]: entry(["Reflect"], contentSha256(bytes(text))) });
      expect(result.problems).toEqual([]);
      const left = directCalls(text, FILE).filter((rule) => rule !== "Reflect");
      expect(left).not.toEqual([]);
      expect(result.found).toEqual([[FILE, left]]);
    }
  });

  it("the hash is SHA-256 of the content with CRLF read as LF, lower-case hex", () => {
    expect(contentSha256(bytes("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(contentSha256(bytes(TEXT.replaceAll("\n", "\r\n")))).toBe(SHA);
    for (const text of [TEXT.replaceAll("\n", "\r"), TEXT.replace("\n", "\r\r\n"), `\uFEFF${TEXT}`, TEXT.replace("ownKeys", "ownkeys")]) {
      expect(contentSha256(bytes(text))).not.toBe(SHA);
    }
  });

  it.each([
    ["one byte changed", TEXT.replace("value)", "value )")],
    ["a Reflect line added", `${TEXT}const k = Reflect.has(o, "x");\n`],
    ["a BOM added", `\uFEFF${TEXT}`],
    ["a lone CR", TEXT.replace("\n", "\r")],
  ])("%s makes the waiver stale and lifts nothing", (_, text) => {
    const result = violations([FILE], () => bytes(text), { [FILE]: entry() });
    expect(result.problems).toEqual([`${FILE}: stale, the content changed (sha256)`]);
    expect(result.found[0]?.[1]).toContain("Reflect");
  });

  it("a CRLF checkout of the same content keeps the waiver", () => {
    expect(violations([FILE], () => bytes(TEXT.replaceAll("\n", "\r\n")), { [FILE]: entry() })).toEqual({ found: [], problems: [] });
  });

  it.each([
    ["a key with a backslash", { "pkg\\a\\json.ts": entry() }, /not in POSIX form/],
    ["a file that does not exist", { "pkg/a/gone.ts": entry() }, /not a checked file/],
    ["the client", { [CLIENT]: entry() }, /not a checked file/],
    ["an exception", { "public/app.js": entry() }, /not a checked file/],
    ["a rule with no hit", { "pkg/a/plain.ts": entry(["Reflect"], contentSha256(bytes("export const a = 1;\n"))) }, /Reflect has no hit/],
    ["an unknown rule", { [FILE]: entry(["Reflect", "reflect"]) }, /no such rule: reflect/],
    ["an import", { [FILE]: entry(["import mande"]) }, /no such rule/],
    ["upper-case hex", { [FILE]: entry(["Reflect"], SHA.toUpperCase()) }, /64 lower-case hex/],
    ["63 hex digits", { [FILE]: entry(["Reflect"], SHA.slice(1)) }, /64 lower-case hex/],
    ["a non-hex digit", { [FILE]: entry(["Reflect"], `g${SHA.slice(1)}`) }, /64 lower-case hex/],
    ["a trailing newline", { [FILE]: entry(["Reflect"], `${SHA}\n`) }, /64 lower-case hex/],
    ["a space", { [FILE]: entry(["Reflect"], ` ${SHA}`) }, /64 lower-case hex/],
    ["a non-string sha256", { [FILE]: entry(["Reflect"], 1) }, /64 lower-case hex/],
    ["no rules", { [FILE]: entry([]) }, /rules/],
    ["rules that are not a list", { [FILE]: entry("Reflect") }, /rules/],
    ["a duplicate rule", { [FILE]: entry(["Reflect", "Reflect"]) }, /rules/],
    ["one key named rules,sha256", { [FILE]: { "rules,sha256": 1 } }, /exactly rules and sha256/],
    ["rules whose iterator differs from its elements", { [FILE]: entry(Object.assign([1], {
      [Symbol.iterator]: function* () { yield "Reflect"; } })) }, /distinct rule names/],
    ["a rule held by a getter", { [FILE]: entry(Object.defineProperty([], "0", { enumerable: true, get: () => "Reflect" })) }, /distinct rule names/],
    ["a rule that is not a string", { [FILE]: entry(["Reflect", 1]) }, /distinct rule names/],
    ["a getter as the entry", Object.defineProperty({}, FILE, { enumerable: true, get: () => entry() }), /exactly rules and sha256/],
    ["an extra field", { [FILE]: { ...entry(), line: "x" } }, /exactly rules and sha256/],
    ["inherited fields", { [FILE]: Object.create(entry()) as object }, /exactly rules and sha256/],
    ["a getter", { [FILE]: Object.defineProperty({ sha256: SHA }, "rules", { enumerable: true, get: () => ["Reflect"] }) }, /exactly rules and sha256/],
    ["a null entry", { [FILE]: null }, /exactly rules and sha256/],
    ["__proto__ as a path", JSON.parse(`{"__proto__": ${JSON.stringify(entry())}}`) as object, /__proto__: not a checked file/],
    ["constructor as a path", { constructor: entry() }, /not a checked file/],
    ["toString as a path", { toString: entry() }, /not a checked file/],
    ["a symbol key", { [Symbol("x")]: entry() }, /not a string/],
    ["a hidden key", Object.defineProperty({}, FILE, { enumerable: false, value: entry() }), /hidden/],
    ["another prototype", Object.setPrototypeOf({ [FILE]: entry() }, { [FILE]: entry() }) as object, /prototype/],
    ["an entry with another prototype", { [FILE]: Object.setPrototypeOf(entry(), { line: 3 }) as object }, /exactly rules and sha256/],
  ])("%s is a problem and lifts nothing, not even a valid waiver beside it", (_, list, problem) => {
    expect(run(list).problems.join("\n")).toMatch(problem);
    expect(run(list).found.find(([file]) => file === FILE)?.[1]).toEqual(["Reflect"]);
    if (Object.getPrototypeOf(list) !== Object.prototype || Reflect.ownKeys(list).includes(FILE)) return;
    const beside = Object.defineProperty(list, FILE, { enumerable: true, value: entry() });
    expect(run(beside).problems.join("\n")).toMatch(problem);
    expect(run(beside).found.find(([file]) => file === FILE)?.[1]).toEqual(["Reflect"]);
  });

  it.each(["test file import", "test fakes", "generated client outside api.ts"])("%s cannot be waived, even on a current file", (rule) => {
    const text = `${TEXT}import "./net.test";\nimport "@ductura/test-fakes";\nimport "@ductura/contracts";\n`;
    const list = { [FILE]: entry(["Reflect", rule], contentSha256(bytes(text))) };
    const result = violations([FILE], () => bytes(text), list);
    expect(directCalls(text, FILE)).toContain(rule);
    expect(result.problems).toEqual([`${FILE}: ${rule} cannot be waived`]);
    expect(result.found).toEqual([[FILE, directCalls(text, FILE)]]);
  });

  it("test file import is waived only where no module specifier names a test path (PR #1941)", () => {
    const waive = (text: string) => violations([FILE], () => bytes(text), { [FILE]: entry(["Reflect", "test file import"], contentSha256(bytes(text))) });
    // Only text: a test file named in a comment or in a message.
    for (const text of [`${TEXT}/** kept by \`tests/a.test.ts\` */\n`, `${TEXT}lines.push('see \`tests/b.test.ts\`.');\n`]) {
      expect(directCalls(text, FILE), text).toContain("test file import");
      expect(importsTestPath(text), text).toBe(false);
      expect(waive(text), text).toEqual({ found: [], problems: [] });
    }
    // A real specifier, in any form, is still never waived.
    for (const spec of ['import "./net.test";', 'export { a } from "../tests/helpers/a";', 'await import("./x.spec.ts");',
      'require("../e2e/z");', 'new URL("./dist/w.js", import.meta.url);', 'import x from "./a/tests";', "import(`./${n}.test.ts`);",
      '@import url("./tests/a.css");']) {
      const text = `${TEXT}${spec}\n`;
      expect(importsTestPath(text), spec).toBe(true);
      expect(waive(text).problems, spec).toEqual([`${FILE}: test file import cannot be waived`]);
    }
    // A package's tests/ is skipped like its e2e/, so an import of it is a test file import; Lekta's XML parser is allowed.
    expect(directCalls('import { h } from "../tests/helpers/h";', "packages/x/src/a.ts")).toEqual(["test file import"]);
    // The directory itself, as ../tests or ./tests, is as much an import of it as a file inside it.
    for (const spec of ['"../tests"', '"./tests"', '"../../lekta/tests"']) {
      expect(directCalls(`import { h } from ${spec};`, "packages/x/src/a.ts"), spec).toEqual(["test file import"]);
    }
    // Only as a directory: the bare word (a generated enum value "tests", a message) is no path.
    expect(directCalls('const kinds = ["tests", "notes"];', "packages/x/src/a.ts")).toEqual([]);
    expect(directCalls('import { DOMParser } from "@xmldom/xmldom";', "packages/lekta/src/docx/x.ts")).toEqual([]);
  });

  it("a changed byte that is not valid UTF-8 still makes the waiver stale", () => {
    const withByte = (byte: number) => Buffer.concat([bytes(TEXT), Buffer.from([byte])]);
    expect(withByte(0xff).toString("utf8")).toBe(withByte(0xfe).toString("utf8"));
    const result = violations([FILE], () => withByte(0xfe), { [FILE]: entry(["Reflect"], contentSha256(withByte(0xff))) });
    expect(result.problems).toEqual([`${FILE}: stale, the content changed (sha256)`]);
    expect(result.found).toEqual([[FILE, ["Reflect"]]]);
  });

  it("a waiver lifts every rule it lists, and nothing else", () => {
    const text = `${TEXT}const d = Object.getOwnPropertyDescriptor(o, k);\nfetch(u);\n`;
    const list = { [FILE]: entry(["Reflect", "property descriptor"], contentSha256(bytes(text))) };
    expect(directCalls(text, FILE)).toEqual(expect.arrayContaining(["Reflect", "property descriptor", "fetch"]));
    expect(violations([FILE], () => bytes(text), list)).toEqual({ found: [[FILE, ["fetch"]]], problems: [] });
  });

  it("a stale waiver beside a current one lifts nothing in either file", () => {
    const list = { [FILE]: entry(), "pkg/a/other.ts": entry(["Reflect"], contentSha256(bytes(`${TEXT}\n`))) };
    expect(run(list)).toEqual({ found: [[FILE, ["Reflect"]], ["pkg/a/other.ts", ["Reflect"]]],
      problems: ["pkg/a/other.ts: stale, the content changed (sha256)"] });
  });

  it("each file is hashed from its own bytes, even if the reader reuses one buffer", () => {
    // Same length, so a reader that writes each file into one buffer leaves only the last one in it.
    const own = new Map([[FILE, bytes("Reflect.ownKeys(o);\n")], ["pkg/a/other.ts", bytes("Reflect.has(o, kk);\n")]]);
    const shared = new Uint8Array(20);
    const reuse = (file: string) => {
      shared.set(own.get(file)!);
      return shared;
    };
    const list = { [FILE]: entry(["Reflect"], contentSha256(own.get("pkg/a/other.ts")!)) };
    expect(violations([FILE, "pkg/a/other.ts"], reuse, list)).toEqual({ found: [[FILE, ["Reflect"]], ["pkg/a/other.ts", ["Reflect"]]],
      problems: [`${FILE}: stale, the content changed (sha256)`] });
  });

  it("each file is read once, and the rules checked are the rules used", () => {
    let reads = 0;
    const changing = () => bytes(reads++ === 0 ? TEXT : `${TEXT}fetch(u);\n`);
    expect(violations([FILE], changing, { [FILE]: entry() })).toEqual({ found: [], problems: [] });
    expect(reads).toBe(1);
    let gets = 0;
    const rules = new Proxy(["Reflect"], { get: (target, key, receiver) =>
      key === "0" && gets++ > 0 ? "fetch" : Reflect.get(target, key, receiver) as unknown });
    const text = `${TEXT}fetch(u);\n`;
    const result = violations([FILE], () => bytes(text), { [FILE]: entry(rules, contentSha256(bytes(text))) });
    expect(result).toEqual({ found: [[FILE, ["fetch"]]], problems: [] });
  });

  it("a getter that would name more rules on a second read lifts nothing", () => {
    let reads = 0;
    const rules = { get rules() { reads += 1; return reads > 1 ? ["Reflect", "fetch"] : ["Reflect"]; } };
    const list = { [FILE]: Object.defineProperties({ sha256: SHA }, Object.getOwnPropertyDescriptors(rules)) };
    expect(run(list).problems).not.toEqual([]);
    expect(run(list).found.find(([file]) => file === FILE)?.[1]).toEqual(["Reflect"]);
  });
});

describe("the scan catches the ways around it", () => {
  const caught: readonly string[] = [
    'fetch("/api/v1/health")',
    "await fetch(`${origin}/api/${path}`)",
    "const f = fetch; f(url)",
    "globalThis.fetch(url)",
    'window["fet" + "ch"](url)',
    "globalThis?.[name](url)",
    'window/**/["fe"+"tch"](u)',
    'const g = globalThis; g["fe"+"tch"](u)',
    '(globalThis as any)["fe"+"tch"](u)',
    "Reflect.get(globalThis, name)(url)",
    'Reflect["get"](globalThis, n)(u)',
    'Object.getOwnPropertyDescriptor(globalThis, "fe" + "tch")!.value(u)',
    '(() => {}).constructor("return fe" + "tch")()',
    'setTimeout("fe" + "tch(\'/x\')")',
    'new Worker(URL.createObjectURL(new Blob(["self.fe" + "tch(u)"])))',
    'await import("data:text/javascript,fe%74ch(\'/ap%69/v1/health\')")',
    "\\u0066etch(\"/ap\" + \"i/v1/auth/logout\", { method: \"POST\" })",
    'navigator["send" + "Beacon"](u, d)',
    "const x = new XMLHttpRequest()",
    'import axios from "axios"; axios.get(u)',
    'import mande from "mande"',
    'const { request } = await import("node:https")',
    'import { createClient } from "@ductura/contracts"',
    'import { net } from "./net.spec"',
    'import { health } from "../e2e/net"',
    'const m = await import("../e2e/net.ts")',
    'export * from "../../dist/client.js"',
    'import { health } from "..\\\\e2e\\\\net"',
    'export * from "..\\\\..\\\\dist\\\\client.js"',
    'import { health } from "..\\\\E2E\\\\net"',
    'import { c } from "../Dist/c.js"',
    'import "./e2e"',
    "navigator.sendBeacon(u, data)",
    "new EventSource(u)",
    "new WebSocket(u)",
    'importScripts("/x.js")',
    "caches.open('c').then((c) => c.add(u))",
    'eval("fet" + "ch")(u)',
    "Function('return fetch')()",
    'f.action = "/ap" + "i/v1/auth/logout"; f.submit()',
    'new Image().src = "/ap" + "i/v1/health"',
    'window.open("/ap" + "i/v1/auth/login")',
    'el.style.backgroundImage = "url(/ap" + "i/v1/health)"',
    '<form action="/ap&#105;/v1/auth/logout" method="post">',
    '<img src="/ap&#105;/v1/health">',
    '<a ping="/ap&#x69;/v1/x" href="/">',
    'body { background: url("/api/v1/health") }',
    '<svg><script>fetch("/api/v1/health")</script></svg>',
    'location.href = "/api/v1/auth/login"',
    "const u = base + '/api' + rest",
    'const u = ["", "api", "v1"].join("/")',
    'const u = new URL("api/v1/health", base)',
  ];
  for (const text of caught) {
    it(`catches ${text}`, () => {
      expect(directCalls(text)).not.toEqual([]);
    });
  }

  it("lets plain code through", () => {
    expect(directCalls('import { createApi } from "../client/api";\nconst api = createApi();\nawait api("platform.health.get", input);')).toEqual([]);
    expect(directCalls('import { useState } from "react";\nconst prefetched = true; // nothing is fetched here')).toEqual([]);
  });

  it("allows the uqr QR encoder only by its exact name, and the package holds no network primitive (IDE-2FA-WEB-LOGIKA)", () => {
    expect(directCalls('import { encode } from "uqr";', "packages/app/src/host/account/qr.ts")).toEqual([]);
    for (const spec of ["uqr/net", "uqr-net", "@x/uqr"]) {
      expect(directCalls(`import { encode } from "${spec}";`, "packages/app/src/host/account/qr.ts"), spec).toEqual([`import ${spec}`]);
    }
    // The installed package itself (the version the lockfile pins): a pure matrix encoder.
    const entry = createRequire(join(ROOT, "packages/app/package.json")).resolve("uqr");
    const source = readFileSync(entry, "utf8");
    expect(source.length).toBeGreaterThan(1000);
    expect(source).not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|WebTransport|sendBeacon|EventSource|importScripts|RTCPeerConnection)\b/);
  });

  it("limits the HTML parser to the clipboard table reader and checks both installed packages", () => {
    const file = "packages/editor-core/src/editor/paste-tables.ts";
    const statement = 'import { parseFragment } from "parse5";';
    expect(directCalls(statement, file)).toEqual([]);
    expect(directCalls(statement, "packages/editor-core/src/editor/cell-paste.ts")).toEqual(["import parse5"]);
    expect(directCalls(statement + " fetch(url);", file)).toContain("fetch");
    for (const spec of ["parse5/parser", "parse5-extra", "entities"]) {
      expect(directCalls(`import x from "${spec}";`, file)).toContain(`import ${spec}`);
    }
    const parser = createRequire(join(ROOT, "packages/editor-core/package.json")).resolve("parse5");
    for (const entry of [parser, createRequire(parser).resolve("entities")]) {
      const dist = resolve(entry, "..");
      const scripts = readdirSync(dist, { recursive: true, encoding: "utf8" }).filter(path => path.endsWith(".js"));
      expect(scripts.length).toBeGreaterThan(1);
      for (const script of scripts) {
        expect(readFileSync(join(dist, script), "utf8"), script)
          .not.toMatch(/\b(?:fetch|XMLHttpRequest|WebSocket|WebTransport|sendBeacon|EventSource|importScripts|RTCPeerConnection)\b/);
      }
    }
  });

  it("allows only the exact, network-free installed device platform package", () => {
    const file = "packages/app/src/host/shared/platform/shortcut-platform.ts";
    const name = "@ductura/device-platform";
    expect(directCalls(`import { resolvePlatform } from "${name}";`, file)).toEqual([]);
    const other = "packages/app/src/host/editor/toolbar/toolbar-model.ts";
    for (const statement of [
      `import { resolvePlatform } from "${name}";`,
      `export { resolvePlatform } from "${name}";`,
      `export * from "${name}";`,
      `import("${name}");`,
      `require("${name}");`,
    ]) {
      expect(directCalls(statement, other), statement).toContain(`import ${name}`);
    }
    expect(directCalls(`import("${name}");`, file)).toContain("code from URL");
    for (const spec of [`${name}/internal`, `${name}-net`, "@elsewhere/device-platform"]) {
      expect(directCalls(`import { resolvePlatform } from "${spec}";`, file), spec).toEqual([`import ${spec}`]);
    }

    const entry = createRequire(join(ROOT, "packages/app/package.json")).resolve(name);
    const manifest = JSON.parse(readFileSync(join(entry, "../package.json"), "utf8")) as Record<string, unknown>;
    expect(manifest).toMatchObject({ name, exports: "./index.ts", files: ["index.ts"] });
    for (const key of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "scripts", "bin"]) {
      expect(manifest, key).not.toHaveProperty(key);
    }
    const source = readFileSync(entry, "utf8");
    expect(source).toContain("export function resolvePlatform(");
    expect(source).not.toMatch(/\b(?:import|require)\b|\bexport\s*\{[^}]*\}\s*from\b/u);
    expect(directCalls(source, entry)).toEqual([]);
  });

  it("allows tool imports only in the config files of the catalogue and packages", () => {
    expect(directCalls('import { defineConfig } from "vite";', "catalog/vite.config.ts")).toEqual([]);
    expect(directCalls('import { defineConfig } from "vite";', "catalog/src/main.tsx")).toEqual(["import vite"]);
  });
});

describe("the baseline and the SHA-256 waivers hold together", () => {
  const FILE = "pkg/b/page.ts";
  const TEXT = 'Reflect.ownKeys(o);\nfetch("/x");\n';
  const bytes = (text: string) => Buffer.from(text, "utf8");
  const current = { [FILE]: { rules: ["Reflect"], sha256: contentSha256(bytes(TEXT)) } };
  const check = (list: object, baseline: Record<string, readonly string[]>, text = TEXT) => {
    const { found, problems } = violations([FILE], () => bytes(text), list);
    return { problems, left: outsideBaseline(found, baseline) };
  };

  it("a finding passes only when the baseline names it or a current waiver lifts it", () => {
    expect(directCalls(TEXT, FILE)).toEqual(expect.arrayContaining(["Reflect", "fetch"]));
    expect(check({}, {})).toEqual({ problems: [], left: [[FILE, directCalls(TEXT, FILE)]] });
    expect(check(current, {})).toEqual({ problems: [], left: [[FILE, ["fetch"]]] });
    expect(check({}, { [FILE]: ["fetch"] })).toEqual({ problems: [], left: [[FILE, ["Reflect"]]] });
    expect(check(current, { [FILE]: ["fetch"] })).toEqual({ problems: [], left: [] });
  });

  it("a stale waiver is a problem even where the baseline names its rule", () => {
    const changed = `${TEXT}// one more line\n`;
    expect(check(current, { [FILE]: ["Reflect", "fetch"] }, changed))
      .toEqual({ problems: [`${FILE}: stale, the content changed (sha256)`], left: [] });
  });

  it("the baseline of one file covers nothing in another, and a key from the prototype is no entry", () => {
    expect(outsideBaseline([[FILE, ["fetch"]]], { "pkg/b/other.ts": ["fetch"] })).toEqual([[FILE, ["fetch"]]]);
    expect(outsideBaseline([["constructor", ["fetch"]], ["toString", ["fetch"]]], {}))
      .toEqual([["constructor", ["fetch"]], ["toString", ["fetch"]]]);
  });

  it("an unwaivable rule is still refused by the waiver list when the baseline names it", () => {
    const text = `${TEXT}import "./net.test";\n`;
    const list = { [FILE]: { rules: ["Reflect", "test file import"], sha256: contentSha256(bytes(text)) } };
    expect(check(list, { [FILE]: ["test file import", "fetch"] }, text).problems).toEqual([`${FILE}: test file import cannot be waived`]);
  });
});
