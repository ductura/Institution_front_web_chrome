import "@ductura/ui/fonts.css";
import "@ductura/ui/tokens.css";
import "@ductura/ui/reading-font.css";

import { AppearanceProvider } from "../src/host/settings/display/Appearance";
import "../src/host/settings/display/appearance-settings.css";
import "../src/host/settings/display/approved-defaults.css";
import "../src/host/settings/display/global-controls.css";
import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";

import { messagesHr as t } from "../../../locales/hr.ts";
import { THEME_SCRIPT } from "../../../src/components/shell/theme.ts";
import { EDITOR_LOOK_HEADER } from "../src/host/editor/shell/editor-look-path";
import { EDITOR_LOOK_ATTRIBUTE } from "../src/host/editor/shell/shell-model";
import Ulaz from "../src/host/ulaz/Ulaz";

import { ShellWorker } from "./shell-worker";

export const metadata: Metadata = {
  title: t.app.name,
  icons: { icon: { url: "/aplikacija/favicon.svg", type: "image/svg+xml" } },
  // NF-S-OFFLINE-WEB-1: the app's manifest (public/manifest.webmanifest); the shell worker keeps it.
  manifest: "/aplikacija/manifest.webmanifest",
};

// Dark by default (D-188); a kept light choice is set before the body is
// painted, so it never flashes dark first. Storage may be blocked. The page
// policy (src/middleware.ts, OSN-W4) allows this inline script only by the
// hash of THEME_SCRIPT, so the host uses that exact text.

export default async function RootLayout({ children }: { children: ReactNode }) {
  // ED-OGL-OSNOVA: an editor page has its look in the first HTML (set by src/middleware.ts), so the old look
  // never paints before hydration. ShellView still sets and clears the same attribute on client navigation.
  const editorLook = (await headers()).get(EDITOR_LOOK_HEADER) === "1";
  return (
    <html lang="hr" data-theme="dark" {...(editorLook ? { [EDITOR_LOOK_ATTRIBUTE]: "" } : {})} suppressHydrationWarning>
      <head>
        <link rel="preload" href="/aplikacija/ikone-mini.webp" as="image" />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        {/* DIZ-ULAZ-D: the D fills while the code arrives and leaves when React has loaded; stopped, the page stays out. */}
        <Ulaz>
          {/* WCAG 2.4.1 (VIZ-WCAG N4): the first Tab stop skips the shell's navigation. */}
          <a className="skip-link" href="#sadrzaj">
            {t.shell.skipToContent}
          </a>
          <AppearanceProvider>{children}</AppearanceProvider>
        </Ulaz>
        {/* NF-S-OFFLINE-WEB-1: the static shell for opening without a network (public/sw.js). */}
        <ShellWorker />
      </body>
    </html>
  );
}
