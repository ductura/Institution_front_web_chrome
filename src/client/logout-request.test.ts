import { readFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LOGOUT_ALL_PATH, LOGOUT_FOLLOW_TIMEOUT_MS, LOGOUT_PATH, leaveIfFollowRefused, logoutAllPath, logoutPath, SIGNED_OUT_FALLBACK_HREF } from "./api";
import { LOGOUT_TIMEOUT_MS } from "./logout-hold";
import { browserSignOutDeps, followLogoutNatively, forgetAfterLogout, forgetOnDevice, postLogout, postLogoutAll, signOutHere, type SignOutDeps } from "./logout-request";
import { CURRENT_KEY, ENDED_KEY, hasEnded, type CookieJar, type MarkStore } from "./session-marks";

// DAN-99: the shell's sign-out is the editor's request. F-285: it ends the
// session of the click on this device only once the route confirmed it; every
// other answer leaves everything as it was. Tags are invented.

const A = { tag: "tag-a", at: 1_000 };
const B = { tag: "tag-b", at: 2_000 };
// An invented opaque journal scope: whose notes this browser holds.
const OWNER = "c".repeat(64);

type StoreKind = "works" | "refusesSetItem" | "none";

function storeOf(kind: StoreKind): (MarkStore & { data: Map<string, string> }) | null {
  if (kind === "none") return null;
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (kind === "refusesSetItem") throw new DOMException("Storage refused.", "QuotaExceededError");
      data.set(key, value);
    },
    removeItem: (key) => void data.delete(key),
  };
}

function cookieJar(): CookieJar & { names: () => string[] } {
  const jar = new Map<string, string>();
  return {
    secure: true,
    read: () => [...jar].map(([name, value]) => `${name}=${value}`).join("; "),
    write: (cookie) => {
      const [pair] = cookie.split(";");
      const at = pair!.indexOf("=");
      jar.set(pair!.slice(0, at), pair!.slice(at + 1));
    },
    names: () => [...jar.keys()],
  };
}

const response = (type: ResponseType, status: number): Response => {
  if (type === "opaqueredirect") return { type, status } as Response;
  return new Response(null, { status });
};

const ANSWERS: [string, () => typeof fetch, boolean][] = [
  ["the route's redirect", () => vi.fn(async () => response("opaqueredirect", 0)), true],
  ["a 200 without the redirect", () => vi.fn(async () => response("basic", 200)), false],
  ["a 503", () => vi.fn(async () => response("basic", 503)), false],
  ["no network", () => vi.fn(async () => { throw new TypeError("Failed to fetch"); }), false],
];

/** Nothing marked ended, no cookie, no announcement: the page still counts as signed in. */
function expectUntouched(store: ReturnType<typeof storeOf>, jar: ReturnType<typeof cookieJar>, announce: ReturnType<typeof vi.fn>): void {
  expect(jar.names()).toEqual([]);
  expect(hasEnded(store, A, jar)).toBe(false);
  expect(store?.data.has(ENDED_KEY) ?? false).toBe(false);
  expect(announce).not.toHaveBeenCalled();
}

