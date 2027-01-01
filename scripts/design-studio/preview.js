import { vizServer } from "../test-fakes/viz-scenariji";
import { redirect } from "./navigation.js";
import registry from "./registry.js";
import aff from "../../lekta/dict/hr_HR.aff?raw";
import dic from "../../lekta/dict/hr_HR.dic?raw";
import fixtures from "./fixtures.json";

const options = new URLSearchParams(location.search);
export const screen = options.get("screen") || "/student/moji-zadaci";
export const state = options.get("state") || "full";
const requested = options.get("role") || "student";
const account = new Map([
  ["app_admin", "appadmin"], ["network_engineer", "engineer"], ["institution_admin", "admin"],
]).get(requested) || requested;
const roles = { student: "student", teacher: "teacher", admin: "institution_admin", engineer: "network_engineer", operator: "operator", appadmin: "operator", public: null };
if (!registry.has(screen) || !Object.hasOwn(roles, account) || !Object.hasOwn(fixtures.states, state)) {
  throw new Error("Nepoznat ekran, uloga ili stanje.");
}
const role = roles[account];
// Use the linked receipt, submitted live bytes and version history from VIZ.
// Preserve direct visits to other documents and non-full test scenarios.
const sampleId = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e01";
const submittedId = "izmisljeni-rad-predaje-0001";
const requestedPath = options.get("path") || screen;
const submitted = account === "teacher" && state === "full" &&
  ["/nastavnik/rad/[id]/predaja", "/nastavnik/rad/[id]/pregled"].includes(screen) &&
  ["[id]", sampleId, submittedId].some(id => screen.replace("[id]", id) === requestedPath.split(/[?#]/)[0]);
const server = vizServer(fixtures.contract, fixtures.vectors, fixtures.states[state], { potvrdeniRad: submitted });
const path = submitted ? requestedPath.replace(/^\/nastavnik\/rad\/[^/]+\//, "/nastavnik/rad/" + submittedId + "/") : requestedPath;
const url = new URL("/aplikacija" + path, location.origin);
const values = url.pathname.split("/").slice(1);
export const params = {};
screen.split("/").forEach((part, i) => {
  if (part.startsWith("[")) params[part.slice(1, -1)] = decodeURIComponent(values[i] || "");
});
// Inside Studio the parent owns navigation. The standalone preview has no
// parent router, so follow known WEB routes locally, including redirects from
// the draft creator to its new id and from submission to its current step.
if (parent === window) {
  const preview = new URL(location.href);
  window.addEventListener("studio-action", ({ detail }) => {
    if (detail?.event !== "route" || detail.source !== window) return;
    const target = new URL(detail.path, location.origin);
    if (target.origin !== location.origin) return;
    const pathname = target.pathname.replace(/^\/aplikacija(?=\/|$)/, "") || "/";
    const segments = pathname.split("/");
    const route = registry.has(pathname) ? pathname : [...registry.keys()].find(pattern => {
      const parts = pattern.split("/");
      return parts.length === segments.length &&
        parts.every((part, i) => part.startsWith("[") ? !!segments[i] : part === segments[i]);
    });
    const next = pathname + target.search + target.hash;
    if (!route || (route === screen && next === path)) return;
    preview.searchParams.set("screen", route);
    preview.searchParams.set("path", next);
    location.replace(preview.href);
  });
}
history.replaceState(null, "", url);

window.fetch = async (input, init = {}) => {
  const request = new Request(input instanceof Request ? input : new URL(input, location.href), init);
  const target = new URL(request.url);
  if (target.origin === location.origin && request.method === "GET" &&
      /^\/(?:aplikacija\/)?dictionaries\/hr\/hr\.(aff|dic)$/.test(target.pathname)) {
    return new Response(target.pathname.endsWith(".aff") ? aff : dic);
  }
  if (target.origin !== location.origin || !target.pathname.startsWith("/api/v1/")) return new Response(null, { status: 404 });
  if (target.pathname === "/api/v1/app-state" && state === "stopped") {
    return Response.json({ state: "stopped", message: "Ogledno održavanje sustava.", changedAt: "2026-12-10T16:30:00.000Z" });
  }
  // VIZ also has a photo reference whose binary is served only by the real API.
  if (target.pathname === "/api/v1/me/profile-photo" && request.method === "GET") return Response.json({ photo: null });
  // Studomat displays only the redirect state. Keep that state in the preview
  // so a session result cannot send the iframe to the external login service.
  const entering = screen === "/ulaz/studomat" && target.pathname === "/api/v1/me";
  const result = entering ? "hang" : server.answer(role, request.method, target.pathname, typeof init.body === "string" ? init.body : undefined);
  if (result === "hang") return new Promise((_, reject) => {
    request.signal.throwIfAborted();
    request.signal.addEventListener("abort", () => reject(request.signal.reason), { once: true });
  });
  const headers = { "content-type": result.contentType || "application/json", ...result.headers };
  // A standalone preview has no authenticated image endpoint. Use the text logo.
  if (target.pathname === "/api/v1/institution/branding" && result.status === 200) {
    return Response.json({ ...JSON.parse(result.body), logo: null }, { headers });
  }
  if (target.pathname === "/api/v1/me" && result.status === 200) {
    const session = JSON.parse(result.body);
    session.journalScope = String(Object.keys(roles).indexOf(account) + 1).repeat(64);
    session.mentorshipEligible = account === "student" && state !== "noMentor";
    if (account === "appadmin") Object.assign(session, { operator: false, appAdmin: true });
    return Response.json(session, { headers });
  }
  return new Response([204, 205, 304].includes(result.status) ? null : result.body, { headers, status: result.status });
};
document.addEventListener("submit", event => event.preventDefault(), true);
document.addEventListener("click", event => {
  const link = event.target.closest?.("a[href]");
  if (!link || link.protocol === "blob:" || link.getAttribute("href").startsWith("#")) return;
  event.preventDefault();
  event.stopPropagation();
  redirect(link.href);
}, true);
