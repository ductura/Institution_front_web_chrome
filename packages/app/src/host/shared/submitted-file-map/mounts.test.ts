import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, it } from "vitest";

const APP = join(import.meta.dirname, "../../../..");

it("R-94: only the student's receipt and the teacher's review mount the map, so no public page or copy has one", () => {
  const mounts = readdirSync(join(APP, "src"), { recursive: true, encoding: "utf8" })
    .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) && !path.includes("submitted-file-map"))
    .filter((path) => readFileSync(join(APP, "src", path), "utf8").includes("submitted-file-map"))
    .map((path) => relative(APP, join(APP, "src", path)));
  expect(mounts.sort()).toEqual([
    "src/host/student/submission/receipt/SubmittedReceipt.tsx",
    "src/host/teacher/work/review/ReviewPage.tsx",
  ]);
});
