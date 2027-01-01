// ED-POB-140: scatter and pie charts drawn from a table, linked to it (document schema v5 §2.7).
import { createHash } from "node:crypto";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

test("a table is drawn as points and as a circle, and each picture keeps its link to the table", async ({ page }) => {
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const jcs = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [
    { type: "paragraph", id: id(1), children: [{ type: "text", text: "Ogledni podaci.", marks: [] }] },
    { type: "table", id: id(2), header: true, stripes: false, landscape: false,
      rows: [["Sati učenja", "Bodovi"], ["1", "35"], ["2", "48"], ["3", "52"], ["4", "70"], ["6", "88"]] },
    { type: "table", id: id(3), header: true, stripes: false, landscape: false,
      rows: [["Prijevoz", "Udio"], ["Tramvaj", "45"], ["Bicikl", "30"], ["Pješice", "25"]] },
  ] });
  const fake = generatedServer("puno");
  const stored = new Map<string, Buffer>();
  const describe = (attachmentId: string, bytes: Buffer) => ({
    attachmentId, attachmentSha256: createHash("sha256").update(bytes).digest("hex"), mediaType: "image/png",
    byteSize: bytes.length, pixelWidth: bytes.readUInt32BE(16), pixelHeight: bytes.readUInt32BE(20),
  });
  await page.route("**/api/v1/**", (route) => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    if (req.method() === "POST" && /\/assignments\/[^/]+\/attachments$/u.test(path)) {
      const bytes = Buffer.from((req.postDataJSON() as { imageBase64: string }).imageBase64, "base64");
      const attachmentId = id(5 + stored.size);
      stored.set(attachmentId, bytes);
      return route.fulfill({ json: { ...describe(attachmentId, bytes), created: true } });
    }
    const bytes = stored.get(path.replace("/api/v1/work-attachments/", ""));
    if (bytes) return route.fulfill({ json: { ...describe(path.split("/").at(-1)!, bytes), imageBase64: bytes.toString("base64") } });
    const response = fake.answer("student", req.method(), path, req.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const opened = JSON.parse(response.body ?? "{}");
    delete opened.schemaVersion;
    return route.fulfill({ json: { ...opened, workKind: "text", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64") } });
  });
  await page.goto(`/aplikacija${SCREENS.find(({ name }) => name === "student: rad")!.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  const tables = editor.locator('[data-atom="table"]');
  await expect(tables).toHaveCount(2);
  await skipGuide(page);

  const pictures = editor.locator("[data-image] canvas");
  const draw = async (table: number, name: string) => {
    await tables.nth(table).locator("td").first().click({ button: "right" });
    await page.getByRole("menuitem", { name }).click();
  };
  await draw(1, "Grafikon iz tablice: krug");
  await expect(pictures).toHaveCount(1);
  await expect(pictures.first()).toHaveAttribute("aria-description", /Tramvaj: 45 %/u);
  await draw(0, "Grafikon iz tablice: točke");
  await expect(pictures).toHaveCount(2);
  await expect(pictures.first()).toHaveAttribute("width", "1200");
  await expect(pictures.first()).toHaveAttribute("aria-description", /Bodovi/u);
  await expect(pictures.last()).toHaveAttribute("width", "1200");

  // The picture of one kind offers all four, so a chart can be redrawn as any of them.
  await pictures.first().click();
  const kinds = page.getByRole("group", { name: "Vrsta grafikona (iz Tablice 1)" });
  for (const kind of ["stupce", "liniju", "točke", "krug"]) {
    await expect(kinds.getByRole("button", { name: `Osvježi kao ${kind}` })).toBeVisible();
  }

  if (process.env.SNIMKE) {
    for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]] as const) {
      await page.setViewportSize({ width, height });
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        for (const [index, name] of ["tocke", "krug"].entries()) {
          await pictures.nth(index).scrollIntoViewIfNeeded();
          await pictures.nth(index).click();
          await page.screenshot({ path: `../../docs/snimke/ED-POB-140/${name}-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
        }
      }
    }
  }
});
