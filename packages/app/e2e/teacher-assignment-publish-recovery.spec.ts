import { readFileSync } from "node:fs";

import { expect, test, type Page } from "./fixtures/test";
import { generatedDefaults } from "./fixtures/contract-api";
import { assignmentFactsMessages as facts } from "../src/host/teacher/assignment-facts/messages.hr";
import { assignmentFormHr as form } from "../src/host/teacher/assignment-form/messages.hr";
import { publishHr } from "../src/host/teacher/publish/messages.hr";

const { courses: [course, otherCourse] } = JSON.parse(
  readFileSync(new URL("./fixtures/teacher.json", import.meta.url), "utf8"),
)["teacher.courses.get"];
const title = "Ogledna prekinuta objava";
const otherKey = "3a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c10";
const savedId = "3a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c02";
const coursesPath = "/api/v1/teacher/courses";
const postPath = "/api/v1/institution/courses/" + course.id + "/assignments";
const post = "POST " + postPath;

const teacherSession = {
  roles: ["teacher"],
  institution: { slug: "izmisljeni-fakultet", displayName: "Ogledni fakultet" },
  displayName: null,
  journalScope: "a".repeat(64),
  sessionTag: "b".repeat(64),
};

async function fillForm(page: Page, readProfile: () => typeof teacherSession | Promise<typeof teacherSession> = () => teacherSession) {
  await page.route("**/api/v1/me", async (route) => route.fulfill({ json: await readProfile() }));
  await page.route("**/api/v1/auth/login?*", (route) => route.fulfill({ body: "Lažni AAI@EduHr" }));
  await page.goto("/aplikacija/nastavnik/zadatak/novi?kolegij=" + course.id);
  await page.getByLabel("Naslov zadatka", { exact: true }).fill(title);
  await page.getByLabel("Otvaranje", { exact: true }).fill("10. 1. 2027. 10:00");
  await page.getByLabel("Rok", { exact: true }).fill("30. 1. 2027. 16:00");
}

async function publish(page: Page) {
  await page.getByRole("button", { name: "Pregled i objava" }).click();
  await page.getByRole("button", { name: "Objavi zadatak", exact: true }).click();
}

function writesOf(page: Page) {
  const writes: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    // This batch lookup is read-only. Count any other payload or method as a write.
    if (path === "/api/v1/teacher/assignment-submissions" && request.method() === "POST") {
      const query = request.postDataJSON();
      if (query && Object.keys(query).length === 1 && Array.isArray(query.assignmentIds) &&
          query.assignmentIds.length > 0 && query.assignmentIds.every((id: unknown) => typeof id === "string")) return;
    }
    if (path.startsWith("/api/v1/") && ["POST", "PUT", "PATCH", "DELETE"].includes(request.method())) {
      writes.push(request.method() + " " + path);
    }
  });
  return writes;
}

async function expectCreated(page: Page) {
  await expect(page.getByText(facts.checkedPublished, { exact: true })).toBeVisible();
  await expect(page.getByText(facts.checkSettings, { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: facts.openSettings })).toHaveAttribute(
    "href", "/aplikacija/nastavnik/zadatak/" + savedId + "/uredi",
  );
}

