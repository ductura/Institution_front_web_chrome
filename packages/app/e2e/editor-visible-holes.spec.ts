import { createHash } from "node:crypto";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const paragraph = (n: number, value: string) => ({
  type: "paragraph",
  id: id(n),
  children: [{ type: "text", text: value, marks: [] }],
});
const heading = (n: number, level: number, value: string) => ({ ...paragraph(n, value), type: "heading", level });
const jcs = canonicalizeJcs({
  schemaVersion: 4, sources: [],
  nodes: [
    heading(1, 1, "Ogledni rad"), paragraph(2, "Prije [?]."),
    heading(3, 2, "Vidljivo poglavlje"), paragraph(4, "Prva oznaka [?]."),
    heading(5, 3, "Vidljivi podnaslov"), paragraph(6, "Druga oznaka [izvor]."),
    heading(7, 2, "Sljedeće poglavlje"), paragraph(8, "Poslije [?]."),
  ],
});

test("IDE-S2: Provjera cycles only through the visible chapter until the whole work is shown", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 950 });
  const commits: string[] = [];
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/evidence/commit")) {
      commits.push(path);
      return route.abort();
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"),
      document: Buffer.from(jcs).toString("base64"),
    } });
  });

  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);

  const rail = page.locator('aside[aria-label="Struktura rada"]');
  const row = page.locator('[data-provjera-row="praznine"]');
  await page.getByRole("tab", { name: /Pregled/ }).click();
  await expect(row).toContainText("4 mjesta čekaju dopunu");
  await rail.getByRole("button", { name: /^Radnje za poglavlje: .*Vidljivo poglavlje/u }).click();
  await page.getByRole("menuitem", { name: "Prikaži samo ovo poglavlje" }).click();
  await expect(row).toContainText("2 od 4 u radu");
  const after = editor.locator('[data-node-id="' + id(8) + '"]');
  await expect(after).toHaveAttribute("aria-hidden", "true");
  for (const [n, mark] of [[4, "[?]"], [6, "[izvor]"], [4, "[?]"]] as const) {
    await row.click();
    await expect(editor).toBeFocused();
    expect(await page.evaluate(() => {
      const selection = getSelection()!;
      return [selection.anchorNode?.parentElement?.closest("[data-node-id]")?.getAttribute("data-node-id"), selection.toString()];
    })).toEqual([id(n), mark]);
    await expect(after).toHaveAttribute("aria-hidden", "true");
  }
  await rail.getByRole("button", { name: "Prikaži cijeli rad" }).click();
  await expect(row).toContainText("4 mjesta čekaju dopunu");
  await expect(after).toBeVisible();
  expect(commits).toEqual([]);
});
