import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// Vercel deploys a pushed branch only when git.deploymentEnabled allows it. The project
// ductura-staging must deploy every push to main, and no preview branch (STG-AUTO-DEPLOY-MAIN).
type VercelGit = { git?: { deploymentEnabled?: Record<string, boolean> } };

const vercel = JSON.parse(readFileSync(join(import.meta.dirname, "../vercel.json"), "utf8")) as VercelGit;

describe("vercel.json git.deploymentEnabled (STG-AUTO-DEPLOY-MAIN)", () => {
  it("deploys pushes to main and to no other branch", () => {
    const enabled = vercel.git?.deploymentEnabled;
    expect(enabled?.["main"]).toBe(true);
    expect(enabled?.["**"]).toBe(false);
    expect(enabled).toEqual({ "**": false, main: true });
  });
});