for (const interruption of ["lost reply", "reload before reply"] as const) {
  test("recovers a publish after " + interruption + " only by the original course and key", async ({ page }) => {
    const unrelated = { ...course.assignments[0], title, requestKey: otherKey };
    const withoutKey = { ...course.assignments[0], title };
    delete withoutKey.requestKey;
    let stored: { id: string; title: string; requestKey: string } | undefined;
    let phase: "initial" | "different" | "missing" | "null" | "unavailable" | "exact" = "initial";
    let release!: () => void;
    const pendingReply = new Promise<void>((resolve) => { release = resolve; });
    const writes = writesOf(page);

    await page.route("**" + postPath, async (route) => {
      expect(stored).toBeUndefined();
      const body = route.request().postDataJSON();
      stored = { ...unrelated, id: savedId, title: body.title, requestKey: body.requestKey };
      expect(stored).toMatchObject({ title, requestKey: expect.stringMatching(
        /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,
      ) });
      expect(stored?.requestKey).not.toBe(otherKey);
      // The assignment is recorded before the browser receives any response.
      if (interruption === "reload before reply") {
        await pendingReply;
        await route.abort("connectionreset").catch(() => undefined);
      } else {
        await route.abort("connectionreset");
      }
    });
    await page.route("**" + coursesPath, (route) => {
      expect(route.request().method()).toBe("GET");
      if (phase === "unavailable") return route.fulfill({ status: 503, json: { error: "unavailable" } });
      const exact = stored;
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

    await fillForm(page);
    const formUrl = page.url();
    const check = page.getByRole("button", { name: facts.check, exact: true });
    const published = page.getByText(facts.checkedPublished, { exact: true });
    try {
      await publish(page);
      if (interruption === "reload before reply") {
        await expect.poll(() => stored?.requestKey).toBeTruthy();
        await expect(page.getByText(publishHr.pending, { exact: true })).toBeVisible();
        await page.reload();
        await expect(check).toBeVisible();
        await expect(page).toHaveURL(formUrl);
        await expect(page.getByRole("button", { name: "Objavi zadatak", exact: true })).toHaveCount(0);
      } else {
        await expect(page.getByText(publishHr.uncertainTitle, { exact: true })).toBeVisible();
        await page.getByRole("link", { name: publishHr.checkList, exact: true }).click();
        await expect(check).toBeVisible();
        expect(new URL(page.url()).searchParams.get("pokusaj")).toBeTruthy();
        expect(page.url()).not.toContain(stored!.requestKey);
      }
    } finally {
      release();
    }

    const recoveryUrl = page.url();
    for (const result of ["different", "missing", "null", "unavailable", "exact"] as const) {
      await page.reload();
      await expect(check).toBeVisible();
      phase = result;
      await check.click();
      if (result === "exact") {
        await expectCreated(page);
        await expect(check).toBeHidden();
        if (interruption === "lost reply") await expect(page).not.toHaveURL(recoveryUrl);
        else {
          await expect(page).toHaveURL(formUrl);
          await page.reload();
          await expectCreated(page);
        }
      } else {
        await expect(page.getByText(result === "unavailable" ? facts.checkUnavailable : facts.checkedUnknown)).toBeVisible();
        await expect(published).toBeHidden();
        await expect(check).toBeEnabled();
        await expect(page).toHaveURL(recoveryUrl);
        if (result === "unavailable") phase = "null";
      }
      expect(writes).toEqual([post]);
      console.log("NAS " + interruption + " " + result + ": one POST, no later write");
    }
  });
}

for (const navigation of ["update query", "change recovery ID", "leave the page"] as const) {
  test("a delayed recovery check respects navigation: " + navigation, async ({ page }) => {
    // Keep this sample open while testing navigation. The real timers for the delayed request still run.
    await page.clock.setFixedTime(new Date("2026-11-06T12:00:00Z"));
    const recoveryId = "delayed-recovery";
    const assignment = { ...course.assignments[0], id: savedId, title, requestKey: otherKey };
    const storageKey = "ductura.nastavnik.prekinuta-objava." + JSON.stringify([
      teacherSession.journalScope, teacherSession.sessionTag, course.id,
    ]);
    await page.addInitScript(({ storageKey, recoveryId, title, requestKey }) => {
      sessionStorage.setItem(storageKey, JSON.stringify({ id: recoveryId, title, requestKey }));
    }, { storageKey, recoveryId, title, requestKey: otherKey });
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: teacherSession }));
    const writes = writesOf(page);
    let holdNextRead = false;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**" + coursesPath, async (route) => {
      expect(route.request().method()).toBe("GET");
      if (holdNextRead) {
        holdNextRead = false;
        await pending;
      }
      await route.fulfill({ json: { courses: [{ ...course, assignments: [assignment] }, otherCourse] } });
    });

    const listPath = "/aplikacija/nastavnik/moji-kolegiji";
    const recoveryQuery = new URLSearchParams({
      objava: "prekinuta", kolegij: course.id, pokusaj: recoveryId, zadatak: title, prikaz: "stari",
    });
    const recoveryPath = listPath + "?" + recoveryQuery + "#staro";
    await page.goto(recoveryPath);
    await page.getByText("Upravljanje kolegijima", { exact: true }).click();
    await page.getByRole("button", { name: "Proširi sve" }).click();
    // The home lists compact course cards (Daniel 9. 12.): the task shows as its course's next deadline.
    await expect(page.getByText("Sljedeći rok: " + assignment.title, { exact: true })).toBeVisible();

    const check = page.getByRole("button", { name: facts.check, exact: true });
    const response = page.waitForResponse((response) => new URL(response.url()).pathname === coursesPath);
    holdNextRead = true;
    const started = page.waitForRequest((request) => new URL(request.url()).pathname === coursesPath);
    await check.click();
    await started;

    const historyLength = await page.evaluate(() => history.length);
    recoveryQuery.set("prikaz", "novi");
    recoveryQuery.append("prikaz", "drugi");
    if (navigation === "change recovery ID") recoveryQuery.set("pokusaj", "novi-pokusaj");
    const destination = navigation === "leave the page"
      ? "/aplikacija/nastavnik/zadatak/novi?kolegij=" + otherCourse.id
      : listPath + "?" + recoveryQuery + "#novo";
    try {
      if (navigation === "leave the page") {
        await page.evaluate((href) => {
          const link = document.createElement("a");
          link.href = href;
          document.body.append(link);
          link.click();
          link.remove();
        }, destination);
        await expect(page.getByLabel("Naslov zadatka", { exact: true })).toBeVisible();
      } else {
        await page.evaluate((href) => history.replaceState(null, "", href), destination);
        await expect(page).toHaveURL(destination);
      }
    } finally {
      release();
    }
    await (await response).finished();

    if (navigation === "update query") {
      await expectCreated(page);
      await expect(page).toHaveURL(listPath + "?prikaz=novi&prikaz=drugi#novo");
      expect(await page.evaluate(() => history.length)).toBe(historyLength);
      await page.reload();
      await expect(page).toHaveURL(listPath + "?prikaz=novi&prikaz=drugi#novo");
      await expect(check).toHaveCount(0);
    } else {
      if (navigation === "change recovery ID") await expect(check).toBeEnabled();
      await expect(page).toHaveURL(destination);
      await expect(page.getByText(facts.checkedPublished, { exact: true })).toHaveCount(0);
      expect(await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)!).assignmentId, storageKey)).toBeUndefined();
    }
    expect(writes).toEqual([]);
  });
}

