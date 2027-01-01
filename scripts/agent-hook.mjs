#!/usr/bin/env node
// Claude Code hooks that keep sessions small (.claude/settings.json):
//   read    PreToolUse on Read: turns down reading a whole large file and says
//           how to read only the part that is needed.
//   budget  UserPromptSubmit: reminds a session with a large context to hand over.
// This saves tokens; it is not a security boundary. Anything unexpected ends
// with exit 0 and no output, so a broken hook never stops the work.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const LARGE_DOC_BYTES = 16_000;
export const LARGE_FILE_BYTES = 64_000;
export const OUTLINE_LIMIT = 80;
// The reminder comes at 300k tokens: finish the task, compact and go on with related work.
export const CONTEXT_REMIND_AT = 300_000;
const TAIL_BYTES = 2_000_000;

const VISUAL = /\.(png|jpe?g|gif|webp|bmp|pdf)$/i;
const GENERATED = /(^|\/)(pnpm-lock\.yaml$|\.next\/)|\.tsbuildinfo$/;
// Never opened here; the permission rules decide about these.
const PROTECTED = /(^|\/)(secrets\/|\.env[^/]*$)|\.age$/i;

// Path of the file under the project, following links; null when it is outside.
export function insideProject(root, file) {
  const relative = path.relative(fs.realpathSync(root), fs.realpathSync(path.resolve(root, file)));
  if (!relative || relative.split(path.sep)[0] === ".." || path.isAbsolute(relative)) return null;
  return relative.split(path.sep).join("/");
}

// Markdown headings with their line numbers, skipping fenced code.
export function outline(text) {
  const headings = [];
  let fenced = false;
  text.split(/\r?\n/).forEach((line, index) => {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    else if (!fenced && /^#{1,3} /.test(line)) headings.push(`${index + 1}: ${line.trim()}`);
  });
  return headings;
}

// The reason a Read is turned down, or null when it may go on.
export function readRefusal(root, input) {
  if (!input?.file_path) return null;
  const file = insideProject(root, input.file_path);
  if (!file || PROTECTED.test(file)) return null;
  const name = path.posix.basename(file);
  if (GENERATED.test(file)) return `${name} is generated. Use Grep for the entry you need.`;
  if (input.offset !== undefined || input.limit !== undefined || VISUAL.test(file)) return null;

  const full = path.join(root, file);
  const stat = fs.statSync(full);
  const isDoc = /\.md$/i.test(file);
  if (!stat.isFile() || stat.size <= (isDoc ? LARGE_DOC_BYTES : LARGE_FILE_BYTES)) return null;
  const size = `${name} is ${Math.round(stat.size / 1000)} KB.`;
  if (!isDoc)
    return `${size} Use Grep to find the lines you need, then Read with offset and limit.`;

  const headings = outline(fs.readFileSync(full, "utf8"));
  if (headings.length === 0)
    return `${size} It has no headings. Use Grep, then Read with offset and limit.`;
  const rest = headings.length - OUTLINE_LIMIT;
  return [
    `${size} Read only the section you need, with offset and limit. Headings (line: title):`,
    ...headings.slice(0, OUTLINE_LIMIT),
    ...(rest > 0 ? [`+${rest} more headings; use Grep "^#{1,3} " for the rest.`] : []),
  ].join("\n");
}

// Context size of the last model call in a transcript. 0 when there is none,
// or when the session was compacted after it (the old size no longer applies).
export function lastContext(transcript) {
  for (const line of transcript.split("\n").reverse()) {
    if (!/"usage"|"compact_boundary"|"isCompactSummary"/.test(line)) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue; // The first line of the tail is usually cut.
    }
    if (entry.isSidechain) continue;
    if (entry.subtype === "compact_boundary" || entry.isCompactSummary === true) return 0;
    const usage = entry.type === "assistant" ? entry.message?.usage : undefined;
    const total =
      (usage?.input_tokens ?? 0) +
      (usage?.cache_read_input_tokens ?? 0) +
      (usage?.cache_creation_input_tokens ?? 0);
    if (total > 0) return total;
  }
  return 0;
}

function readTail(file) {
  const fd = fs.openSync(file, "r");
  try {
    const { size } = fs.fstatSync(fd);
    const length = Math.min(size, TAIL_BYTES);
    const buffer = Buffer.alloc(length);
    const read = fs.readSync(fd, buffer, 0, length, size - length);
    return buffer.toString("utf8", 0, read);
  } finally {
    fs.closeSync(fd);
  }
}

export function contextReminder(tokens) {
  if (tokens < CONTEXT_REMIND_AT) return null;
  return (
    `This session holds about ${Math.round(tokens / 1000)}k tokens and every further call pays for them again. ` +
    "Finish the current task, then compact the conversation, say what must be kept, and continue related work here " +
    "(ductura/.github docs/pravila/CLAUDE.md §12). A new session is only for another area, repeated mistakes " +
    "after compacting, an independent review or a long pause. " +
    "Do not drop unfinished work because of this."
  );
}

export function runHook(mode, event, root) {
  if (mode === "read") {
    const reason = readRefusal(root, event.tool_input);
    return (
      reason && {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      }
    );
  }
  if (mode === "budget") {
    const text = contextReminder(lastContext(readTail(event.transcript_path)));
    return text && { hookEventName: "UserPromptSubmit", additionalContext: text };
  }
  return null;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const event = JSON.parse(fs.readFileSync(0, "utf8"));
    const output = runHook(process.argv[2], event, process.env.CLAUDE_PROJECT_DIR ?? event.cwd);
    if (output) process.stdout.write(JSON.stringify({ hookSpecificOutput: output }));
  } catch {
    // Fail open, see the top of the file.
  }
}
