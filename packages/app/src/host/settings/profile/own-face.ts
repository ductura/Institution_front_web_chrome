"use client";

import { useEffect, useState } from "react";

import { photoPort, type PhotoPort, type ProfilePhoto } from "./photo";
import { presencePort, type PresencePort, type PresenceStatus } from "./presence";

/** What the avatar of the shell shows of the signed-in person: the state and the picture, each null until the server says. */
export type OwnFace = { readonly status: PresenceStatus | null; readonly photo: ProfilePhoto | null };
const EMPTY: OwnFace = { status: null, photo: null };

/** The settings page tells the shell at once what the server kept, so the avatar changes without a reload. */
export const FACE_EVENT = "ductura:own-face";
export function announceFace(change: Partial<OwnFace>): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<Partial<OwnFace>>(FACE_EVENT, { detail: change }));
}

/**
 * The avatar's own state and picture, read once the person is signed in. A read that fails leaves the avatar as it was (the
 * initials, no corner light): the shell never shows a state the server did not give.
 */
export function useOwnFace(signedIn: boolean, ports: { presence?: PresencePort; photo?: PhotoPort } = {}): OwnFace {
  const [face, setFace] = useState<OwnFace>(EMPTY);
  const { presence, photo } = ports;
  useEffect(() => {
    if (!signedIn) {
      setFace(EMPTY);
      return;
    }
    let live = true;
    void (presence ?? presencePort()).read().then((read) => {
      if (live && read.kind === "ready") setFace((now) => ({ ...now, status: read.status }));
    });
    void (photo ?? photoPort()).read().then((read) => {
      if (live && read.kind === "ready") setFace((now) => ({ ...now, photo: read.photo }));
    });
    const heard = (event: Event) => setFace((now) => ({ ...now, ...(event as CustomEvent<Partial<OwnFace>>).detail }));
    window.addEventListener(FACE_EVENT, heard);
    return () => {
      live = false;
      window.removeEventListener(FACE_EVENT, heard);
    };
  }, [signedIn, presence, photo]);
  return face;
}
