export const usePathname = () => location.pathname.replace(/^\/aplikacija/, "") || "/";
let search;
export const useSearchParams = () => search ??= new URLSearchParams(location.search);
export function redirect(path) {
  const target = new URL(path, location.href);
  if (target.origin !== location.origin || target.pathname.startsWith("/api/")) return;
  (window.name.startsWith("ds:") ? window : parent).dispatchEvent(new CustomEvent("studio-action", {
    detail: { event: "route", source: window, primary: true, path: target.pathname + target.search + target.hash },
  }));
}
const router = { push: redirect, replace: redirect, prefetch() {}, refresh() {}, back: () => history.back() };
export const useRouter = () => router;
export const notFound = () => { throw new Error("Stranica nije pronađena."); };