test("reload during settings keeps the confirmed assignment without replaying writes", async ({ page }) => {
  const writes = writesOf(page);
  const settingsPath = "/api/v1/teacher/assignments/" + savedId + "/late-rule";
  let release!: () => void;
  const pendingSettings = new Promise<void>((resolve) => { release = resolve; });
  let postSeen = false;
  let settingsSeen = false;
  const assignmentPath = "/api/v1/institution/assignments/" + savedId;
  const settingsReads = ["late-rule", "rubric", "declaration-question"]
    .map((name) => "/api/v1/teacher/assignments/" + savedId + "/" + name);
  const seenReads = new Set<string>();
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() === "GET" && settingsReads.includes(path)) seenReads.add(path);
  });
  const assignmentJson = generatedDefaults().operation("GET", assignmentPath)?.answer?.body;
  if (!assignmentJson) throw new Error("Missing assignment read fixture");
  const assignment = JSON.parse(assignmentJson);
  await page.route("**" + assignmentPath, (route) => route.fulfill({
    json: { ...assignment, assignmentId: savedId, courseId: course.id, title },
  }));

  await page.route("**" + coursesPath, (route) => route.fulfill({ json: { courses: [course, otherCourse] } }));
  await page.route("**" + postPath, (route) => {
    expect(postSeen).toBe(false);
    postSeen = true;
    return route.fulfill({ status: 201, json: { id: savedId } });
  });
  await page.route("**" + settingsPath, async (route) => {
    if (route.request().method() === "GET") return route.fallback();
    expect(route.request().method()).toBe("PUT");
    expect(settingsSeen).toBe(false);
    settingsSeen = true;
    await pendingSettings;
    await route.abort("connectionreset").catch(() => undefined);
  });

  await fillForm(page);
  await page.locator("#zs-5").click();
  await page.getByRole("radio", { name: form.submitRules.lateDenied, exact: true }).check();
  try {
    await publish(page);
    await expect.poll(() => settingsSeen).toBe(true);
    await expect(page.getByText(publishHr.pending, { exact: true })).toBeVisible();
    await page.reload();
    await expectCreated(page);
    await expect(page.getByRole("button", { name: "Objavi zadatak", exact: true })).toHaveCount(0);
    await expect(page.getByText(facts.templateUnknown, { exact: true })).toBeVisible();
    await page.getByRole("link", { name: facts.openSettings }).click();
    await expect.poll(() => seenReads.size).toBe(settingsReads.length);
    expect(writes).toEqual([post, "PUT " + settingsPath]);
    console.log("NAS reload during settings: one POST, one original pending PUT, settings GETs, no replay");
  } finally {
    release();
  }
});


