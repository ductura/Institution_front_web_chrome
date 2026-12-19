import type { Metadata } from "next";

import { messagesHr as t } from "../../../../../locales/hr.ts";
import { InfoPage } from "../../../src/host/public/pages/InfoPage";
import { imprintPage } from "../../../src/host/public/pages/content.hr";
import { documentTitle } from "../../../src/host/states/document-title";

// WCAG 2.4.2: the title the server sends, so the root layout's bare "Ductura" never replaces the host's.
export const metadata: Metadata = { title: documentTitle(imprintPage.title, t.app.name) };

/** PRAVO-IMPRESUM: a public information page; it reads no session. */
export default function Page() {
  return <InfoPage page={imprintPage} />;
}
