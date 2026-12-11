import { createHash } from "node:crypto";
import { REVISION_ZERO_JCS } from "../../editor-core/src/document/document/revision-zero";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { expect, test, type Page } from "./fixtures/test";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5b";
const OTHER = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e2b";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e2a";
const DOC = "izmisljeni-objavljeni-rad";
const TITLE = "Izmišljeni seminar o planinskim stazama";
const TEXT = "Objavljena rečenica iz izmišljenog rada.";
const DUE = "2099-12-15T22:59:00.000Z";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;
const IMAGE_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAJ0lEQVR4nGMUsWliwAaYsIoyMDCwQKizTSfhQsZ15vh0kC7BSLKrAHAwBLWbt8npAAAAAElFTkSuQmCC";
const OTHER_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGOskDNnwAaYsIoOWgkApdcA3Ulim64AAAAASUVORK5CYII=";
const IMAGE_BYTES = Buffer.from(IMAGE_PNG, "base64");
const IMAGE_HASH = createHash("sha256").update(IMAGE_BYTES).digest("hex");
const ATTACHMENT = "ffffffff-ffff-4fff-8fff-ffffffffffff";

async function server(page: Page, { noticeFirst = false, listed = ID, image }: {
  noticeFirst?: boolean; listed?: string; image?: "ready" | "unattached" | "missing" | "wrong-hash" | "wrong-bytes";
} = {}) {
  const live: { method: string; path: string }[] = [];
  const imageReads: string[] = [];
  const submittedV4 = image !== undefined;
  let workReads = 0;
  const state = submittedV4 ? "submitted" : "in_progress";
  const editorWrites: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/evidence/") && !["GET", "HEAD"].includes(request.method())) editorWrites.push(path);
  });
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: {
      roles: ["student"], institution: { slug: "izmisljeni-fakultet", displayName: "Izmišljeni fakultet" },
      displayName: null, journalScope: "b".repeat(64), sessionTag: "a".repeat(64),
    },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Izmišljeni kolegij", assignments: [{ id: ID, title: TITLE, dueAt: DUE, noticeFirst }] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: state }] },
  }));
  await page.route("**/api/v1/student/works", (route) => {
    workReads += 1;
    return route.fulfill({ json: { works: [{
      workId: DOC, assignmentId: listed, assignmentTitle: TITLE, courseId: COURSE, courseName: "Izmišljeni kolegij",
      academicYear: "2099/2100", dueAt: DUE, revision: 1, state, submittedAt: submittedV4 ? DUE : null, language: "hr", workKind: "text",
    }] } });
  });
  const doc = JSON.parse(REVISION_ZERO_JCS);
  doc.nodes[0].children = [{ type: "text", text: TEXT, marks: [] }];
  const body = canonicalizeJcs(image === undefined ? doc : { ...FIXTURE_V4, nodes: FIXTURE_V4.nodes.map((node) => {
    if (node.type !== "image") return node;
    const { attachmentId: _id, attachmentSha256: _hash, crop: _crop, ...label } = node;
    return image === "unattached" ? label : {
      ...label, attachmentId: ATTACHMENT, attachmentSha256: IMAGE_HASH,
      crop: { left: 25, top: 25, right: 25, bottom: 25 },
    };
  }) });
  const etag = `"${createHash("sha256").update(body).digest("hex")}"`;
  await page.route("**/api/v1/work-attachments/**", (route) => {
    imageReads.push(new URL(route.request().url()).pathname);
    if (image === "missing") return route.fulfill({ status: 404, json: { code: "not_found" } });
    const bytes = image === "wrong-bytes" ? Buffer.from(OTHER_PNG, "base64") : IMAGE_BYTES;
    return route.fulfill({ json: {
      attachmentId: ATTACHMENT, attachmentSha256: image === "wrong-hash" ? "0".repeat(64) : IMAGE_HASH,
      imageBase64: bytes.toString("base64"), mediaType: "image/png", byteSize: bytes.length, pixelWidth: 8, pixelHeight: 8,
    } });
  });
  await page.route("**/api/v1/live/**", (route) => {
    const request = route.request();
    live.push({ method: request.method(), path: new URL(request.url()).pathname });
    return route.fulfill({
      body, contentType: "application/json", headers: submittedV4 ? { etag, "ductus-live-state": "submitted" } : { etag },
    });
  });
  return { live, editorWrites, imageReads, reads: () => workReads };
}

