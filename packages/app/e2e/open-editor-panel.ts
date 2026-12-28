import type { Page } from "@playwright/test";

/** Opt in before navigation only for tests that exercise an already pinned panel.
 * Keep the phone's drawer and any choice made during the test, including closing the panel. */
export async function startWithEditorPanel(page: Page) {
  if ((page.viewportSize()?.width ?? 0) <= 920) return;
  await page.addInitScript(() => {
    if (window !== window.top || !location.pathname.includes("/student/radni-prostor/")) return;
    const key = "ductura.editor.sides.v1";
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify({ panel: true }));
  });
}
