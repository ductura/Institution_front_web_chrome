import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { publicVerificationHr as t } from "@/components/public-verification/messages.hr";
import { metadata } from "../../../../app/(host)/provjera/page";
import { HostContext, type HostValue } from "../../context";
import VerifyPage from "./VerifyPage";

const HOST = { base: "/aplikacija" } as unknown as HostValue;

describe("/provjera as served", () => {
  it("draws the whole form without signing in, one link home, and a form that cannot send the code in an address", () => {
    const html = renderToStaticMarkup(h(HostContext.Provider, { value: HOST }, h(VerifyPage)));
    expect(html).toContain("<h1");
    for (const text of [t.title, t.receiptId, t.fingerprint, t.submit]) expect(html).toContain(text);
    expect([...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1])).toEqual(["/aplikacija/"]);
    expect(html).not.toMatch(/\s(?:action|name)=/);
  });

  it("sends no referrer from the page", () => {
    expect(metadata.referrer).toBe("no-referrer");
  });
});
