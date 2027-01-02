// @vitest-environment jsdom
// OC-26: the unpublished text of one work in this tab. Invented text only.
import { afterEach, describe, expect, it } from "vitest";

import { keepPublicationDraft, readPublicationDraft } from "./publication-draft";

const draft = { bound: "s1", text: "Tekst.", ticked: new Set(["k1"]), texts: new Map([["k2", "Zato."]]), excluded: new Set(["k2"]) };

describe("publication draft", () => {
  afterEach(() => sessionStorage.clear());

  it("returns the texts alone under another rubric version", () => {
    keepPublicationDraft("d1", 1, draft);
    expect(readPublicationDraft("d1", 1)).toEqual(draft);
    expect(readPublicationDraft("d1", 2)).toEqual({ ...draft, ticked: new Set(), excluded: new Set() });
    expect(readPublicationDraft("d2", 1)).toBeNull();
  });

  it("keeps nothing of an emptied form and drops what it cannot read", () => {
    keepPublicationDraft("d1", 1, draft);
    keepPublicationDraft("d1", 1, { bound: null, text: " ", ticked: new Set(), texts: new Map([["k1", ""]]), excluded: new Set() });
    expect(sessionStorage.length).toBe(0);
    sessionStorage.setItem("ductura.publication-draft:d1", "{");
    expect(readPublicationDraft("d1", 1)).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });
});
