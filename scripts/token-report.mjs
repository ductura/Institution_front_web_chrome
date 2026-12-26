#!/usr/bin/env node
// Where the input tokens of the Ductura Claude Code sessions on this computer
// go, read from the local session transcripts (~/.claude/projects). It covers
// every repository of the project, writes nothing and prints numbers only,
// never the text of a session.
// Usage: node scripts/token-report.mjs [--days 10] [--budget 150000] [--json]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const contextOf = (usage) =>
  (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);

const resultChars = (content) => {
  if (typeof content === "string") return content.length;
  if (!Array.isArray(content)) return 0;
  return content.reduce((sum, block) => sum + (block.type === "text" ? (block.text?.length ?? 0) : 0), 0);
};

// One transcript: the context of each model call and the size of tool results.
// A message is logged once per content block with the same usage, so calls are
// counted by message id.
export function summarizeTranscript(lines, budget) {
  const seen = new Set();
  const names = new Map();
  const tools = {};
  const contexts = [];
  for (const line of lines) {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const message = entry?.message;
    if (!message) continue;
    if (entry.type === "assistant" && message.usage && !seen.has(message.id)) {
      seen.add(message.id);
      contexts.push(contextOf(message.usage));
    }
    if (!Array.isArray(message.content)) continue;
    for (const block of message.content) {
      if (block.type === "tool_use") names.set(block.id, block.name);
      if (block.type !== "tool_result") continue;
      const tool = (tools[names.get(block.tool_use_id) ?? "unknown"] ??= { calls: 0, chars: 0 });
      tool.calls += 1;
      tool.chars += resultChars(block.content);
    }
  }
  return {
    calls: contexts.length,
    input: contexts.reduce((sum, context) => sum + context, 0),
    baseline: (contexts[0] ?? 0) * contexts.length,
    overBudget: contexts.reduce((sum, context) => sum + Math.max(0, context - budget), 0),
    first: contexts[0] ?? 0,
    max: contexts.reduce((max, context) => Math.max(max, context), 0),
    tools,
  };
}

export function report(root, { days, budget, now = Date.now() }) {
  const sessions = [];
  const tools = {};
  const projects = fs.readdirSync(root).filter((name) => /duct(us|ura)/i.test(name));
  for (const project of projects) {
    for (const name of fs.readdirSync(path.join(root, project), { recursive: true })) {
      const file = path.join(root, project, name);
      if (!name.endsWith(".jsonl") || fs.statSync(file).mtimeMs < now - days * 86_400_000) continue;
      const { tools: used, ...summary } = summarizeTranscript(fs.readFileSync(file, "utf8").split("\n"), budget);
      if (summary.calls < 3) continue;
      for (const [tool, { calls, chars }] of Object.entries(used)) {
        const total = (tools[tool] ??= { calls: 0, chars: 0 });
        total.calls += calls;
        total.chars += chars;
      }
      sessions.push({ session: path.basename(name, ".jsonl").slice(0, 14), subagent: name.includes("subagents"), ...summary });
    }
  }
  sessions.sort((a, b) => b.input - a.input);
  const sum = (key) => sessions.reduce((total, session) => total + session[key], 0);
  const totals = { sessions: sessions.length };
  for (const key of ["calls", "input", "baseline", "overBudget"]) totals[key] = sum(key);
  return { days, budget, totals, sessions, tools };
}

function print({ days, budget, totals, sessions, tools }) {
  const millions = (n) => `${(n / 1e6).toFixed(1)}M`;
  const share = (n) => `${millions(n)} (${totals.input ? Math.round((100 * n) / totals.input) : 0}%)`;
  console.log(`Last ${days} days: ${totals.sessions} transcripts, ${totals.calls} model calls, ${millions(totals.input)} input tokens`);
  console.log(`  starting context repeated on every call: ${share(totals.baseline)}`);
  console.log(`  context above ${budget / 1000}k per call: ${share(totals.overBudget)}`);
  const inMillions = ({ input, baseline, overBudget, ...session }) => ({
    ...session,
    input: millions(input),
    baseline: millions(baseline),
    overBudget: millions(overBudget),
  });
  console.table(sessions.slice(0, 12).map(inMillions));
  console.table(
    Object.entries(tools)
      .sort((a, b) => b[1].chars - a[1].chars)
      .slice(0, 10)
      .map(([tool, { calls, chars }]) => ({ tool, calls, resultKChars: Math.round(chars / 1000) })),
  );
}

function main() {
  const { values } = parseArgs({
    options: {
      days: { type: "string", default: "10" },
      budget: { type: "string", default: "150000" },
      json: { type: "boolean", default: false },
    },
  });
  const [days, budget] = [Number(values.days), Number(values.budget)];
  if (!(days > 0 && budget > 0)) throw new Error("--days and --budget must be positive numbers");
  const root = path.join(os.homedir(), ".claude", "projects");
  if (!fs.existsSync(root)) throw new Error(`no Claude Code sessions on this computer (${root} does not exist)`);
  const result = report(root, { days, budget });
  if (values.json) console.log(JSON.stringify(result, null, 2));
  else print(result);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`token-report: ${error.message}`);
    process.exitCode = 1;
  }
}
