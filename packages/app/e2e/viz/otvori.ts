import { installJournalFixture } from "../fixtures/journal";
// VIZ alat: opens an app screen over the fake server of a scenario
// (test-fakes/viz-scenariji.ts) with the page clock fixed to the prototype's
// "today", so the shots of the app and of the prototype use the same data and date.
import { expect, type Page } from "@playwright/test";

import { PREDANI_RAD } from "../../test-fakes/viz-nastavnik";
import { FIKSNI_DATUM, type Scenarij } from "../../test-fakes/viz-scenariji";
import type { Screen } from "../a11y/screens";
import { startWithEditorPanel } from "../open-editor-panel";
import { generatedServer } from "./server";

export async function otvori(page: Page, screen: Screen, scenarij: Scenarij) {
  await installJournalFixture(page.context());
  // Direct visual checks of the submitted reader need its published bytes.
  // The separate course flow also exercises a live response pending publication.
  const potvrdeniRad = screen.role === "teacher" && screen.path === `/nastavnik/rad/${PREDANI_RAD}`;
  const server = generatedServer(scenarij, { potvrdeniRad });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/auth/login**", (route) => route.fulfill({
    status: 200, contentType: "text/html; charset=utf-8",
    body: "<!doctype html><html lang=\"hr\"><title>AAI@EduHr</title><main><h1>Lažni AAI@EduHr</h1></main></html>",
  }));
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    if (request.url().includes("/api/v1/auth/login")) return route.fallback();
    const result = server.answer(screen.role, request.method(), new URL(request.url()).pathname, request.postData());
    // "hang": the request is never answered, so the loading state stays on screen.
    if (result === "hang") return undefined;
    return route.fulfill(result);
  });
  // Compare the full desktop editor with the prototype, respecting existing choices.
  if (screen.name === "student: rad" && (scenarij === "puno" || scenarij === "prototip")) await startWithEditorPanel(page);
  await page.goto(`/aplikacija${screen.path}`);
  if (scenarij === "ucitavanje") {
    await expect(page.locator("main, body").first()).toBeVisible();
    await page.waitForTimeout(500);
    return;
  }
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main").first()).toBeVisible();
  // DIZ-ULAZ-D: the entry screen leaves the page once React has loaded and the app runs.
  await expect(page.locator("[data-ulaz]")).toHaveCount(0);
  await expect(page.getByRole("status", { name: /Učitavam|Prijavljujem/ })).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
}
