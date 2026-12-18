import type { Metadata } from "next";

import { messagesHr as t } from "../../../../../locales/hr.ts";
import { securityContactPage } from "../../../src/host/legal/security-contact";
import { InfoPage } from "../../../src/host/public/pages/InfoPage";
import { documentTitle } from "../../../src/host/states/document-title";

// WCAG 2.4.2: the title the server sends, so the root layout's bare "Ductura" never replaces the host's.
export const metadata: Metadata = { title: documentTitle(securityContactPage.title, t.app.name) };

/** SIG-PRIJAVA-RANJIVOSTI: a public information page; it reads no session. */
export default function Page() {
  return <InfoPage page={securityContactPage} />;
}
