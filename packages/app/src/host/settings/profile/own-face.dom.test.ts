// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { announceFace, useOwnFace, type OwnFace } from "./own-face";
import type { PhotoPort } from "./photo";
import type { PresencePort } from "./presence";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

const PHOTO = { url: `/api/v1/me/profile-photo/${"c".repeat(64)}`, updatedAt: "2026-12-01T10:00:00.000Z" };
const presence: PresencePort = { read: async () => ({ kind: "ready", status: "busy" }), save: async (status) => ({ kind: "saved", status }) };
const photo: PhotoPort = { read: async () => ({ kind: "ready", photo: PHOTO }), save: async () => ({ kind: "failed" }), remove: async () => ({ kind: "failed" }) };
const broken = { presence: { ...presence, read: async () => ({ kind: "unavailable" as const }) }, photo: { ...photo, read: async () => ({ kind: "unavailable" as const }) } };

let seen: OwnFace | null = null;
function Probe({ signedIn, ports }: { signedIn: boolean; ports: { presence: PresencePort; photo: PhotoPort } }) {
  seen = useOwnFace(signedIn, ports);
  return null;
}
const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const mount = async (signedIn: boolean, ports: { presence: PresencePort; photo: PhotoPort }) => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(createElement(Probe, { signedIn, ports })));
  await flush();
};

it("čita stanje i sliku čim je osoba prijavljena i čuje promjene sa stranice postavki", async () => {
  await mount(true, { presence, photo });
  expect(seen).toEqual({ status: "busy", photo: PHOTO });
  await act(async () => { announceFace({ status: "away" }); });
  expect(seen?.status).toBe("away");
  await act(async () => { announceFace({ photo: null }); });
  expect(seen).toEqual({ status: "away", photo: null });
});
it("bez prijave ništa ne čita; neuspjelo čitanje ostavlja avatar bez stanja i slike", async () => {
  await mount(false, { presence, photo });
  expect(seen).toEqual({ status: null, photo: null });
  act(() => root?.unmount()); root = null; document.body.replaceChildren();
  await mount(true, broken);
  expect(seen).toEqual({ status: null, photo: null });
});
