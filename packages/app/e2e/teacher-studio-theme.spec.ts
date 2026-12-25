import { expect, test } from "./fixtures/test";

// Studio follows the app theme while it stays open, e.g. when "system" follows the OS.
test("an open Studio follows a theme change from the app", async ({ page }) => {
  const shell = "/aplikacija/teacher-studio-theme";
  await page.route("**" + shell, route => route.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await page.goto(shell);
  await page.evaluate(() => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:none";
    frame.sandbox.add("allow-scripts");
    frame.src = "/aplikacija/studio60/studio.html";
    window.addEventListener("message", event => {
      if (event.source !== frame.contentWindow || event.data?.type !== "studio-ready") return;
      const port = event.ports[0]!;
      window.addEventListener("app-theme", event => port.postMessage({ type: "studio-theme", theme: (event as CustomEvent<string>).detail }));
      port.postMessage({
        type: "studio-init", title: "Test", status: "ready", theme: "dark",
        blocks: [{ id: "a", text: "Biljke rastu na svjetlu." }], sources: [], notes: {},
      });
    });
    document.body.appendChild(frame);
  });
  const root = page.frameLocator("iframe").locator("html");
  // studio.html carries data-theme="dark" statically, so wait for the init message (it sets data-paper) before the theme events.
  await expect(root).toHaveAttribute("data-paper", "light");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("app-theme", { detail: "light" })));
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("app-theme", { detail: "anything" })));
  await expect(root).toHaveAttribute("data-theme", "dark");
});