test("recovery requires the same confirmed account and sign-in after switching accounts", async ({ page }) => {
  const accountA = teacherSession;
  const accountB = { ...accountA, journalScope: "c".repeat(64) };
  const signedInAgain = { ...accountA, sessionTag: "d".repeat(64) };
  const writes = writesOf(page);
  const settingsPath = "/api/v1/teacher/assignments/" + savedId + "/late-rule";
  let profile = accountA;
  let delayVerification = false;
  let sessionReads = 0;
  let requestKey: string | undefined;
  let settingsSeen = false;
  let releaseSettings!: () => void;
  let releaseProfile!: () => void;
  const heldSettings = new Promise<void>((resolve) => { releaseSettings = resolve; });
  const heldProfile = new Promise<void>((resolve) => { releaseProfile = resolve; });

  await page.route("**" + postPath, (route) => {
    requestKey = route.request().postDataJSON().requestKey;
    return route.fulfill({ status: 201, json: { id: savedId } });
  });
  await page.route("**" + settingsPath, async (route) => {
    if (route.request().method() === "GET") return route.fallback();
    settingsSeen = true;
    await heldSettings;
    await route.abort("connectionreset").catch(() => undefined);
  });
  await page.route("**" + coursesPath, (route) => {
    const exact = { ...course.assignments[0], id: savedId, title, requestKey };
    return route.fulfill({ json: { courses: [
      { ...course, assignments: requestKey ? [exact] : [] }, otherCourse,
    ] } });
  });
  await fillForm(page, async () => {
    sessionReads++;
    if (delayVerification && sessionReads > 1) await heldProfile;
    return profile;
  });
  await page.locator("#zs-5").click();
  await page.getByRole("radio", { name: form.submitRules.lateDenied, exact: true }).check();

  const confirmed = page.getByText(facts.checkedPublished, { exact: true });
  const settings = page.getByRole("link", { name: facts.openSettings });
  const titleField = page.getByLabel("Naslov zadatka", { exact: true });
  try {
    await publish(page);
    await expect.poll(() => settingsSeen).toBe(true);
    await page.reload();
    await expectCreated(page);
    releaseSettings();
    const formUrl = page.url();
    const attemptId = await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key) ?? "{}").id as string,
      "ductura.nastavnik.prekinuta-objava." + JSON.stringify([accountA.journalScope, accountA.sessionTag, course.id]));
    expect(attemptId).toBeTruthy();

    // The host can render the form while the separate identity check is still pending.
    profile = accountB;
    delayVerification = true;
    sessionReads = 0;
    await page.reload();
    await expect(titleField).toBeVisible();
    await expect.poll(() => sessionReads).toBeGreaterThan(1);
    await expect(confirmed).toHaveCount(0);
    await expect(settings).toHaveCount(0);
    releaseProfile();
    delayVerification = false;
    await page.waitForLoadState("networkidle");
    await expect(settings).toHaveCount(0);

    const query = new URLSearchParams({ objava: "prekinuta", kolegij: course.id, pokusaj: attemptId, zadatak: title });
    await page.goto("/aplikacija/nastavnik/moji-kolegiji?" + query);
    await page.getByRole("button", { name: facts.check, exact: true }).click();
    await expect(page.getByText(facts.checkedUnknown, { exact: true })).toBeVisible();
    await expect(page.getByText(facts.interruptedTitle(title), { exact: true })).toHaveCount(0);
    await expect(settings).toHaveCount(0);

    // Reusing the account in a new sign-in must not recover the old sign-in either.
    profile = signedInAgain;
    const previousReads = sessionReads;
    await page.goto(formUrl);
    await expect.poll(() => sessionReads).toBeGreaterThanOrEqual(previousReads + 2);
    await page.waitForLoadState("networkidle");
    await expect(titleField).toBeVisible();
    await expect(settings).toHaveCount(0);
    await expect(confirmed).toHaveCount(0);

    // The control: the attempt was kept all along, only hidden. A browser never gets an old sign-in back, and the other
    // account's sign-in ended this one, so the record of that end goes first.
    await page.evaluate(() => localStorage.removeItem("ductus-session-ended"));
    await page.context().clearCookies({ name: /^ductus-ended-/u });
    profile = accountA;
    await page.reload();
    await expectCreated(page);
    expect(writes).toEqual([post, "PUT " + settingsPath]);
    console.log("NAS identity: different account and new sign-in hide recovery; original session recovers; no replay");
  } finally {
    releaseSettings();
    releaseProfile();
  }
});


