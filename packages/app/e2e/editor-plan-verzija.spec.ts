import { installJournalFixture } from "./fixtures/journal";
import type { Browser } from "@playwright/test";
import { expect, test, type Page, type Route } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";
import { clickBarTool } from "./fixtures/bar-tool";

// Each scenario opens and closes two independent browser contexts on one worker.
test.describe.configure({ timeout: 60_000 });

type Plan = { question: string | null; purposes: { nodeId: string; purpose: string }[];
  terms: { term: string; definition: string; kind: "term" | "abbreviation" }[] };
type State = Plan & { stateVersion: string; lastClearedVersion: string; updatedAt: string | null };
type Put = Plan & { expectedStateVersion: string };
const instant = new Date(FIKSNI_DATUM).toISOString();

function latch() {
  let release = () => {};
  const wait = new Promise<void>((resolve) => { release = resolve; });
  return { wait, release };
}

function institution() {
  let current: State = { question: "Početno pitanje", purposes: [], terms: [], stateVersion: "1", lastClearedVersion: "0", updatedAt: instant };
  const puts: { actor: string; expected: string }[] = [];
  let delayed: { actor: string; when: "before" | "after"; seen: ReturnType<typeof latch>; done: ReturnType<typeof latch> } | undefined;
  return {
    state: () => current,
    puts,
    pause(actor: string, when: "before" | "after") {
      const step = { actor, when, seen: latch(), done: latch() };
      delayed = step;
      return { started: step.seen.wait, release: step.done.release };
    },
    async respond(route: Route, actor: string) {
      if (route.request().method() === "GET") return route.fulfill({ json: current });
      expect(route.request().method()).toBe("PUT");
      const { expectedStateVersion: expected, ...plan } = route.request().postDataJSON() as Put;
      puts.push({ actor, expected });
      const pause = delayed?.actor === actor ? delayed : undefined;
      if (pause) delayed = undefined;
      if (pause?.when === "before") { pause.seen.release(); await pause.done.wait; }
      if (expected !== current.stateVersion) return route.fulfill({ status: 409, json: { code: "conflict" } });
      const stateVersion = String(BigInt(expected) + 1n);
      const cleared = plan.question === null && plan.purposes.length === 0 && plan.terms.length === 0;
      const result = { ...plan, stateVersion, lastClearedVersion: cleared ? stateVersion : current.lastClearedVersion, updatedAt: cleared ? null : instant };
      current = result;
      if (pause?.when === "after") { pause.seen.release(); await pause.done.wait; }
      return route.fulfill({ json: result });
    },
  };
}

const dialog = (page: Page) => page.getByRole("dialog", { name: "Struktura rada", exact: true });
const question = (page: Page) => dialog(page).getByLabel("Glavna tvrdnja rada", { exact: true });
const review = (page: Page) => dialog(page).getByRole("region", { name: "Pregled nespremljenog plana" });
const saved = (page: Page) => expect(dialog(page).getByText("Plan je zapisan uz rad.", { exact: true })).toBeVisible();
async function setQuestion(page: Page, value: string) {
  await question(page).fill(value);
  await question(page).blur();
}
async function addTerm(page: Page) {
  await dialog(page).getByLabel("Pojam ili kratica").fill("Pojam za provjeru");
  await dialog(page).getByLabel("Kako se pojam shvaća u ovom radu").fill("Ogledno objašnjenje");
  await dialog(page).getByRole("button", { name: "Dodaj u pojmovnik" }).click();
}

async function open(page: Page, origin: string, state: ReturnType<typeof institution>, actor: string) {
  const fake = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (/\/works\/[^/]+\/plan-state$/u.test(path)) return state.respond(route, actor);
    const result = fake.answer("student", request.method(), path);
    return result === "hang" ? undefined : route.fulfill(result);
  });
  // The first-visit guide opens about 700 ms after the sheet is ready and, on a loaded runner, after any fixed wait for
  // it, when it covers the bar and swallows the next click. Its "seen" flag is kept per account scope
  // (`ductura:editor-onboarding:v1:<scope>`, seen.ts), which a test cannot know before the page runs, so both devices
  // start as a student who has already closed it: the flag reads "1" for every scope.
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key: string) {
      return key.startsWith("ductura:editor-onboarding:v1:") ? "1" : read.call(this, key);
    };
  });
  await page.goto(`${origin}/aplikacija/student/radni-prostor/${T1}`);
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "Nacrt rada", exact: true }).click();
  await expect(question(page)).toHaveValue("Početno pitanje");
}

