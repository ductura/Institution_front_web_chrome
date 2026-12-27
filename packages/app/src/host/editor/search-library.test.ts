import { afterEach, expect, it, vi } from "vitest";
import { searchLibrary } from "./search-library";
const auth = vi.hoisted(() => vi.fn());
vi.mock("../../../../../src/client/api", async (original) => ({ ...await original<object>(), createApi: () => auth }));
vi.mock("../../../../../src/client/server", () => ({
  currentRequestHeaders: async () => new Headers({cookie: "session=test"}),
  institutionServerUrl: () => "https://institution.test", serverTransport: () => undefined,
}));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("does not send an anonymous query", async () => {
  vi.stubEnv("LIBRARY_READ_TOKEN", "test");
  const remote = vi.fn();
  vi.stubGlobal("fetch",remote);
  auth.mockResolvedValueOnce({ok:false});
  expect(await searchLibrary("Zagreb")).toBeNull();
  expect(remote).not.toHaveBeenCalled();
});
it("sends only an explicit search term and returns bibliographic fields", async () => {
  vi.stubEnv("LIBRARY_READ_TOKEN","test");
  const row = {title:"Rad",authors:"Autor",url:"https://hrcak.srce.hr/1",doi:""};
  const remote = vi.fn().mockResolvedValue(Response.json([{...row,excerpt:"tekst"},{...row,url:"javascript:test"}]));
  vi.stubGlobal("fetch",remote);
  auth.mockResolvedValueOnce({ok:true});
  expect(await searchLibrary(" Zagreb ")).toEqual([row]);
  expect(remote.mock.calls[0]?.[1].body).toBe('{"q":"Zagreb"}');
  expect(remote.mock.calls[0]?.[1].headers).not.toHaveProperty("cookie");
});
