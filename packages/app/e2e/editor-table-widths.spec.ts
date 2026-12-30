import { installJournalFixture } from "./fixtures/journal";
// ED-POB-65: a clean browser must render the column shares from the signed save.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import type { CanonicalDocumentV5 } from "../../editor-core/src/document/document/schema";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import type { CommitRequest } from "./fixtures/signed-commits";
import { pressBarItem } from "./fixtures/table-bar";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const viewport = { width: 1440, height: 900 };
const manuscript = {
  ...FIXTURE_V4, schemaVersion: 5,
  nodes: FIXTURE_V4.nodes.filter((node) => node.type === "table" || (node.type === "paragraph" && !node.children.length)),
};
const table = (page: Page) => page.locator('.ProseMirror[contenteditable="true"] [data-atom="table"]');

async function expectWidths(page: Page, shares: number[]) {
  const cells = table(page).locator("tr").first().locator("th");
  await expect(cells).toHaveCount(shares.length);
  const sum = shares.reduce((a, b) => a + b, 0);
  // Compare proportions, allowing for pixel rounding even when the page zoom differs.
  await expect.poll(async () => {
    const widths = await cells.evaluateAll((all) => all.map((cell) => cell.getBoundingClientRect().width));
    const total = widths.reduce((a, b) => a + b, 0);
    if (widths.length !== shares.length || total === 0) return Infinity;
    return Math.max(...widths.map((width, i) => Math.abs(width - total * shares[i]! / sum)));
  }).toBeLessThanOrEqual(1);
}

test.use({ viewport });

test("v5 table column widths survive a signed save and reopening without local storage", async ({ page, browser }, info) => {
  const fake = generatedServer("puno");
  let stored = Buffer.from(canonicalizeJcs(manuscript));
  let head: Record<string, unknown> = {};
  const open = async (target: Page) => {
    await target.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const response = fake.answer("student", request.method(), path, request.postData());
      if (response === "hang") return;
      if (path === "/api/v1/evidence/commit" && response.status === 200) {
        const sent = request.postDataJSON() as CommitRequest;
        const { receipt, revision } = JSON.parse(response.body ?? "{}");
        if (receipt?.status === "signed" && sent.document) {
          const { segmentHash, sequenceTo, acceptedAt } = receipt.signedReceipt.payload;
          stored = Buffer.from(sent.document, "base64");
          head = { currentRevision: revision, headSegmentHash: segmentHash, lastSequenceTo: sequenceTo, lastSignedAt: acceptedAt };
        }
      }
      if (path !== "/api/v1/evidence/open") return route.fulfill(response);
      const result = JSON.parse(response.body ?? "{}");
      delete result.schemaVersion;
      return route.fulfill({ json: {
        ...result, ...head, workKind: "text", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
        documentHash: createHash("sha256").update(stored).digest("hex"), document: stored.toString("base64"),
      } });
    });
    await target.goto(`/aplikacija${work.path}`);
    await expect(table(target)).toBeVisible({ timeout: 20_000 });
    await skipGuide(target);
  };

  await open(page);
  await expectWidths(page, [1, 1, 1]);
  await table(page).locator('[data-row="0"][data-col="2"]').click();
  await pressBarItem(page, "Stupac", "Suzi stupac");
  const savedShares = () => {
    const doc = JSON.parse(stored.toString("utf8")) as CanonicalDocumentV5;
    return doc.nodes.find((node) => node.type === "table")?.columnWidths ?? [];
  };
  await expect.poll(savedShares, { timeout: 20_000 }).toHaveLength(3);
  await expect(page.locator("header[data-one-bar]").getByRole("button", { name: /^Stanje spremanja:/ }))
    .toHaveAccessibleName(/Spremljeno na poslužitelju/, { timeout: 20_000 });
  const shares = savedShares();
  expect(shares[2]).toBeLessThan(shares[0]!);
  expect(shares[1]).toBeGreaterThan(shares[0]!);
  await expectWidths(page, shares);

  const fresh = await browser.newContext({ baseURL: info.project.use.baseURL, viewport });
  await installJournalFixture(fresh);
  try {
    const next = await fresh.newPage();
    await open(next);
    await expectWidths(next, shares);
  } finally {
    await fresh.close();
  }
});
