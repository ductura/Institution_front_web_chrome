#!/usr/bin/env node
// pnpm cuvari: every guard test of popis.mjs, all groups at once. A passing group
// prints one line; a failing one prints its whole output.
import { spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { expand, groups, vitestBin } from "./lib.mjs";
import { CUVARI } from "./popis.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const started = Date.now();
const seconds = (since) => ((Date.now() - since) / 1000).toFixed(1);

const run = ([dir, files]) =>
  new Promise((resolve) => {
    const since = Date.now();
    // The groups share the machine, so a slow test is not a failing one.
    const args = dir === "." ? ["--test", ...files] : [vitestBin(root, dir), "run", "--testTimeout=60000", ...files];
    const child = spawn(process.execPath, args, { cwd: join(root, dir) });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    const done = (code) => {
      const name = dir === "." ? "node --test" : dir;
      if (code !== 0) console.log(output);
      console.log(`${code === 0 ? "ok  " : "FAIL"} ${name}: ${files.length} files, ${seconds(since)} s`);
      resolve(code === 0);
    };
    child.on("error", (error) => {
      output += error.message;
      done(1);
    });
    child.on("close", done);
  });

const all = [...groups(expand(root, CUVARI))];
const results = await Promise.all(all.map(run));
console.log(`cuvari: ${results.filter(Boolean).length} of ${all.length} groups passed, ${seconds(started)} s`);
process.exit(results.every(Boolean) ? 0 : 1);
