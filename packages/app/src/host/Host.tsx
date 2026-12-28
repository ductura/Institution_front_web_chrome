"use client";

import { usePathname, useRouter } from "next/navigation";
import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from "react";

import { RouteLoading, ThemeSwitch } from "@ductura/ui";

import { BASE, nextPath, type Base } from "../bases";
import { hostRoute, internalRoute, publicPage, type Page } from "../routes";
import { leaveWork } from "./leave-work";
import { useLocale } from "../i18n";
import { HostContext } from "./context";
import { useDocumentTitle } from "./document-title";
import { PageTitleContext } from "./page-title";
import styles from "./Host.module.css";

// DAN-1571: the shell, the session and the editor's parts load only off the public pages.
const loadSignedInHost = () => import("./SignedInHost");
const SignedInHost = lazy(loadSignedInHost);
// Start fetching the workspace shell alongside the editor on a direct visit.
// Session reads and route resolution still happen only in the mounted host.
if (typeof window !== "undefined" && window.location.pathname.startsWith(BASE + "/student/radni-prostor/")) {
  void loadSignedInHost().catch(() => undefined);
}

/**
 * The institution front (#2028 c.6993786629 §3.3), as the layout of
 * app/(host)/: a public page shows as it is, with no session read; any other
 * path goes to the signed-in host (SignedInHost.tsx). Links of the app open
 * through the Next router, without a reload.
 */
export default function Host({ base, children }: { base: Base; children: ReactNode }) {
  const [detail, setDetail] = useState<string | null>(null);
  return <PageTitleContext value={setDetail}><HostInner base={base} detail={detail}>{children}</HostInner></PageTitleContext>;
}

function HostInner({ base, detail, children }: { base: Base; detail: string | null; children: ReactNode }) {
  const router = useRouter();
  // An edge address ("/", "/pomoc", D-318) is read from the browser (hostRoute).
  const route = hostRoute(usePathname(), typeof window === "undefined" ? null : window.location.pathname, base);
  const open = publicPage(route);
  const { app: { host: hostText } } = useLocale();

  const navigate = useCallback((to: string, replace = false) => {
    if (replace) router.replace(nextPath(base, to));
    else leaveWork(() => router.push(nextPath(base, to)), to);
  }, [base, router]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (anchor === null || anchor.hasAttribute("download") || (anchor.getAttribute("target") ?? "_self") !== "_self") return;
      // data-edge: the address is a page of the edge (the public landing "/"), not a route of the app; the browser loads it.
      if (anchor.hasAttribute("data-edge")) return;
      const to = internalRoute(anchor.getAttribute("href") ?? "", base);
      if (to === null) return;
      event.preventDefault();
      navigate(to);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [base, navigate]);

  const bare = open === null ? null : <PublicPage base={base} page={open} detail={detail}>{children}</PublicPage>;
  if (bare !== null && open?.shellWhenSignedIn !== true) return bare;
  return (
    <Suspense fallback={<RouteLoading label={hostText.loading} />}>
      <SignedInHost base={base} route={route} navigate={navigate} detail={detail} signedOutPage={bare}>{children}</SignedInHost>
    </Suspense>
  );
}

/** TEMA-1: these public pages carry the frame switch in their own header (SiteHeader, SignInScreen) or are a passing screen. */
const OWN_THEME_SWITCH = new Set(["/naslovnica", "/prijava", "/ulaz/studomat"]);

function PublicPage({ base, page, detail, children }: { base: Base; page: Page; detail: string | null; children: ReactNode }) {
  useDocumentTitle(page, null, false, detail);
  const d = useLocale().app.profile.display;
  return (
    <HostContext value={{ base, page, role: null, institution: null }}>
      {OWN_THEME_SWITCH.has(page.path) ? null : (
        <div className={styles.themeCorner}>
          <ThemeSwitch compact text={{ theme: d.theme.label, themeDark: d.theme.options.dark, themeLight: d.theme.options.light }} />
        </div>
      )}
      {children}
    </HostContext>
  );
}
