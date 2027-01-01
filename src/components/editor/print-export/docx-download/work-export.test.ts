import { describe, expect, it, vi } from "vitest";

import { offersExportChoice, offersExportLists, requestPlainPdf, requestWorkDocx } from "../../../../client/work-export";

const type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const snapshotSha256 = "1234567890ab" + "c".repeat(52);

describe("requestWorkDocx", () => {
  it("requests the exact saved revision and reads the DOCX and snapshot fingerprint", async () => {
    const signal = new AbortController().signal;
    const request = vi.fn(async () => new Response("Ogledni rad", {
      headers: { "Content-Type": type, "X-Export-Snapshot-Sha256": snapshotSha256 },
    }));

    const result = await requestWorkDocx("demo/rad", "42", signal, request);

    expect(request).toHaveBeenCalledExactlyOnceWith("/api/v1/works/demo%2Frad/export?format=docx&versionId=42",
      expect.objectContaining({ method: "GET", headers: { Accept: type }, signal }));
    expect(result).toMatchObject({ ok: true, snapshotSha256 });
    if (result.ok) expect(await result.blob.text()).toBe("Ogledni rad");
  });

  it("asks the route with uncited sources, which takes no format", async () => {
    const request = vi.fn(async () => new Response(null, { status: 422 }));
    await requestWorkDocx("rad", "42", new AbortController().signal, request, "a,b");
    expect(request).toHaveBeenCalledExactlyOnceWith("/api/v1/works/rad/export/with-uncited?uncited=a%2Cb&versionId=42", expect.anything());
  });

  it.each([[401, "signedOut"], [404, "notFound"], [422, "invalidRequest"], [503, "unavailable"], [500, "downloadFailed"]] as const)("maps HTTP %i to %s", async (status, reason) => {
    const request = async () => new Response(null, { status });
    await expect(requestWorkDocx("demo-rad", "42", new AbortController().signal, request))
      .resolves.toEqual({ ok: false, reason });
  });
});

describe("ED-POB-115: the choice of marker colors", () => {
  const signal = new AbortController().signal;
  const answer = (status: number) => vi.fn(async () => new Response(null, { status }));

  it("asks the choice route for a file without the colors, with the uncited sources when there are some", async () => {
    const request = answer(422);
    await requestWorkDocx("rad", "42", signal, request, undefined, true);
    await requestWorkDocx("rad", "42", signal, request, "all", true);
    expect(request.mock.calls.map((call) => (call as unknown[])[0])).toEqual([
      "/api/v1/works/rad/export/choice?highlights=none&versionId=42",
      "/api/v1/works/rad/export/choice?highlights=none&uncited=all&versionId=42",
    ]);
    await requestPlainPdf("zadatak", "rad", undefined, request);
    expect(request).toHaveBeenLastCalledWith("/api/v1/assignments/zadatak/works/rad/export/pdf/choice?highlights=none", expect.anything());
  });

  it("offers the choice only when the server refuses the unknown key, and remembers a yes", async () => {
    await expect(offersExportChoice("rad", answer(404))).resolves.toBe(false);
    await expect(offersExportChoice("rad", vi.fn(async () => { throw new TypeError("offline"); }))).resolves.toBe(false);
    const yes = answer(422);
    await expect(offersExportChoice("rad", yes)).resolves.toBe(true);
    expect(yes).toHaveBeenCalledExactlyOnceWith("/api/v1/works/rad/export/choice?probe=1", expect.anything());
    const never = answer(404);
    await expect(offersExportChoice("rad", never)).resolves.toBe(true);
    expect(never).not.toHaveBeenCalled();
  });
});

describe("ED-POB-129: lists of captions", () => {
  const ask = async (uncited?: string, plain?: boolean) => {
    const request = vi.fn(async () => new Response(null, { status: 422 }));
    await requestWorkDocx("rad", "42", new AbortController().signal, request, uncited, plain, true);
    return request;
  };

  it("asks the route with the lists, with the uncited sources beside them", async () => {
    expect(await ask("all")).toHaveBeenCalledExactlyOnceWith(
      "/api/v1/works/rad/export/with-lists?format=docx&lists=tables%2Cfigures%2Clistings%2Cformulas&uncited=all&versionId=42",
      expect.anything());
  });

  it("keeps a file without the colors of the marker on its own route, which has no lists", async () => {
    expect(await ask(undefined, true)).toHaveBeenCalledExactlyOnceWith(
      "/api/v1/works/rad/export/choice?highlights=none&versionId=42", expect.anything());
  });

  // The refusal first: a route once seen is remembered.
  it.each([[404, false], [422, true]] as const)("offers the lists when the probe answers %i: %s", async (status, offered) => {
    const request = vi.fn(async () => new Response(null, { status }));
    expect(await offersExportLists("rad", request)).toBe(offered);
  });
});
