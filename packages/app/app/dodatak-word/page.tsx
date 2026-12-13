import type { Metadata } from "next";
import { headers } from "next/headers";

import { nonceOf, OFFICE_JS, RESTORE_HISTORY, SAVE_HISTORY } from "../../../dodatak-word/src/office";
import { OknoWord } from "../../../dodatak-word/src/OknoWord";

// PROC-DODATAK-WORD: the task pane of the Word add-in (packages/dodatak-word), served from Ductura's own origin
// (addin-link-v1), outside the signed-in host: the pane has no session and needs none. The page policy
// (src/middleware.ts) lets only this page be framed, by Office for the web; Office.js is loaded with its nonce.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Ductura" };

export default async function Page() {
  const nonce = nonceOf((await headers()).get("content-security-policy"));
  return (
    <>
      {/* Office.js nulls the History API that Next's router uses: kept before it, given back after it. */}
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html: SAVE_HISTORY }} />
      <script src={OFFICE_JS} nonce={nonce} />
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html: RESTORE_HISTORY }} />
      <OknoWord />
    </>
  );
}