test("publish waits for a verified session before sending POST", async ({ page }) => {
  const writes = writesOf(page);
  await page.route("**" + coursesPath, (route) => route.fulfill({ json: { courses: [course, otherCourse] } }));
  await page.route(`**/api/v1/teacher/assignments/${savedId}/declaration-required`, (route) => route.fulfill({ json: { required: true, changedAt: null } }));
  await page.route("**" + postPath, (route) => route.fulfill({ status: 201, json: { id: savedId } }));
  await fillForm(page);
  await page.getByRole("button", { name: "Pregled i objava" }).click();
  let profile: "unavailable" | "unverified" | "verified" = "unavailable";
  await page.route("**/api/v1/me", (route) => {
    if (profile === "unavailable") return route.fulfill({ status: 503, json: { error: "unavailable" } });
    return route.fulfill({ json: profile === "unverified" ? { ...teacherSession, sessionTag: null } : teacherSession });
  });
  const button = page.getByRole("button", { name: "Objavi zadatak", exact: true });
  const retry = page.getByRole("alert").filter({ hasText: form.retryPublishSession });
  await button.click();
  await expect(retry).toBeVisible();
  expect(writes).toEqual([]);

  profile = "unverified";
  const request = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/me");
  await button.click();
  await request;
  await expect(retry).toBeVisible();
  expect(writes).toEqual([]);

  profile = "verified";
  await button.click();
  await expect(page).toHaveURL("/aplikacija/nastavnik/moji-kolegiji");
  expect(writes).toEqual([post, `PUT /api/v1/teacher/assignments/${savedId}/declaration-required`]);
  console.log("NAS session fail-safe: 503 and unverified session sent zero POSTs; verified retry sent one");
});

test("publish blocks on a failed recovery write and keeps the previous pending record", async ({ page }) => {
  const writes = writesOf(page);
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === window.sessionStorage && key.startsWith("ductura.nastavnik.prekinuta-objava.")
        && document.documentElement.dataset.blockRecoveryWrite === "true") {
        throw new DOMException("Synthetic write quota failure", "QuotaExceededError");
      }
      return setItem.call(this, key, value);
    };
  });
  await page.route("**" + coursesPath, (route) => route.fulfill({ json: { courses: [course, otherCourse] } }));
  await page.route("**" + postPath, (route) => route.abort("connectionreset"));
  await fillForm(page);
  await page.getByRole("button", { name: "Pregled i objava" }).click();
  const button = page.getByRole("button", { name: "Objavi zadatak", exact: true });
  const retry = page.getByRole("alert").filter({ hasText: form.retryPublishStorage });
  const storageKey = "ductura.nastavnik.prekinuta-objava." + JSON.stringify([
    teacherSession.journalScope, teacherSession.sessionTag, course.id,
  ]);
  const blockWrite = (block: boolean) => page.evaluate((value) => {
    document.documentElement.dataset.blockRecoveryWrite = String(value);
  }, block);
  const pending = () => page.evaluate((key) => sessionStorage.getItem(key), storageKey);

  await blockWrite(true);
  await button.click();
  await expect(retry).toBeVisible();
  expect(await pending()).toBeNull();
  expect(writes).toEqual([]);

  await blockWrite(false);
  await button.click();
  await expect(page.getByText(publishHr.uncertainTitle, { exact: true })).toBeVisible();
  const saved = await pending();
  expect(saved).toBeTruthy();
  expect(writes).toEqual([post]);

  await blockWrite(true);
  await button.click();
  await expect(retry).toBeVisible();
  expect(await pending()).toBe(saved);
  expect(writes).toEqual([post]);
  console.log("NAS storage fail-safe: failed write sent zero POSTs; failed retry kept the pending record and sent no new POST");
});
