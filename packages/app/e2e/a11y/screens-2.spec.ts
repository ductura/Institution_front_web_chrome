// WEB-1805, second half (WEB-CI-BRZINA): the odd screens of SCREENS, with the
// checks of screens-checks.ts; screens.spec.ts declares the even ones.
import { test } from "@playwright/test";

import { checkScreen, screensPart } from "./screens-checks";
import { SCREENS } from "./screens";

for (const screen of screensPart(SCREENS, 1)) {
  test(`${screen.name}: axe A/AA, title, reflow and visible focus`, ({ page }, info) => checkScreen(page, info, screen));
}
