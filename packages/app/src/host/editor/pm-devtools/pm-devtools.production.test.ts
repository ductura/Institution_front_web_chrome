import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// ED-PM-DEVTOOLS: the inspector is a development tool. The host loads it with a dynamic import inside the production
// check; this runs the host through Next's own compiler as a production build does (NODE_ENV replaced, dead code
// removed) and proves that the import is gone, and that a development build keeps it.
const here = import.meta.dirname;
const swc = createRequire(join(here, "../../../../package.json"))("next/dist/build/swc") as {
  loadBindings(): Promise<unknown>;
  transform(code: string, options: object): Promise<{ code: string }>;
};

async function compile(env: "production" | "development"): Promise<string> {
  const source = readFileSync(join(here, "PmDevToolsHost.tsx"), "utf8");
  await swc.loadBindings();
  const out = await swc.transform(source, {
    filename: "PmDevToolsHost.tsx",
    jsc: {
      parser: { syntax: "typescript", tsx: true },
      target: "es2022",
      transform: {
        react: { runtime: "automatic" },
        optimizer: { globals: { vars: { "process.env.NODE_ENV": JSON.stringify(env), "process.env.NEXT_PUBLIC_DUCTUS_PM_DEVTOOLS": '"1"' } } },
      },
      minify: { compress: { dead_code: true, evaluate: true, conditionals: true }, mangle: false },
    },
    minify: true,
    module: { type: "es6" },
  });
  return out.code;
}

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...sources(p));
    else if (/\.tsx?$/.test(e.name) && !/\.(test|d)\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

describe("the ProseMirror inspector is not in a production build", () => {
  it("production: no import of the inspector, even with the flag on", async () => {
    const code = await compile("production");
    expect(code).not.toMatch(/import\(/);
    expect(code).not.toMatch(/prosemirror-dev-tools|applyDevTools/);
  });

  it("development with the flag: the inspector is loaded", async () => {
    const code = await compile("development");
    expect(code).toMatch(/import\(["']prosemirror-dev-tools["']\)/);
    expect(code).toMatch(/applyDevTools/);
  });

  it("only the host names the package, and only through a dynamic import", () => {
    const appSrc = join(here, "../../..");
    const named = sources(appSrc).filter((f) => /prosemirror-dev-tools/.test(readFileSync(f, "utf8")));
    expect(named).toEqual([join(here, "PmDevToolsHost.tsx")]);
    expect(readFileSync(named[0]!, "utf8")).not.toMatch(/^import .*["']prosemirror-dev-tools["']/m);
  });

  it("is a development dependency of the app only, never a runtime one", () => {
    const pkg = JSON.parse(readFileSync(join(here, "../../../../package.json"), "utf8")) as Record<string, Record<string, string> | undefined>;
    expect(pkg.devDependencies?.["prosemirror-dev-tools"]).toBeDefined();
    expect(pkg.dependencies?.["prosemirror-dev-tools"]).toBeUndefined();
  });

  it("the host is mounted once, with the work's own editor session", () => {
    const source = readFileSync(join(here, "../save-status/EditorSessionControls.tsx"), "utf8");
    expect(source.match(/<PmDevToolsHost \/>/g)).toHaveLength(1);
  });
});