beforeEach(() => vi.stubGlobal("location", new URL("https://demo.example.test")));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("postLogout: true only for the route's redirect", () => {
  it.each(ANSWERS)("%s", async (_name, fetchOf, reached) => {
    const fetchImpl = fetchOf();
    await expect(postLogout(fetchImpl)).resolves.toBe(reached);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(new URL("https://demo.example.test/api/v1/auth/logout"), expect.objectContaining({
      method: "POST", redirect: "manual", cache: "no-store",
    }));
  });

  it("no answer within the limit aborts the request and is false", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const fetchImpl = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      signal = init?.signal ?? undefined;
      signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    }));
    const result = postLogout(fetchImpl as unknown as typeof fetch);
    await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS - 1);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toBe(false);
    expect(signal?.aborted).toBe(true);
  });

  it.each([postLogout, postLogoutAll])("a transport that never settles on abort still releases the dialog (%#)", async (post) => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(() => new Promise<Response>(() => {}));
    let answer: boolean | undefined;
    void post(fetchImpl).then((value) => { answer = value; });
    await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS - 1);
    expect(answer).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(answer).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("signOutHere: only the route's confirmation ends the session of the click here (F-285)", () => {
  const cases = ANSWERS.flatMap(([name, fetchOf, reached]) =>
    (["works", "refusesSetItem", "none"] as const).map((kind) => [name, kind, fetchOf, reached] as const));

  it.each(cases)("%s, storage %s", async (_name, kind, fetchOf, reached) => {
    const store = storeOf(kind);
    const jar = cookieJar();
    const announce = vi.fn();
    const forget = vi.fn();
    const fetchImpl = fetchOf();
    const deps: SignOutDeps = { post: () => postLogout(fetchImpl), store, jar, announce, forget };

    await expect(signOutHere(A, deps)).resolves.toBe(reached);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    // The pins kept in this browser leave only with a confirmed sign-out.
    expect(forget).toHaveBeenCalledTimes(reached ? 1 : 0);
    if (!reached) {
      expectUntouched(store, jar, announce);
      return;
    }
    // The cookie holds the end wherever localStorage refuses it (#1444).
    expect(jar.names()).toEqual(["ductus-ended-tag-a"]);
    expect(hasEnded(store, A, jar)).toBe(true);
    if (kind === "works") expect(JSON.parse(store!.data.get(ENDED_KEY)!)).toEqual(["tag-a"]);
    expect(announce.mock.calls).toEqual([["tag-a"]]);
  });

  it.each(["works", "refusesSetItem", "none"] as const)("no answer within the limit ends nothing, storage %s", async (kind) => {
    vi.useFakeTimers();
    const store = storeOf(kind);
    const jar = cookieJar();
    const announce = vi.fn();
    const fetchImpl = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    }));
    const result = signOutHere(A, { post: () => postLogout(fetchImpl as unknown as typeof fetch), store, jar, announce });
    await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS);
    await expect(result).resolves.toBe(false);
    expectUntouched(store, jar, announce);
  });

  // Istodobnost (contract (b)): the route's redirect arriving after the limit
  // does not turn the attempt the page already showed as unconfirmed into an end.
  it.each(["works", "refusesSetItem", "none"] as const)("a confirmation that arrives after the limit ends nothing, storage %s", async (kind) => {
    vi.useFakeTimers();
    const store = storeOf(kind);
    const jar = cookieJar();
    const announce = vi.fn();
    // A fetch that ignores the abort and answers late.
    const fetchImpl = vi.fn(() => new Promise<Response>((resolve) => {
      setTimeout(() => resolve(response("opaqueredirect", 0)), LOGOUT_TIMEOUT_MS + 500);
    }));
    const result = signOutHere(A, { post: () => postLogout(fetchImpl as unknown as typeof fetch), store, jar, announce });
    await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS);
    await expect(result).resolves.toBe(false);
    expectUntouched(store, jar, announce);
    await vi.advanceTimersByTimeAsync(1_000);
    expectUntouched(store, jar, announce);
  });

  it("without a page mark it ends the session the browser records at the click", async () => {
    const store = storeOf("works")!;
    store.data.set(CURRENT_KEY, JSON.stringify(A));
    const jar = cookieJar();
    await signOutHere(null, { post: async () => true, store, jar, announce: vi.fn() });
    expect(hasEnded(store, A, jar)).toBe(true);
  });

  it("without any session it ends nobody and announces nothing", async () => {
    const store = storeOf("works")!;
    const jar = cookieJar();
    const announce = vi.fn();
    await expect(signOutHere(null, { post: async () => false, store, jar, announce })).resolves.toBe(false);
    expect(jar.names()).toEqual([]);
    expect(store.data.has(ENDED_KEY)).toBe(false);
    expect(announce).not.toHaveBeenCalled();
  });

  it.each(["works", "refusesSetItem", "none"] as const)("a post that rejects ends nothing, storage %s", async (kind) => {
    const store = storeOf(kind);
    const jar = cookieJar();
    const announce = vi.fn();
    await expect(signOutHere(A, { post: () => Promise.reject(new Error("lost")), store, jar, announce }))
      .resolves.toBe(false);
    expectUntouched(store, jar, announce);
  });

  it("an announcement that throws still ends a confirmed sign-out here", async () => {
    const store = storeOf("works")!;
    const jar = cookieJar();
    const announce = () => { throw new Error("channel closed"); };
    await expect(signOutHere(A, { post: async () => true, store, jar, announce })).resolves.toBe(true);
    expect(hasEnded(store, A, jar)).toBe(true);
  });

  it("a sign-in elsewhere while the POST waits stays", async () => {
    const reached = true;
    const store = storeOf("works")!;
    store.data.set(CURRENT_KEY, JSON.stringify(A));
    const jar = cookieJar();
    const announce = vi.fn();
    const post = async () => {
      store.data.set(CURRENT_KEY, JSON.stringify(B));
      return reached;
    };
    await signOutHere(null, { post, store, jar, announce });
    expect(hasEnded(store, A, jar)).toBe(true);
    expect(hasEnded(store, B, jar)).toBe(false);
    expect(JSON.parse(store.data.get(CURRENT_KEY)!)).toEqual(B);
    expect(announce.mock.calls).toEqual([["tag-a"]]);
  });
});

