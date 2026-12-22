"use strict";

// Build-time loader for the modules that import the two contract JSON files (next.config.ts, turbopack.rules).
// Turbopack parses an import with { type: "json" } as JSON whatever a rule says, so contract-data.cjs could not give it a
// module. The sources keep the attribute (Node and Playwright need it); the build sees spaces in its place, so every
// line and column stays the same.
const CONTRACT_IMPORT = /((?:migration-contracts\.generated|@ductura\/contracts\/openapi\/v1)\.json["'])(\s+with\s*\{\s*type:\s*["']json["']\s*\})/g;

module.exports = function contractImport(source) {
  return source.replace(CONTRACT_IMPORT, (_all, path, attribute) => path + attribute.replace(/[^\r\n]/g, " "));
};
