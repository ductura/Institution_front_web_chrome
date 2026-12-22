// ARH-W1: requests of the page under the confirmation wait for it, and none is sent twice or for another person.
import { afterEach, describe, expect, it } from "vitest";
import { createApi, type ApiOperationId } from "./api";
import { DroppedRequestError, endHold, heldUntil, holdRequests, onSecondFactorAsked } from "./second-factor-signal";

const NONE = { params: undefined, query: undefined, body: undefined } as const;
const REFUSED = { ok: false, status: 403, code: "forbidden", reason: "second_factor_required" };
const turn = () => new Promise((done) => setTimeout(done, 0));
let stop: () => void = () => undefined;
afterEach(() => { stop(); endHold(false); });

/** A server that refuses until `open`; the shell holds the requests from the first refusal, as SignedInHost does. */
function server() {
  const state = { open: false, sent: [] as string[], heard: 0 };
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
    state.sent.push(`${init?.method ?? "GET"} ${new URL(input instanceof Request ? input.url : String(input)).pathname}`);
    return new Response(JSON.stringify(state.open ? { code: "not_found" } : { code: "forbidden", reason: "second_factor_required" }), { status: state.open ? 404 : 403, headers: { "content-type": "application/json" } });
  };
  stop = onSecondFactorAsked(() => { state.heard += 1; holdRequests(); });
  const api = createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl });
  return { state, ask: (id: ApiOperationId = "profile.me.get", input: unknown = NONE) => api(id, input as never) };
}

describe("requests while the confirmation is asked for", () => {
  it("send the refused request again, once, after the confirmation", async () => {
    const { state, ask } = server();
    const answer = ask();
    await turn();
    expect(state.sent).toHaveLength(1);
    state.open = true;
    endHold(true);
    expect(await answer).toMatchObject({ ok: false, status: 404 });
    expect(state.sent).toHaveLength(2);
  });
  it("give the page the refusal when the server refuses the second time as well", async () => {
    const { state, ask } = server();
    const answer = ask();
    await turn();
    endHold(true);
    expect(await answer).toEqual(REFUSED);
    expect([state.sent.length, state.heard]).toEqual([2, 1]);
  });
  it("wait, and equal reads of a timer become one request", async () => {
    const { state, ask } = server();
    holdRequests();
    state.open = true;
    const answers = [ask(), ask(), ask(), ask("institution.branding.get")];
    await turn();
    expect(state.sent).toEqual([]);
    endHold(true);
    expect((await Promise.all(answers)).map((answer) => answer.status)).toEqual([404, 404, 404, 404]);
    expect(state.sent).toEqual(["GET /api/v1/me", "GET /api/v1/institution/branding"]);
    await ask();
    expect(state.sent).toHaveLength(3);
  });
  it("ask again in the next confirmation: an answer of the last one is not given twice", async () => {
    const { state, ask } = server();
    state.open = true;
    for (const count of [1, 2]) {
      holdRequests();
      const answer = ask();
      endHold(true);
      await answer;
      expect(state.sent).toHaveLength(count);
    }
  });
  it("never join two equal writes: each has its own answer", async () => {
    const { state, ask } = server();
    holdRequests();
    state.open = true;
    const write = { ...NONE, body: { locale: "hr" } };
    const answers = [ask("profile.interface-locale.post", write), ask("profile.interface-locale.post", write)];
    endHold(true);
    await Promise.all(answers);
    expect(state.sent).toHaveLength(2);
  });
  it("end unsent when the person leaves, as a lost connection and not as a refusal", async () => {
    const { state, ask } = server();
    const refused = ask();
    await turn();
    const answers = Promise.allSettled([refused, ask(), ask(), ask("profile.interface-locale.post", { ...NONE, body: { locale: "hr" } })]);
    endHold(false);
    const dropped = { status: "rejected", reason: expect.any(DroppedRequestError) as unknown };
    expect(await answers).toEqual([dropped, dropped, dropped, dropped]);
    expect(state.sent).toHaveLength(1);
  });
  it("do not send a late refusal of one person again in the hold of the next", async () => {
    const { state, ask } = server();
    const late = ask();
    endHold(false);
    expect(await late).toEqual(REFUSED);
    expect(state.sent).toHaveLength(1);
  });
  it("let the confirmation and the sign-out through", () => {
    holdRequests();
    expect(heldUntil("auth.second-factor.get")).toBeNull();
    expect(heldUntil("auth.logout.post")).toBeNull();
    expect(heldUntil("profile.me.get")).not.toBeNull();
  });
});
