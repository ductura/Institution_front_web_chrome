import {execFileSync} from "node:child_process";
import {existsSync, readFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";

const root=fileURLToPath(new URL("../../",import.meta.url));
const sha=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
const target=resolve(root,"dist/web124");
const read=name=>JSON.parse(readFileSync(resolve(target,name),"utf8"));
const run=(file,...args)=>execFileSync(process.execPath,["scripts/design-studio/"+file,...args],{
  cwd:root,env:{...process.env, WEB_SHA:sha},stdio:"inherit"
});
run("pilot124.mjs",target);
run("build.mjs","--out",target);
const index=read("version.json");
const full=read("full.json");
assert.equal(index.sha,sha);
assert.equal(full.revision,sha);
assert.ok(Array.isArray(full.routes)&&new Set(full.routes).size>=156);
assert.ok(full.routes.includes("/student/moji-zadaci"));
assert.ok(Array.isArray(full.fullStates)&&full.fullStates.includes("full"));
for(const name of ["index.html","view.html","pilot.js"])assert.ok(existsSync(resolve(target,name)),name);
writeFileSync(resolve(target,"version.json"),JSON.stringify({...index,routes:full.routes,fullStates:full.fullStates})+"\n");
console.log("Studio",sha,full.routes.length,"routes");
