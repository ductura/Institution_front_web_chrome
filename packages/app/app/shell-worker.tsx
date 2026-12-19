"use client";

import { useEffect } from "react";

import { registerShellWorker } from "../../../src/client/shell-cache";

/**
 * NF-S-OFFLINE-WEB-1: registers the shell service worker (public/sw.js) once the page has loaded. Only a
 * production build: `next dev` serves changing files under the same names, which a kept copy would hold back.
 */
export function ShellWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    registerShellWorker();
  }, []);
  return null;
}
