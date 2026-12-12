// WEB-1805 (M11.6, D-276 NQ01, D-248, F-03): every main screen, for its role,
// passes axe without a critical or serious finding in both themes and at
// mobile width (criterion 1) and shows keyboard focus on every Tab stop
// (criterion 2). It also keeps a title of its own (WCAG 2.4.2), headings that
// never skip a level (1.3.1), a first Tab stop that skips to the content
// (2.4.1, VIZ-WCAG N3/N4) and reflows at 320 px (WCAG 1.4.10). One page load
// per screen, each check a step, so the pass runs with the app's e2e. Over the
// fake server of the "puno" scenario (VIZ-WCAG-LAZNI): every read answers from
// the contract's vectors, so axe sees each screen with its data, not its
// "cannot be read" state. Invented data only.
// WEB-CI-BRZINA: the checks are in screens-checks.ts; this file declares the
// even screens of SCREENS and screens-2.spec.ts the odd ones.
import { test } from "@playwright/test";

import { checkScreen, screensPart } from "./screens-checks";
import { SCREENS } from "./screens";

for (const screen of screensPart(SCREENS, 0)) {
  test(`${screen.name}: axe A/AA, title, reflow and visible focus`, ({ page }, info) => checkScreen(page, info, screen));
}
