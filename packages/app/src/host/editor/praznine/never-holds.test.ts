// NOVO-4: a mark left for later never stops the submission (the server does not look for it), so no text the student
// reads about it may say that it does. When D-129 is built, the texts must follow the assignment's setting.
import { describe, expect, it } from "vitest";

import { citationMessagesHr } from "../../../../../../src/components/editor/citations/messages.hr";
import { assistHr } from "../assist/messages.hr";
import { marksHr } from "../marks/messages.hr";
import { provjeraHr } from "../right/messages.hr";
import { uputeHr } from "../right/upute-model";

const said = (value: unknown): string => JSON.stringify(value, (_, v) => (typeof v === "function" ? String(v) : v));

describe("the marks left for later", () => {
  it.each([["provjera", provjeraHr], ["marks", marksHr], ["assist", assistHr], ["upute", uputeHr], ["citations", citationMessagesHr]])(
    "never stop the submission in %s", (_, texts) => {
      expect(said(texts)).not.toMatch(/ne može predati|Blokira predaju|Obvezno prije predaje|stavk\w+ blokira/);
    });
});
