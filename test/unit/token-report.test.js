import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { report, summarizeTranscript } from "../../scripts/token-report.mjs";

const script = fileURLToPath(new URL("../../scripts/token-report.mjs", import.meta.url));

const call = (id, tokens, content = []) =>
  JSON.stringify({ type: "assistant", message: { id, usage: { input_tokens: 0, cache_read_input_tokens: tokens }, content } });
const result = (id, text) =>
  JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, content: [{ type: "text", text }] }] } });
const lines = [
  call("m1", 100, [{ type: "tool_use", id: "t1", name: "Read" }]),
  call("m1", 100),
  result("t1", "private text"),
  "cut line",
  call("m2", 300),
  call("m3", 200),
];

function home(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "token-report-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("a call logged twice counts once", () => {
  assert.deepEqual(summarizeTranscript(lines, 150), {
    calls: 3,
    input: 600,
    baseline: 300,
    overBudget: 200,
    first: 100,
    max: 300,
    tools: { Read: { calls: 1, chars: 12 } },
  });
});

test("the report covers recent sessions of the project, subagents too", (t) => {
  const root = home(t);
  const write = (name) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, lines.join("\n"));
    return file;
  };
  write("D--Ductura-web/a.jsonl");
  write("D--Ductus/s/subagents/b.jsonl");
  write("D--other/c.jsonl");
  fs.utimesSync(write("D--Ductura-web/old.jsonl"), 1, 1);
  const { totals, sessions } = report(root, { days: 10, budget: 150 });
  assert.deepEqual(totals, { sessions: 2, calls: 6, input: 1200, baseline: 600, overBudget: 400 });
  assert.deepEqual(sessions.map((s) => [s.session, s.subagent]).sort(), [["a", false], ["b", true]]);
});

test("the command prints numbers only and says when there is nothing to read", (t) => {
  const dir = home(t);
  const run = (...args) =>
    spawnSync(process.execPath, [script, ...args], { encoding: "utf8", env: { ...process.env, HOME: dir, USERPROFILE: dir } });
  const missing = run();
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /^token-report: no Claude Code sessions/);

  const project = path.join(dir, ".claude", "projects", "ductura");
  fs.mkdirSync(project, { recursive: true });
  fs.writeFileSync(path.join(project, "a.jsonl"), lines.join("\n"));
  const done = run();
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /1 transcripts, 3 model calls/);
  assert.doesNotMatch(done.stdout, /private text/);
  assert.equal(run("--days", "x").status, 1);
});