describe("followLogoutNatively", () => {
  it("submits a hidden POST form to the route, without a condition", () => {
    type Fake = { tag: string; children: unknown[]; submitted: boolean; [key: string]: unknown };
    const body: Fake = { tag: "body", children: [], submitted: false };
    body.append = (child: unknown) => void body.children.push(child);
    const createElement = (tag: string): Fake => {
      const element: Fake = { tag, children: [], submitted: false };
      element.append = (child: unknown) => void element.children.push(child);
      element.submit = () => void (element.submitted = true);
      return element;
    };
    vi.stubGlobal("document", { body, createElement });
    followLogoutNatively();
    expect(body.children).toEqual([expect.objectContaining({
      tag: "form", method: "post", action: "/api/v1/auth/logout", hidden: true, submitted: true, children: [],
    })]);
  });

  it("first drops this tab's unsent plan of the person (D-118), and nothing else", () => {
    const kept = new Map([["ductura.draft-plan-unsaved", "{}"], ["other", "1"]]);
    vi.stubGlobal("sessionStorage", { removeItem: (key: string) => void kept.delete(key) });
    const createElement = () => ({ submit: () => expect(kept.has("ductura.draft-plan-unsaved")).toBe(false) });
    vi.stubGlobal("document", { body: { append: () => undefined }, createElement });
    followLogoutNatively();
    expect([...kept.keys()]).toEqual(["other"]);
  });

  it("SIG-ODJAVA-WEB: clears the person's ductura keys of both storages before the form goes, display settings stay", () => {
    const keys = (entries: string[]) => {
      const data = new Map(entries.map((k) => [k, "x"]));
      return {
        data,
        key: (i: number) => [...data.keys()][i] ?? null,
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
        removeItem: (k: string) => void data.delete(k),
        get length() { return data.size; },
      };
    };
    const local = keys(["ductura.draft-notes.rad-1", "ductura.pins.v1.student.abc", "ductura.theme", "ductus-session-current"]);
    local.data.set("ductura.device-owner", OWNER);
    const tab = keys(["ductura.predaja.rad-1", "ductura.draft-plan-unsaved"]);
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", tab);
    let atSubmit: string[] = [];
    const createElement = () => ({ submit: () => { atSubmit = [...local.data.keys(), ...tab.data.keys()]; } });
    vi.stubGlobal("document", { body: { append: () => undefined }, createElement });
    followLogoutNatively();
    expect(atSubmit).toEqual(["ductura.theme", "ductus-session-current", `ductura.kept:${OWNER}:ductura.draft-notes.rad-1`]);
  });
});

describe("logoutPath (WEB-39)", () => {
  const post = (operationId: string) => ({ post: { operationId, responses: {} } });

  it("reads the route from the contract", () => {
    expect(LOGOUT_PATH).toBe("/api/v1/auth/logout");
    expect(logoutPath({ "/x/logout": post("auth.logout.post"), "/x/logout-all": post("auth.logout-all.post") })).toBe("/x/logout");
  });

  it("throws when the contract has none, two, or no local path", () => {
    expect(() => logoutPath({ "/x/logout-all": post("auth.logout-all.post") })).toThrow("auth.logout.post");
    expect(() => logoutPath({ "/a": post("auth.logout.post"), "/b": post("auth.logout.post") })).toThrow("auth.logout.post");
    expect(() => logoutPath({ "https://evil.example/logout": post("auth.logout.post") })).toThrow("auth.logout.post");
    expect(() => logoutPath({ "//evil.example/logout": post("auth.logout.post") })).toThrow("auth.logout.post");
  });

  it("the form posts to the route the contract names, on the document it is given", () => {
    const appended: { action?: string; submitted?: boolean }[] = [];
    const form = { method: "", action: "", hidden: false, submitted: false, submit() { this.submitted = true; } };
    followLogoutNatively({
      createElement: (() => form) as unknown as Document["createElement"],
      body: { append: (node: typeof form) => void appended.push(node) } as unknown as HTMLElement,
    });
    expect(appended).toEqual([expect.objectContaining({ method: "post", action: LOGOUT_PATH, hidden: true, submitted: true })]);
  });
});

