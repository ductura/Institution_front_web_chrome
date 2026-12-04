// ED-CIJELI: with the Izvori list as children, the proofs are drawn in the source's opened row (prototype proofs.js srcOpen)
// and the mentor's requests by the list; the panel has no list of its own then.
import { createElement, useContext } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SourceExtrasContext } from "../panel/source-extras";
import { proofsHr as t } from "./messages.hr";
import { SourceProofsPanel } from "./SourceProofsPanel";

const S1 = "00000001-aaaa-4bbb-8ccc-ddddeeeeffff";
const sources = [{ id: S1, label: "Izmišljenić (2021)" }];

function Row({ id }: { id: string }) {
  const extras = useContext(SourceExtrasContext);
  return createElement("div", { "data-row": id }, extras.requests, extras.row?.(id), extras.attach ? "can-attach" : "read-only");
}

const render = (editable: boolean) => renderToStaticMarkup(createElement(SourceProofsPanel, {
  sources, citations: [], editable, deps: {} as never, requests: createElement("p", null, "izmišljeni zahtjev"),
}, createElement(Row, { id: S1 })));

describe("ED-CIJELI proofs in the source's row", () => {
  it("gives the list the row's proofs, the requests and the capture, without a list of its own", () => {
    const html = render(true);
    expect(html).toContain(`data-source-proofs="${S1}"`);
    expect(html).toContain("izmišljeni zahtjev");
    expect(html).toContain("can-attach");
    expect(html).toContain(`>${t.camera}<`);
    expect(html).toContain(`>${t.pdf}<`);
    expect(html).not.toContain(`<h2`);
    expect(html).not.toContain(`<h3>${sources[0]?.label}</h3>`);
  });

  it("a reader gets no capture buttons and no Priloži", () => {
    const html = render(false);
    expect(html).toContain("read-only");
    expect(html).not.toContain(`>${t.camera}<`);
  });
});
