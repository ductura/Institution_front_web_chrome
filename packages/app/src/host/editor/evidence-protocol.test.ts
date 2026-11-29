// SKP-8 (evidencija-426-me-401): the tab's one commit protocol state and its build flag.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { startingCommitProtocol } from "./evidence-protocol";

const ROOT = resolve(import.meta.dirname, "../../../../..");
const HERE = "packages/app/src/host/editor/evidence-protocol.ts";

/** Every non-test TypeScript source under `dir`, as a path from the repository root. */
function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    if (name === "node_modules" || name === ".next") continue;
    const path = join(ROOT, dir, name);
    if (statSync(path).isDirectory()) out.push(...sources(relative(ROOT, path)));
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(relative(ROOT, path));
  }
  return out;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("SKP-8: the protocol a tab starts on", () => {
  it.each([
    [undefined, "1"],
    ["", "1"],
    ["0", "1"],
    ["true", "1"],
    [" 1", "1"],
    ["1 ", "1"],
    ["2", "1"],
    ["1", "2"],
  ])("flag %j starts on %s", (flag, expected) => {
    expect(startingCommitProtocol(flag)).toBe(expected);
  });

  it("without the build flag the tab state is on 1 and probes nothing", async () => {
    vi.stubEnv("NEXT_PUBLIC_DUCTUS_ASYNC_COMMIT_PROTOCOL", "");
    const { tabCommitProtocol } = await import("./evidence-protocol");
    expect(tabCommitProtocol).toEqual({ version: "1", agreed: false, probe: null });
  });

  it("with the build flag the tab state probes 2, as before", async () => {
    vi.stubEnv("NEXT_PUBLIC_DUCTUS_ASYNC_COMMIT_PROTOCOL", "1");
    const { tabCommitProtocol } = await import("./evidence-protocol");
    expect(tabCommitProtocol).toEqual({ version: "2", agreed: false, probe: null });
  });
});

describe("SKP-8: one state per tab", () => {
  const files = [...sources("packages/app/src"), ...sources("src/client"), ...sources("src/components")];

  it("only this module makes the tab's commit protocol state", () => {
    const makers = files.filter((file) => /\bcreateCommitProtocol\s*\(/.test(readFileSync(join(ROOT, file), "utf8")));
    // evidence-ingest.ts defines it (and uses it as the default of a caller without a tab, the editor-core test kit).
    expect(makers.sort()).toEqual([HERE, "src/client/evidence-ingest.ts"].sort());
  });

  it.each([
    "src/client/evidence-session-deps.ts",
    "packages/app/src/host/editor/sheet/SheetPage.tsx",
    "packages/app/src/host/slides/sync/use-slides-session.ts",
  ])("%s takes the shared state", (file) => {
    const text = readFileSync(join(ROOT, file), "utf8");
    expect(text).toMatch(/import \{ tabCommitProtocol \} from "[./]+(?:packages\/app\/src\/host\/)?(?:editor\/)?evidence-protocol(?:\.ts)?";/);
    expect(text).toMatch(/createEvidenceTransport\([^)]*tabCommitProtocol/);
  });
});
