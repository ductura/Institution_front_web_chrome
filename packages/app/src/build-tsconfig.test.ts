// `next build` type-checks the app without its tests (tsconfig.build.json). What it leaves out must be tests only,
// and `pnpm typecheck` must still cover it all through tsconfig.json.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

const APP = fileURLToPath(new URL("..", import.meta.url));

function filesOf(name: string): string[] {
  const { config, error } = ts.readConfigFile(`${APP}${name}`, ts.sys.readFile);
  expect(error).toBeUndefined();
  const parsed = ts.parseJsonConfigFileContent(config, ts.sys, APP, undefined, `${APP}${name}`);
  expect(parsed.errors).toEqual([]);
  return parsed.fileNames.map((file) => relative(APP, file));
}

const KINDS = [/^src\/.*\.test\.ts$/, /^src\/.*\.test\.tsx$/, /^e2e\//, /^test-fakes\//];

describe("types checked by the build", () => {
  const all = filesOf("tsconfig.json");
  const build = new Set(filesOf("tsconfig.build.json"));
  const left = all.filter((file) => !build.has(file));

  it("leaves out tests and nothing else", () => {
    expect(left.filter((file) => !KINDS.some((kind) => kind.test(file)))).toEqual([]);
    expect([...build].filter((file) => !all.includes(file))).toEqual([]);
  });

  it("leaves every kind of test to `pnpm typecheck`, which reads tsconfig.json", () => {
    for (const kind of KINDS) expect(left.some((file) => kind.test(file)), String(kind)).toBe(true);
    const { scripts } = JSON.parse(readFileSync(`${APP}package.json`, "utf8")) as { scripts: Record<string, string> };
    expect(scripts.typecheck).toMatch(/^tsc\b/);
    expect(scripts.typecheck).not.toContain("tsconfig.build");
  });

  it("is what `next build` reads, with type errors still failing it", () => {
    expect(nextConfig.typescript).toEqual({ tsconfigPath: "tsconfig.build.json" });
  });
});
