"use server";

import { createApi } from "../../../../../src/client/api";
import { currentRequestHeaders, institutionServerUrl, serverTransport } from "../../../../../src/client/server";

export type LibraryHit = { title: string; url: string; authors: string; doi: string };

export async function searchLibrary(input: string): Promise<LibraryHit[] | null> {
  const token = process.env.LIBRARY_READ_TOKEN;
  if (!token || typeof input !== "string" || input.trim().length < 3 || input.length > 240) return null;
  try {
    const cookie = (await currentRequestHeaders())?.get("cookie");
    if (!cookie) return null;
    const call = createApi({ baseUrl: institutionServerUrl(), fetchImpl: serverTransport(cookie) });
    const me = await call("profile.me.get", { params: undefined, query: undefined, body: undefined });
    if (!me.ok) return null;
    const response = await fetch("https://ductura-library-26358956.onrender.com/v1/search", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ q: input.trim() }),
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!Array.isArray(data)) return null;
    const hits: LibraryHit[] = [];
    for (const row of data.slice(0, 12)) {
      if (typeof row?.title !== "string" || typeof row.url !== "string" || !row.url.startsWith("https://")) continue;
      hits.push({ title: row.title, url: row.url, authors: typeof row.authors === "string" ? row.authors : "",
        doi: typeof row.doi === "string" ? row.doi : "" });
    }
    return hits;
  } catch { return null; }
}
