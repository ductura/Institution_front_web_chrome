import { readFileSync } from "node:fs";

import { expect, test } from "./fixtures/test";
import { assignmentFactsMessages as facts } from "../src/host/teacher/assignment-facts/messages.hr";
import { publishHr } from "../src/host/teacher/publish/messages.hr";

const { courses: [course, otherCourse] } = JSON.parse(
  readFileSync(new URL("./fixtures/teacher.json", import.meta.url), "utf8"),
)["teacher.courses.get"];
const title = "Izmišljena prekinuta objava";
const otherKey = "3a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c10";
const savedId = "3a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c02";
const coursesPath = "/api/v1/teacher/courses";
const postPath = "/api/v1/institution/courses/" + course.id + "/assignments";

test("recovers a lost publish reply only by the original course and request key, without another write", async ({ page }) => {
  const unrelated = { ...course.assignments[0], title, requestKey: otherKey };
  const withoutKey = { ...course.assignments[0], title };
  delete withoutKey.requestKey;
  let stored: { title: string; requestKey: string } | undefined;
  let phase: "initial" | "different" | "missing" | "null" | "unavailable" | "exact" = "initial";
  const writes: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/") && ["POST", "PUT", "PATCH", "DELETE"].includes(request.method())) {
      writes.push(request.method() + " " + path);
    }
  });

  await page.route("**/api/v1/me", (route) =>
    route.fulfill({ json: { roles: ["teacher"], institutionName: "Izmišljeni fakultet" } }));
  await page.route("**/api/v1/auth/login?*", (route) => route.fulfill({ body: "Lažni AAI@EduHr" }));
  await page.route("**" + postPath, (route) => {
    expect(stored).toBeUndefined();
    stored = route.request().postDataJSON();
    expect(stored).toMatchObject({ title, requestKey: expect.stringMatching(
      /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,
    ) });
    expect(stored?.requestKey).not.toBe(otherKey);
    // The test server has created the assignment and the browser loses the reply.
    return route.abort("connectionreset");
  });
  await page.route("**" + coursesPath, (route) => {
    expect(route.request().method()).toBe("GET");
    if (phase === "unavailable") return route.fulfill({ status: 503, json: { error: "unavailable" } });
    const exact = { ...unrelated, id: savedId, requestKey: stored?.requestKey };
    const assignments = {
      initial: [],
      different: [unrelated],
      missing: [withoutKey],
      null: [{ ...withoutKey, requestKey: null }],
      exact: [unrelated, exact],
    }[phase];
    return route.fulfill({ json: { courses: [
      { ...course, assignments },
      { ...otherCourse, assignments: phase === "different" ? [exact] : [] },
    ] } });
  });

  await page.goto("/aplikacija/nastavnik/zadatak/novi?kolegij=" + course.id);
  await page.getByLabel("Naslov zadatka", { exact: true }).fill(title);
  await page.getByLabel("Otvaranje", { exact: true }).fill("2027-01-10T10:00");
  await page.getByLabel("Rok", { exact: true }).fill("2027-01-30T16:00");
  await page.getByRole("button", { name: "Pregled i objava" }).click();
  await page.getByRole("button", { name: "Objavi zadatak", exact: true }).click();
  await expect(page.getByText(publishHr.uncertainTitle, { exact: true })).toBeVisible();

  await page.getByRole("link", { name: publishHr.checkList, exact: true }).click();
  const check = page.getByRole("button", { name: facts.check, exact: true });
  const published = page.getByText(facts.checkedPublished, { exact: true });
  await expect(check).toBeVisible();
  const recoveryUrl = page.url();
  expect(new URL(recoveryUrl).searchParams.get("pokusaj")).toBeTruthy();
  expect(recoveryUrl).not.toContain(stored!.requestKey);

  for (const result of ["different", "missing", "null", "unavailable", "exact"] as const) {
    await page.reload();
    await expect(check).toBeVisible();
    phase = result;
    await check.click();
    if (result === "exact") {
      await expect(published).toBeVisible();
      await expect(page.getByText(facts.checkSettings, { exact: false })).toBeVisible();
      await expect(page.getByRole("link", { name: facts.openSettings })).toHaveAttribute(
        "href", "/aplikacija/nastavnik/zadatak/" + savedId + "/uredi",
      );
      await expect(check).toBeHidden();
      await expect(page).not.toHaveURL(recoveryUrl);
    } else {
      await expect(page.getByText(result === "unavailable" ? facts.checkUnavailable : facts.checkedUnknown)).toBeVisible();
      await expect(published).toBeHidden();
      await expect(check).toBeEnabled();
      await expect(page).toHaveURL(recoveryUrl);
      if (result === "unavailable") phase = "null";
    }
    expect(writes).toEqual(["POST " + postPath]);
    console.log("NAS recovery " + result + ": " + writes.length + " POST, no later write");
  }
});
