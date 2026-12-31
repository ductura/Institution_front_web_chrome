#!/usr/bin/env node
// pnpm cuvari: every guard test of popis.mjs, all groups at once.
import { fileURLToPath } from "node:url";

import { expand, runAll, tasksFor } from "./lib.mjs";
import { CUVARI } from "./popis.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
process.exit((await runAll(root, tasksFor(expand(root, CUVARI)), "cuvari")) ? 0 : 1);
