"use client";

// R-190: a citation's purpose is offered only when the server takes it. A server older than API 1.524.0 refuses a
// document with the field, so until the public health answer says otherwise, the field is not there.
import { useEffect, useState } from "react";

import { createApi } from "@/client/api";

const SINCE = [1, 524] as const;

export function takesPurpose(apiVersion: unknown): boolean {
  const match = typeof apiVersion === "string" ? /^(\d+)\.(\d+)\.\d+$/u.exec(apiVersion) : null;
  if (!match) return false;
  const [major, minor] = [Number(match[1]), Number(match[2])];
  return major > SINCE[0] || (major === SINCE[0] && minor >= SINCE[1]);
}

let accepted: Promise<boolean> | null = null;

/** One read per page; a failed read is forgotten, so the next window asks again. */
function read(): Promise<boolean> {
  accepted ??= createApi()("platform.health.get", { params: undefined, query: undefined, body: undefined })
    .then((answer) => {
      if (!answer.ok) accepted = null;
      return answer.ok && takesPurpose(answer.body.apiVersion);
    }, () => { accepted = null; return false; });
  return accepted;
}

export function forgetPurposeAnswer(): void {
  accepted = null;
}

export function usePurposeAccepted(inSchema: boolean): boolean {
  const [yes, setYes] = useState(false);
  useEffect(() => {
    if (!inSchema) return;
    let live = true;
    void read().then((value) => { if (live) setYes(value); });
    return () => { live = false; };
  }, [inSchema]);
  return inSchema && yes;
}
