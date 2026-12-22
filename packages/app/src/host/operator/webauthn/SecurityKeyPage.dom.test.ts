// @vitest-environment jsdom
// ARH-KLJUC-TEKST-WEB: "Sigurnosni ključ" as it runs in the browser: react-dom/client over a stubbed fetch and key.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { PAGES, SECURITY_KEY, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { securityKeyMessages as t } from "./messages.hr";
import SecurityKeyPage from "./SecurityKeyPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

const bytes = (...n: number[]) => new Uint8Array(n).buffer;
const issued = { challenge: "A".repeat(43), rpId: "ductura.example.invalid", timeoutMs: 60000 };
const registration = () => Response.json({ ...issued, purpose: "registration", userHandle: "B".repeat(22) });
const assertion = () => Response.json({ ...issued, purpose: "assertion", allowCredentials: ["AQID"] });
const refusal = (status: number, code: string) => () => Response.json({ code }, { status });

/** Mounts the page, presses the button and returns what the page then announces as an error. */
async function press(name: string, replies: (() => Response)[]): Promise<string | null | undefined> {
  const queue = [...replies];
  vi.stubGlobal("fetch", async () => (queue.shift() ?? refusal(500, "unexpected"))());
  const response = { clientDataJSON: bytes(4), authenticatorData: bytes(6), getAuthenticatorData: () => bytes(6), signature: bytes(8) };
  const key = async () => ({ rawId: bytes(1, 2, 3), response });
  Object.defineProperty(navigator, "credentials", { configurable: true, value: { create: key, get: key } });
  const page = PAGES.find((p) => p.path === SECURITY_KEY) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(SecurityKeyPage)));
  });
  await act(async () => { [...host!.querySelectorAll("button")].find((b) => b.textContent === name)!.click(); });
  await vi.waitFor(async () => {
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    expect(host!.querySelector("[role=alert]")).not.toBeNull();
  });
  return host.querySelector("[role=alert]")?.textContent;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  Reflect.deleteProperty(navigator, "credentials");
  vi.unstubAllGlobals();
});

it.each([
  ["dodavanje", t.register, "401", [refusal(401, "unauthorized")], t.signedOut],
  ["dodavanje", t.register, "403 zahtjeva", [refusal(403, "origin_mismatch")], t.refused],
  ["dodavanje", t.register, "403 računa", [registration, refusal(403, "forbidden")], t.registerForbidden],
  ["potvrda", t.confirm, "401", [refusal(401, "unauthorized")], t.signedOut],
  ["potvrda", t.confirm, "403 zahtjeva", [refusal(403, "cross_site")], t.refused],
  ["potvrda", t.confirm, "403 ključa", [assertion, refusal(403, "forbidden")], t.confirmForbidden],
])("%s (%s), odgovor %s: vlastita poruka", async (_what, name, _status, replies, message) => {
  expect(await press(name, replies)).toBe(message);
});

it("„morate biti prijavljeni” stoji samo u poruci za 401", async () => {
  const saying = Object.entries(t).filter(([, text]) => text.includes("morate biti prijavljeni")).map(([key]) => key);
  expect(saying).toEqual(["signedOut"]);
  await press(t.register, [registration, refusal(403, "forbidden")]);
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
});