async function two(browser: Browser, origin: string, run: (a: Page, b: Page, state: ReturnType<typeof institution>) => Promise<void>) {
  const contexts = await Promise.all([browser.newContext(), browser.newContext()]);
  await Promise.all(contexts.map(installJournalFixture));
  const state = institution();
  try {
    const [a, b] = await Promise.all(contexts.map((context) => context.newPage()));
    await Promise.all([open(a!, origin, state, "A"), open(b!, origin, state, "B")]);
    await run(a!, b!, state);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
}

test("different fields survive a 409 and a conditional retry", async ({ browser, baseURL }) => two(browser, baseURL!, async (a, b, state) => {
  const paused = state.pause("A", "before");
  try {
    await setQuestion(a, "Pitanje s uređaja A");
    await paused.started;
    await addTerm(b);
    await saved(b);
  } finally { paused.release(); }
  await saved(a);
  expect(state.state()).toMatchObject({ question: "Pitanje s uređaja A", terms: [{ term: "Pojam za provjeru" }] });
  expect(state.puts).toEqual([{ actor: "A", expected: "1" }, { actor: "B", expected: "1" }, { actor: "A", expected: "2" }]);
}));

test("the same field needs an explicit choice after a 409", async ({ browser, baseURL }) => two(browser, baseURL!, async (a, b, state) => {
  const paused = state.pause("A", "before");
  try {
    await setQuestion(a, "Pitanje A");
    await paused.started;
    await setQuestion(b, "Pitanje B");
    await saved(b);
  } finally { paused.release(); }
  await expect(review(a)).toBeVisible();
  expect(state.puts.filter((put) => put.actor === "A")).toHaveLength(1);
  await review(a).getByRole("button", { name: "Moja izmjena: Pitanje A" }).click();
  await review(a).getByRole("button", { name: "Spremi odabrane izmjene" }).click();
  await saved(a);
  expect(state.state().question).toBe("Pitanje A");
  expect(state.puts.at(-1)).toEqual({ actor: "A", expected: "2" });
}));

test("a delayed success leaves newer local typing pending", async ({ browser, baseURL }) => two(browser, baseURL!, async (a, _b, state) => {
  const paused = state.pause("A", "after");
  try {
    await setQuestion(a, "Prva izmjena");
    await paused.started;
    await question(a).fill("Noviji unos");
  } finally { paused.release(); }
  await expect(dialog(a).getByText("Spremam plan…")).toHaveCount(0);
  await expect(question(a)).toHaveValue("Noviji unos");
  expect(state.state().question).toBe("Prva izmjena");
  await question(a).blur();
  await saved(a);
  expect(state.state().question).toBe("Noviji unos");
}));

test("a delayed 409 retry success requires a choice for typing that overlaps the merged field", async ({ browser, baseURL }) => two(browser, baseURL!, async (a, b, state) => {
  const first = state.pause("A", "before");
  let releaseRetry = () => {};
  try {
    await addTerm(a);
    await first.started;
    await setQuestion(b, "Pitanje s uređaja B");
    await saved(b);
    const retry = state.pause("A", "after");
    releaseRetry = retry.release;
    first.release();
    await retry.started;
    await setQuestion(a, "Noviji lokalni unos");
  } finally { first.release(); releaseRetry(); }
  await expect(review(a)).toBeVisible();
  expect(state.puts.filter((put) => put.actor === "A").map((put) => put.expected)).toEqual(["1", "2"]);
  expect(state.state()).toMatchObject({ question: "Pitanje s uređaja B", terms: [{ term: "Pojam za provjeru" }], stateVersion: "3" });
  await review(a).getByRole("button", { name: "Moja izmjena: Noviji lokalni unos" }).click();
  await review(a).getByRole("button", { name: "Spremi odabrane izmjene" }).click();
  await saved(a);
  expect(state.state()).toMatchObject({ question: "Noviji lokalni unos", terms: [{ term: "Pojam za provjeru" }], stateVersion: "4" });
}));

test("clearing and recreating identical content on B fences A's late write and pending input", async ({ browser, baseURL }) => two(browser, baseURL!, async (a, b, state) => {
  const paused = state.pause("A", "before");
  try {
    await setQuestion(a, "Stari unos");
    await paused.started;
    await setQuestion(b, "");
    await saved(b);
    expect(state.state()).toMatchObject({ question: null, stateVersion: "2", lastClearedVersion: "2" });
    await setQuestion(b, "Stari unos");
    await saved(b);
    await setQuestion(a, "Noviji unos nakon kojeg čeka odgovor");
  } finally { paused.release(); }
  await expect(review(a)).toContainText("Plan je u međuvremenu ispražnjen");
  await expect(question(a)).toHaveValue("Noviji unos nakon kojeg čeka odgovor");
  expect(state.puts.filter((put) => put.actor === "A")).toHaveLength(1);
  expect(state.state()).toMatchObject({ question: "Stari unos", stateVersion: "3", lastClearedVersion: "2" });
}));