describe("postLogoutAll: auth.logout-all.post, true only for the route's redirect (OPE-30)", () => {
  it.each(ANSWERS)("%s", async (_name, fetchOf, reached) => {
    const fetchImpl = fetchOf();
    await expect(postLogoutAll(fetchImpl)).resolves.toBe(reached);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(new URL(`https://demo.example.test${LOGOUT_ALL_PATH}`), expect.objectContaining({
      method: "POST", redirect: "manual", cache: "no-store",
    }));
  });

  it("goes to its own route, not the single sign-out's", () => {
    expect(LOGOUT_ALL_PATH).toBe("/api/v1/auth/logout-all");
    expect(LOGOUT_ALL_PATH).not.toBe(LOGOUT_PATH);
  });

  it("a refusal (403) or an unavailable server ends nothing on this device", async () => {
    for (const status of [403, 503]) {
      const store = storeOf("works");
      const jar = cookieJar();
      const announce = vi.fn();
      const fetchImpl = vi.fn(async () => response("basic", status));
      await expect(signOutHere(A, { post: () => postLogoutAll(fetchImpl), store, jar, announce })).resolves.toBe(false);
      expectUntouched(store, jar, announce);
    }
  });

  it("ends the session here once the route confirmed it", async () => {
    const store = storeOf("works");
    const jar = cookieJar();
    const announce = vi.fn();
    const fetchImpl = vi.fn(async () => response("opaqueredirect", 0));
    await expect(signOutHere(A, { post: () => postLogoutAll(fetchImpl), store, jar, announce })).resolves.toBe(true);
    expect(hasEnded(store, A, jar)).toBe(true);
  });

  it("the shell picks the route by its flag", async () => {
    const fetchImpl = vi.fn(async () => response("opaqueredirect", 0));
    vi.stubGlobal("fetch", fetchImpl);
    await browserSignOutDeps(true).post();
    await browserSignOutDeps(false).post();
    const urls = fetchImpl.mock.calls.map((call) => String((call as unknown[])[0]));
    expect(urls[0]).toContain("/auth/logout-all");
    expect(urls[1]).not.toContain("/auth/logout-all");
  });
});

describe("logoutAllPath (OPE-30)", () => {
  const post = (operationId: string) => ({ post: { operationId, responses: {} } });

  it("reads the route from the contract", () => {
    expect(logoutAllPath({ "/x/logout": post("auth.logout.post"), "/x/logout-all": post("auth.logout-all.post") })).toBe("/x/logout-all");
  });

  it("throws when the contract has none, two, or no local path", () => {
    expect(() => logoutAllPath({ "/x/logout": post("auth.logout.post") })).toThrow("auth.logout-all.post");
    expect(() => logoutAllPath({ "/a": post("auth.logout-all.post"), "/b": post("auth.logout-all.post") })).toThrow("auth.logout-all.post");
    expect(() => logoutAllPath({ "//evil.example/x": post("auth.logout-all.post") })).toThrow("auth.logout-all.post");
  });
});