for (const width of [1440, 400]) {
  test(`teacher preview at ${width} px shows the student's published text without opening the editor`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const read = await server(page);
    await page.goto(`${PATH}/kako-vidi-nastavnik`);
    const sheet = page.locator('[role="document"]');
    await expect(sheet).toContainText(TEXT);
    await expect(page.getByRole("heading", { name: TITLE, exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Kako vidi nastavnik" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("main#sadrzaj")).toHaveCount(1);
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(read.live.length).toBeGreaterThan(0);
    expect(read.live.every(({ method, path }) => method === "GET" && path === `/api/v1/live/${DOC}`)).toBe(true);
    expect(read.editorWrites.filter((path) => /\/open(?:\/|$)|\/commit(?:\/|$)/.test(path))).toEqual([]);
    await page.getByRole("link", { name: "Pisanje", exact: true }).press("Enter");
    await expect(page).toHaveURL(new RegExp(`${PATH}$`));
  });
}

test("the student preview renders rich blocks of a verified submitted V4 work", async ({ page }) => {
  const read = await server(page, { image: "ready" });
  await page.goto(`${PATH}/kako-vidi-nastavnik`);
  const sheet = page.locator('[role="document"]');
  await expect(sheet.getByRole("heading", { name: "Kućno kompostiranje" })).toBeVisible();
  await expect(sheet.getByRole("table")).toBeVisible();
  // Dio 0: the sheet is the writing editor read only, so the picture is drawn by its image view, whole as the student
  // sees it while writing (the editor draws no crop); the pixel at (2, 2) is the one the cropped view drew at (0, 0).
  await sheet.locator("[data-image]").scrollIntoViewIfNeeded();
  const image = sheet.getByRole("img", { name: "Kompostište u dvorištu" });
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute("width", "8");
  await expect(image).toHaveAttribute("height", "8");
  expect(await image.evaluate((canvas: HTMLCanvasElement) =>
    [...canvas.getContext("2d")!.getImageData(2, 2, 1, 1).data])).toEqual([225, 190, 75, 255]);
  expect(read.imageReads).toEqual([`/api/v1/work-attachments/${ATTACHMENT}`]);
  await expect(sheet.locator('[contenteditable="true"]')).toHaveCount(0);
});

for (const image of ["unattached", "missing", "wrong-hash", "wrong-bytes"] as const) {
  test(`the submitted preview keeps the image caption when the attachment is ${image}`, async ({ page }) => {
    const read = await server(page, { image });
    await page.goto(`${PATH}/kako-vidi-nastavnik`);
    const figure = page.locator('[role="document"] [data-image]');
    await figure.scrollIntoViewIfNeeded();
    await expect(figure.getByText("Slika: Kompostište u dvorištu")).toBeVisible();
    // Bytes that do not hash to the recorded attachment are never drawn (wrong-bytes), as before.
    await expect(figure.getByText(image === "unattached" ? "Slika još nije priložena."
      : image === "missing" ? "Slika nije pronađena." : "Slika se trenutno ne može prikazati.")).toBeVisible();
    await expect(figure.getByRole("img")).toHaveCount(0);
    expect(read.imageReads).toEqual(image === "unattached" ? [] : [`/api/v1/work-attachments/${ATTACHMENT}`]);
  });
}

test("the notice takes precedence over reading the published text", async ({ page }) => {
  const read = await server(page, { noticeFirst: true });
  await page.goto(`${PATH}/kako-vidi-nastavnik`);
  await expect(page).toHaveURL(new RegExp(`/student/zadatak/${ID}$`));
  expect(read.reads()).toBe(0);
  expect(read.live).toEqual([]);
});

test("a document for another assignment does not become this assignment's preview", async ({ page }) => {
  const read = await server(page, { listed: OTHER });
  await page.goto(`${PATH}/kako-vidi-nastavnik`);
  await expect(page.getByText("Objavljeni tekst ovdje trenutačno nije dostupan.")).toBeVisible();
  await expect(page.locator('[role="document"]')).toHaveCount(0);
  expect(read.reads()).toBe(1);
  expect(read.live).toEqual([]);
});
