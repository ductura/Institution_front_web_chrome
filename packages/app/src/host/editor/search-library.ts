import { createApi, libraryLookup, type LibraryHit } from "../../../../../src/client/api";
import { currentRequestHeaders, institutionServerUrl, serverTransport } from "../../../../../src/client/server";

export async function searchLibrary(input: string): Promise<LibraryHit[] | null> {
  const token = process.env.LIBRARY_READ_TOKEN;
  if (!token || typeof input !== "string" || input.trim().length < 3 || input.length > 240) return null;
  try {
    const cookie = (await currentRequestHeaders())?.get("cookie");
    if (!cookie) return null;
    const call = createApi({ baseUrl: institutionServerUrl(), fetchImpl: serverTransport(cookie) });
    const me = await call("profile.me.get", { params: undefined, query: undefined, body: undefined });
    if (!me.ok) return null;
    return await libraryLookup(input, token);
  } catch { return null; }
}
