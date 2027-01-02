// CI-SISTEM-DIJELOVI-WEB (Daniel 22. 12.): the system pass runs as four jobs at once
// (the matrix `shard` of .github/workflows/sistem.yml), each on its own runner with its
// own database and stack. This is the one list of which spec file runs in which part;
// playwright.sistem.config.ts reads it through SISTEM_DIO ("1/4"). Without SISTEM_DIO, or
// with "1/1", every file runs, as locally.
//
// A list and not Playwright's --shard, because the files are not free to move:
//   - zlatni-put-2-mentor reads the submission that zlatni-put-1-student made (INT-04 after
//     INT-03, on the same database), so both are in one part; Playwright runs the files of
//     a part by name, which keeps their order.
//   - vs-run.json (e2e/vs-run) reports five scenarios from one Playwright report: VS-1,
//     INT-03, INT-04, INT-05 and INT-13, so their files are in one part.
//   - perf-budzet and the step "Proračun brzine" are in one part.
// Every other file makes its own data or only needs the seed, which each part has.
//
// The parts are balanced by the measured time of the files (seconds, run 52868241105,
// 31. 12.); the numbers are in e2e/sistem/README.md. A new file has to be added here:
// partFiles() refuses to run any part, and test/unit/sistem-dijelovi.test.js fails,
// while a file is in no part or in two.
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SUFFIX = ".sistem.ts";
const SPEC_DIR = fileURLToPath(new URL("../../e2e/sistem/", import.meta.url));

/** @type {Readonly<Record<string, readonly string[]>>} */
export const PARTS = {
  "1/4": ["editor-val1", "vs1-prijava-spremi-osvjezi", "zlatni-put-1-student", "zlatni-put-2-mentor", "zlatni-put-3-ustanova"],
  "2/4": ["citiranje-bibliografija", "naslovi-navigacija", "mreza-kaos", "predaja-nakon-roka", "reprodukcija-sukob"],
  "3/4": ["perf-budzet", "predaja-izvoz-revizije", "predaja-ponovno-citanje", "reprodukcija-prijedlog-vracanje", "tablice-slike-formule", "zz-moji-zadaci"],
  "4/4": ["dorada", "dvije-kartice-odjava", "k4-puni-tok", "navigacija-odredista", "ocjena-rubrika", "povlacenje-nova-predaja", "predaja-prekid", "prijedlozi-rokova"],
};

/** The spec files of the system pass on disk, without the suffix. */
export function specNames(dir = SPEC_DIR) {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file.endsWith(SUFFIX))
    .map((file) => file.slice(0, -SUFFIX.length))
    .sort();
}

/**
 * What is wrong with the split: a file in no part, in two parts, or listed but not on disk.
 * @param {readonly string[]} names
 * @param {Readonly<Record<string, readonly string[]>>} parts
 * @returns {string[]}
 */
export function splitProblems(names, parts = PARTS) {
  const listed = Object.values(parts).flat();
  return [
    ...names.filter((name) => !listed.includes(name)).map((name) => `${name}${SUFFIX} is in no part`),
    ...[...new Set(listed.filter((name, i) => listed.indexOf(name) !== i))].map((name) => `${name}${SUFFIX} is in more than one part`),
    ...listed.filter((name) => !names.includes(name)).map((name) => `${name}${SUFFIX} is listed but does not exist`),
    ...Object.entries(parts).filter(([, files]) => files.length === 0).map(([part]) => `part ${part} has no file`),
  ];
}

/**
 * The spec files of one part (Playwright `testMatch`); undefined, "" and "1/1" mean every file.
 * An unknown part or a wrong split throws, so a job can never pass with fewer tests.
 * @param {string | undefined} part
 * @returns {string | string[]}
 */
export function partFiles(part, names = specNames(), parts = PARTS) {
  if (part === undefined || part === "" || part === "1/1") return `**/*${SUFFIX}`;
  const files = Object.hasOwn(parts, part) ? parts[part] : undefined;
  if (files === undefined) throw new Error(`SISTEM_DIO is "${part}", expected one of ${Object.keys(parts).join(", ")} or 1/1`);
  const problems = splitProblems(names, parts);
  if (problems.length > 0) throw new Error(`scripts/ci/sistem-dijelovi.mjs: ${problems.join("; ")}`);
  return files.map((name) => `**/${name}${SUFFIX}`);
}
