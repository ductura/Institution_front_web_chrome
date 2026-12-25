import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CONTEXT_REMIND_AT,
  LARGE_DOC_BYTES,
  LARGE_FILE_BYTES,
  OUTLINE_LIMIT,
  lastContext,
  readRefusal,
} from "../../scripts/agent-hook.mjs";

const script = fileURLToPath(new URL("../../scripts/agent-hook.mjs", import.meta.url));
const settings = JSON.parse(fs.readFileSync(new URL("../../.claude/settings.json", import.meta.url), "utf8"));

const usage = (tokens, extra = {}) =>
  JSON.stringify({ type: "assistant", message: { usage: { input_tokens: 10, cache_read_input_tokens: tokens - 10 } }, ...extra });

function project(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent hook "));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (name, text) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    return file;
  };
  return { root, write };
}

const run = (mode, root, input) =>
  spawnSync(process.execPath, [script, mode], {
    input,
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
  });

test("a whole large document is turned down with its headings", (t) => {
  const { root, write } = project(t);
  const file = write("docs/a.md", `# One\n\`\`\`\n# code\n\`\`\`\n## Two\n${"x".repeat(LARGE_DOC_BYTES)}`);
  const reason = readRefusal(root, { file_path: file });
  assert.match(reason, /1: # One\n5: ## Two$/);
  assert.doesNotMatch(reason, /# code/);
  assert.equal(readRefusal(root, { file_path: file, offset: 5, limit: 20 }), null);
  assert.equal(readRefusal(root, { file_path: write("b.md", "x".repeat(LARGE_DOC_BYTES)) }), null);
});

test("a long list of headings is cut", (t) => {
  const { root, write } = project(t);
  const file = write("a.md", `# Title of a section\n`.repeat(1000));
  const lines = readRefusal(root, { file_path: file }).split("\n");
  assert.equal(lines.length, OUTLINE_LIMIT + 2);
  assert.match(lines.at(-1), /^\+920 more headings/);
});

test("other files have a higher limit, pictures have none", (t) => {
  const { root, write } = project(t);
  const big = "x".repeat(LARGE_FILE_BYTES + 1);
  assert.match(readRefusal(root, { file_path: write("a.ts", big) }), /offset and limit/);
  assert.equal(readRefusal(root, { file_path: write("b.ts", big.slice(1)) }), null);
  assert.equal(readRefusal(root, { file_path: write("c.PNG", big) }), null);
});

test("generated files are turned down even with a range", (t) => {
  const { root, write } = project(t);
  for (const name of ["pnpm-lock.yaml", "packages/app/.next/a.js", "tsconfig.tsbuildinfo"]) {
    assert.match(readRefusal(root, { file_path: write(name, "x"), limit: 5 }), /generated/);
  }
});

test("files outside the project and protected files are left to the permission rules", (t) => {
  const { root, write } = project(t);
  const other = project(t);
  const big = "x".repeat(LARGE_FILE_BYTES + 1);
  assert.equal(readRefusal(root, { file_path: other.write("a.md", big) }), null);
  assert.equal(readRefusal(root, { file_path: write("secrets/a.md", big) }), null);
  assert.equal(readRefusal(root, { file_path: write(".env.local", big) }), null);
  assert.equal(readRefusal(root, {}), null);
});

test("the context is the last call of the main session", () => {
  assert.equal(lastContext([usage(9_000), usage(160_000), usage(5_000, { isSidechain: true }), '{"type":"user"}'].join("\n")), 160_000);
  assert.equal(lastContext([usage(160_000), '{"type":"system","subtype":"compact_boundary"}'].join("\n")), 0);
  assert.equal(lastContext(`cut "usage"}\n`), 0);
  // A message that only mentions the marker is not a compaction.
  assert.equal(lastContext([usage(160_000), '{"type":"user","message":"\\"compact_boundary\\""}'].join("\n")), 160_000);
});

test("the hook answers in the form Claude Code reads", (t) => {
  const { root, write } = project(t);
  const read = run("read", root, JSON.stringify({ tool_input: { file_path: write("a.md", "x".repeat(20_000)) } }));
  assert.equal(JSON.parse(read.stdout).hookSpecificOutput.permissionDecision, "deny");
  const transcript = (tokens) => JSON.stringify({ transcript_path: write("t.jsonl", usage(tokens)) });
  const budget = run("budget", root, transcript(CONTEXT_REMIND_AT));
  assert.match(JSON.parse(budget.stdout).hookSpecificOutput.additionalContext, /150k tokens/);
  assert.equal(run("budget", root, transcript(CONTEXT_REMIND_AT - 1)).stdout, "");
});

test("a broken input never stops the work", (t) => {
  const { root } = project(t);
  for (const [mode, input] of [
    ["read", "not json"],
    ["read", '{"tool_input":{"file_path":"missing.md"}}'],
    ["budget", "{}"],
    ["other", "{}"],
  ]) {
    const result = run(mode, root, input);
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""]);
  }
});

test("the settings run this script", () => {
  const command = (mode) => ({ type: "command", command: "node", args: ["${CLAUDE_PROJECT_DIR}/scripts/agent-hook.mjs", mode], timeout: 10 });
  assert.deepEqual(settings.hooks.PreToolUse, [{ matcher: "Read", hooks: [command("read")] }]);
  assert.deepEqual(settings.hooks.UserPromptSubmit, [{ hooks: [command("budget")] }]);
});
