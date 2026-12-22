/**
 * Ties that already stood in the editor and in teacher/n06 when the check came in. This list only gets shorter:
 * a new tie is fixed in the CSS. The first two pairs win one way on one screen and the other way on another,
 * because the two screens load the same files in a different order.
 */
const TOOL = '.row button:not(dialog *, [role="dialog"] *, [role="toolbar"] *, [role="menu"] *, [role="menuitem"], [data-guide] *)';
const COUNTER = '.counters :is(button[data-counter], button[data-tool="send"])';

export const KNOWN: readonly { wins: string; loses: string }[] = [
  { wins: TOOL, loses: COUNTER }, { wins: COUNTER, loses: TOOL },
  { wins: ".deadlines", loses: ".stack" }, { wins: ".stack", loses: ".deadlines" },
  { wins: ".rpd", loses: ".details" },
  { wins: ".review button", loses: ".actions button" },
  { wins: ".fold > summary", loses: ".review summary" },
  // Fixed in packages/ui by the design branch; these three lines leave the list when that branch lands.
  { wins: ".filters", loses: ".seg" },
  { wins: ".sort", loses: ".field" },
  { wins: ".izbTheme", loses: ".frame" },
  // Fixed on claude/arh-e6-izravno-uredivanje; these three lines leave the list when that branch lands.
  { wins: ".dense p", loses: ".end p" },
  { wins: ".control[data-wide]", loses: ".pair > .kind" },
  { wins: ".pin.pin", loses: ".actions > :not(.more, .open)" },
];