describe("forgetAfterLogout: the pins leave on every confirmed sign-out", () => {
  it("by default clears the pins and the rest of the person's keys, as the shell's sign-outs do (SIG-ODJAVA-WEB)", () => {
    const data = new Map([["ductura.device-owner", OWNER], ["ductura.pins.v1.student.abc", "x"], ["ductura.writing-help.rad-1", "x"], ["ductura.theme", "x"]]);
    vi.stubGlobal("localStorage", {
      key: (i: number) => [...data.keys()][i] ?? null,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k), get length() { return data.size; } });
    vi.stubGlobal("sessionStorage", null);
    forgetAfterLogout();
    expect([...data.keys()]).toEqual(["ductura.theme", `ductura.kept:${OWNER}:ductura.writing-help.rad-1`]);
    expect(browserSignOutDeps().forget).toBe(forgetOnDevice);
  });

  it("clears through the given function and never throws", () => {
    const forget = vi.fn();
    forgetAfterLogout(forget);
    expect(forget).toHaveBeenCalledTimes(1);
    expect(() => forgetAfterLogout(() => { throw new Error("storage"); })).not.toThrow();
  });

  it("is called by the editor's own sign-out, only once the route confirmed it", () => {
    const code = readFileSync(new URL("../components/editor/LocalDocument.tsx", import.meta.url), "utf8");
    expect(code).toMatch(/const reached = await postLogout\(\)[^\n]*\n[^\n]*\n\s*if \(reached\) forgetAfterLogout\(\);/);
  });
});
describe("leaveIfFollowRefused: the dialog never stays on \"Odjava…\" (QA-ODJAVA)", () => {
  beforeEach(() => vi.useFakeTimers());

  function eventDoc() {
    const target = new EventTarget();
    const window = new EventTarget();
    const fire = (effectiveDirective: string) => {
      const event = new Event("securitypolicyviolation");
      Object.defineProperty(event, "effectiveDirective", { value: effectiveDirective });
      target.dispatchEvent(event);
    };
    return {
      doc: {
        addEventListener: target.addEventListener.bind(target) as Document["addEventListener"],
        removeEventListener: target.removeEventListener.bind(target) as Document["removeEventListener"],
        defaultView: window as unknown as Document["defaultView"],
      },
      fire,
      hide: () => window.dispatchEvent(new Event("pagehide")),
    };
  }

  it("leaves for the public home once the page policy refuses the form's redirect, and says why", () => {
    const { doc, fire } = eventDoc();
    const leave = vi.fn();
    const warn = vi.fn();
    leaveIfFollowRefused(doc, leave, warn);
    fire("form-action");
    expect(leave.mock.calls).toEqual([[SIGNED_OUT_FALLBACK_HREF]]);
    expect(SIGNED_OUT_FALLBACK_HREF).toBe("/aplikacija/naslovnica");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("form-action");
    fire("form-action");
    expect(leave).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("ignores a violation of another directive", () => {
    const { doc, fire } = eventDoc();
    const leave = vi.fn();
    const warn = vi.fn();
    leaveIfFollowRefused(doc, leave, warn);
    fire("img-src");
    fire("connect-src");
    expect(leave).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("leaves a confirmed logout that never navigates, even without a CSP violation, and marks the provider incomplete", () => {
    const { doc, fire } = eventDoc();
    const leave = vi.fn();
    const mark = vi.fn();
    leaveIfFollowRefused(doc, leave, vi.fn(), mark);
    vi.advanceTimersByTime(LOGOUT_FOLLOW_TIMEOUT_MS - 1);
    expect(leave).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(leave.mock.calls).toEqual([[SIGNED_OUT_FALLBACK_HREF]]);
    expect(mark).toHaveBeenCalledTimes(1);
    fire("form-action");
    expect(leave).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels the deadline when the document leaves, including a later back/forward-cache restore", () => {
    const { doc, hide, fire } = eventDoc();
    const leave = vi.fn();
    const mark = vi.fn();
    leaveIfFollowRefused(doc, leave, vi.fn(), mark);
    hide();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(LOGOUT_FOLLOW_TIMEOUT_MS * 2);
    fire("form-action");
    expect(leave).not.toHaveBeenCalled();
    expect(mark).not.toHaveBeenCalled();
  });

  it("a report-only policy does not prevent navigation or leave early", () => {
    const target = new EventTarget();
    const leave = vi.fn();
    leaveIfFollowRefused({ addEventListener: target.addEventListener.bind(target) as Document["addEventListener"] }, leave, vi.fn());
    const event = new Event("securitypolicyviolation");
    Object.defineProperties(event, { effectiveDirective: { value: "form-action" }, disposition: { value: "report" } });
    target.dispatchEvent(event);
    expect(leave).not.toHaveBeenCalled();
  });

  it("a document without events arms nothing", () => {
    const leave = vi.fn();
    leaveIfFollowRefused({}, leave, vi.fn());
    expect(leave).not.toHaveBeenCalled();
  });

  it("followLogoutNatively arms it before the form is sent", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const target = new EventTarget();
    const order: string[] = [];
    const addEventListener = ((type: string, listener: EventListener) => {
      order.push(`listen:${type}`);
      target.addEventListener(type, listener);
    }) as Document["addEventListener"];
    const createElement = () => ({ submit: () => order.push("submit") });
    vi.stubGlobal("location", { assign: (href: string) => order.push(`assign:${href}`) });
    vi.stubGlobal("document", { body: { append: () => undefined }, createElement, addEventListener });
    followLogoutNatively();
    const event = new Event("securitypolicyviolation");
    Object.defineProperty(event, "effectiveDirective", { value: "form-action" });
    target.dispatchEvent(event);
    expect(order).toEqual(["listen:securitypolicyviolation", "submit", `assign:${SIGNED_OUT_FALLBACK_HREF}`]);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("a native form submission that throws leaves immediately after a confirmed logout", () => {
    const { doc } = eventDoc();
    const leave = vi.fn();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("location", { assign: leave });
    followLogoutNatively({
      ...doc,
      body: { append: () => {} } as unknown as HTMLElement,
      createElement: (() => ({ submit: () => { throw new DOMException("Blocked", "SecurityError"); } })) as unknown as Document["createElement"],
    });
    expect(leave.mock.calls).toEqual([[SIGNED_OUT_FALLBACK_HREF]]);
    expect(vi.getTimerCount()).toBe(0);
    vi.restoreAllMocks();
  });
});
