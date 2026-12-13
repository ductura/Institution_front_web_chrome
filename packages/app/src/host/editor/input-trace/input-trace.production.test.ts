import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// WEB-TRAG-DEV: the trace is a development tool. The host loads it with a dynamic import inside the production
// check; this runs the host through Next's own compiler as a production build does (NODE_ENV replaced, dead code
// removed) and proves that the import of the trace is gone, and that a development build keeps it.
const here = import.meta.dirname;
const swc = createRequire(join(here, "../../../../package.json"))("next/dist/build/swc") as {
  loadBindings(): Promise<unknown>;
  transform(code: string, options: object): Promise<{ code: string }>;
};

async function compile(env: "production" | "development"): Promise<string> {
  const source = readFileSync(join(here, "InputTraceHost.tsx"), "utf8");
  await swc.loadBindings();
  const out = await swc.transform(source, {
    filename: "InputTraceHost.tsx",
    jsc: {
      parser: { syntax: "typescript", tsx: true },
      target: "es2022",
      transform: {
        react: { runtime: "automatic" },
        optimizer: { globals: { vars: { "process.env.NODE_ENV": JSON.stringify(env), "process.env.NEXT_PUBLIC_DUCTUS_INPUT_TRACE": '"1"' } } },
      },
      minify: { compress: { dead_code: true, evaluate: true, conditionals: true }, mangle: false },
    },
    minify: true,
    module: { type: "es6" },
  });
  return out.code;
}

describe("input trace is not in a production build", () => {
  it("production: no import of the trace, even with the flag on", async () => {
    const code = await compile("production");
    expect(code).not.toMatch(/import\(/);
    expect(code).not.toMatch(/\.\/model|messages\.hr|trag|createInputTrace/);
  });

  it("development with the flag: the trace is loaded", async () => {
    const code = await compile("development");
    expect(code).toMatch(/import\(["']\.\/model["']\)/);
    expect(code).toMatch(/trag/);
  });

  it("nothing else imports the trace statically, and nothing in it reaches a network or a store", () => {
    const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|localStorage|sessionStorage|indexedDB|["'`]\/?api\/|@\/client|as unknown as/;
    for (const f of readdirSync(here).filter((n) => /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n))) {
      expect({ f, hit: FORBIDDEN.test(readFileSync(join(here, f), "utf8")) }).toEqual({ f, hit: false });
    }
    const host = readFileSync(join(here, "InputTraceHost.tsx"), "utf8");
    expect(host).not.toMatch(/^import .*["']\.\/(model|messages\.hr)["']/m);
    const editorDir = join(here, "..");
    const importers: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) walk(join(dir, e.name));
        else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && /input-trace\/(model|messages\.hr)/.test(readFileSync(join(dir, e.name), "utf8"))) importers.push(join(dir, e.name));
      }
    };
    walk(editorDir);
    expect(importers).toEqual([]);
  });

  it("the host is mounted once, with the work's own editor session", () => {
    const source = readFileSync(join(here, "../save-status/EditorSessionControls.tsx"), "utf8");
    expect(source.match(/<InputTraceHost \/>/g)).toHaveLength(1);
  });
});
