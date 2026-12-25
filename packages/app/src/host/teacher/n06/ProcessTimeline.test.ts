import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FAKE_SUMMARY } from "../n10/fake-port";
import ProcessTimeline from "./ProcessTimeline";
import { workFrameMessages as text } from "./messages.hr";

const summary = { kind: "ok", summary: FAKE_SUMMARY } as const;
const draw = (summaryHref = "/w/sazetak") =>
  renderToStaticMarkup(h(ProcessTimeline, { documentId: "d1", summary, replayHref: "/w/reprodukcija", summaryHref }));

describe("ProcessTimeline on the live work (Daniel 9. 12.)", () => {
  it("keeps only the figures and the note on the live work, with a link to the whole summary", () => {
    const html = draw();
    expect(html).toContain(text.timeline);
    expect(html).toMatch(new RegExp(`<a href="/w/sazetak">${text.timelineMore}<svg[^>]*data-link-arrow="internal"`));
    expect(html).toContain(text.statSessions(2));
    expect(html).toContain(text.timelineNote);
    expect(html).not.toContain('id="odabrana-sesija"');
    // No curve on the live work: the only SVG left is the link's arrow.
    expect(html.match(/<svg/g)).toHaveLength(1);
  });
});
