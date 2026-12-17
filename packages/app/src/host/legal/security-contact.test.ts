// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../scripts/forbidden-terms/terms.ts";
import { publicPage } from "../../routes";
import { InfoPage } from "../public/pages/InfoPage";
import {
  ACKNOWLEDGE_WORKING_DAYS, ASSESSMENT_WORKING_DAYS, SECURITY_CONTACT_ADDRESS, SECURITY_CONTACT_PATH, securityContactPage,
} from "./security-contact";

const file = readFileSync(join(import.meta.dirname, "../../../public/.well-known/security.txt"), "utf8");
const field = (name: string) => [...file.matchAll(new RegExp(`^${name}: (.+)$`, "gm"))].map((m) => m[1]);

describe("security.txt (RFC 9116, SIG-PRIJAVA-RANJIVOSTI)", () => {
  it("has the required Contact and Expires fields, and Contact is the shared address, not a personal one", () => {
    expect(field("Contact")).toEqual([`mailto:${SECURITY_CONTACT_ADDRESS}`]);
    expect(file).not.toMatch(/(gmail|outlook|hotmail)\./i);
    const [expires] = field("Expires");
    expect(expires).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    expect(Date.parse(expires ?? "")).toBeGreaterThan(Date.now());
  });

  it("states the response times and points to the policy page and the canonical address", () => {
    expect(file).toMatch(new RegExp(`${ACKNOWLEDGE_WORKING_DAYS} working days`));
    expect(file).toMatch(new RegExp(`${ASSESSMENT_WORKING_DAYS} working days`));
    expect(field("Policy")).toEqual([expect.stringContaining(SECURITY_CONTACT_PATH)]);
    expect(field("Canonical")).toEqual(["https://ductura.org/.well-known/security.txt"]);
  });
});

describe("the public page Sigurnosni kontakt", () => {
  const html = renderToStaticMarkup(createElement(InfoPage, { page: securityContactPage }));

  it("is a public route that reads no session", () => {
    expect(publicPage(SECURITY_CONTACT_PATH)?.label).toBe("Sigurnosni kontakt");
    expect(publicPage(`${SECURITY_CONTACT_PATH}-nepostojeca`)).toBeNull();
  });

  it("shows the shared address and the response times, and no other address", () => {
    expect(html).toContain(`mailto:${SECURITY_CONTACT_ADDRESS}`);
    expect(html).toContain(`${ACKNOWLEDGE_WORKING_DAYS} radnih dana`);
    expect(html).toContain(`${ASSESSMENT_WORKING_DAYS} radnih dana`);
    expect([...new Set(html.match(/[\w.+-]+@[\w.-]+\.\w+/g))]).toEqual([SECURITY_CONTACT_ADDRESS]);
  });

  it("uses no forbidden term", () => {
    expect(findForbiddenTerms(html.replace(/<[^>]+>/g, " "))).toEqual([]);
  });
});
