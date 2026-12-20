import { expect, installDefaultRoutes, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { settle } from "./a11y/check";
import { DOKUMENT_T1 } from "../test-fakes/viz-predaja";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

async function open(page: Page, role: "student" | "teacher" | "sample") {
  await page.setViewportSize({ width: 1440, height: 844 });
  if (role === "sample") {
    await page.goto("/aplikacija/ogledni-rad");
    await expect(page.locator("#writing h2").first()).toBeVisible();
    return;
  }
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", route => {
    const req = route.request();
    const result = server.answer(role, req.method(), new URL(req.url()).pathname, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  if (role === "teacher") {
    await page.goto(`/aplikacija/nastavnik/rad/${DOKUMENT_T1}`);
    await expect(page.locator("header[data-teacher-live]")).toBeVisible();
  } else {
    await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
    await expect(page.locator("article[data-pages=paper] .ProseMirror")).toBeVisible();
    await skipGuide(page);
  }
}

// Compare the default manuscript, its title and the
// shared controls, independently of content, role-specific actions and line wrapping.
async function measure(page: Page, sample: boolean) {
  return page.locator("[data-work-scroll] > [data-sheet-theme]").evaluate((el, sample) => {
    const { left, top, width } = el.getBoundingClientRect();
    const header = document.querySelector(sample ? "#head" : "[data-work-experience] > [data-editor-chrome]")!;
    const toolbar = document.querySelector(sample ? "#tools" : "[data-above-sheet]")!;
    const dock = document.querySelector(sample ? "#dock" : '[data-student-dock=""]');
    const head = header.getBoundingClientRect(), tools = toolbar.getBoundingClientRect();
    const foot = dock?.getBoundingClientRect();
    const paper = getComputedStyle(el);
    const title = el.querySelector("[data-work-title]")!;
    const titleBox = title.getBoundingClientRect();
    const type = getComputedStyle(title);
    return {
      geometry: {
        left, top, width, titleLeft: titleBox.left, titleTop: titleBox.top, headerTop: head.top, headerHeight: head.height, headerWidth: head.width,
        toolsTop: tools.top, toolsHeight: tools.height,
        dockHeight: foot?.height ?? 0, dockWidth: foot?.width ?? 0,
        dockBottom: foot?.height ? window.innerHeight - foot.bottom : 0,
      },
      style: {
        boxSizing: paper.boxSizing, maxWidth: paper.maxWidth, background: paper.backgroundColor,
        titleFont: type.fontFamily, titleSize: type.fontSize, titleWeight: type.fontWeight, titleColor: type.color,
        headerFont: getComputedStyle(header).fontFamily,
        toolFont: getComputedStyle(toolbar).fontFamily,
      },
    };
  }, sample);
}

test("paper, header, toolbar and dock follow the sample across draft breakpoints", async ({ context }, info) => {
  test.setTimeout(120_000);
  const reference = new Map<number, Awaited<ReturnType<typeof measure>>>();
  for (const role of ["sample", "student", "teacher"] as const) {
    // Release the previous editor, its route handlers and its clock before switching roles.
    const page = await context.newPage();
    await installDefaultRoutes(page);
    await open(page, role);
    for (const width of [1440, 921, 920, 761, 760, 641, 640, 390, 381, 380, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(async () => { await document.fonts.ready; });
      await settle(page);
      const metrics = await measure(page, role === "sample");
      if (role === "sample") reference.set(width, metrics);
      else {
        const expected = reference.get(width)!;
        for (const key of Object.keys(expected.geometry) as (keyof typeof expected.geometry)[]) {
          expect.soft(Math.abs(metrics.geometry[key] - expected.geometry[key]), `${role} ${width} ${key}`).toBeLessThanOrEqual(1);
        }
        expect.soft(metrics.style, `${role} ${width} shared styles`).toEqual(expected.style);
      }
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `${role} ${width} overflow`).toBeLessThanOrEqual(width);
      if ([1440, 390, 320].includes(width)) {
        await page.screenshot({ path: info.outputPath(`${role}-${width}.png`), animations: "disabled" });
      }
    }
    await page.close();
  }
});
