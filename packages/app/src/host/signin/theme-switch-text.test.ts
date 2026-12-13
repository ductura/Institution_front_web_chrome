import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { appMessagesEn, appMessagesHr } from "../../i18n/catalogue";

const source = readFileSync(fileURLToPath(new URL("./SignInScreen.tsx", import.meta.url)), "utf8");

describe("sign-in theme switch speaks the page's language (WCAG 3.1.2)", () => {
  it("passes the locale's theme labels instead of the package's Croatian default", () => {
    expect(source).toMatch(/<ThemeSwitch compact text=\{\{ theme: app\.profile\.display\.theme\.label/);
    expect(source).not.toMatch(/<ThemeSwitch compact \/>/);
  });
  it("has English theme labels that differ from the Croatian ones", () => {
    const en = appMessagesEn.profile.display.theme;
    const hr = appMessagesHr.profile.display.theme;
    expect(en.label).toBe("Frame");
    expect(en.options).toEqual({ dark: "Graphite", light: "Light" });
    expect(en.label).not.toBe(hr.label);
    expect(en.options.light).not.toBe(hr.options.light);
  });
});
