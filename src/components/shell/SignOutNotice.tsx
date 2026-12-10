"use client";

// QA-ODJAVA: when the browser refused the redirect to the AAI@EduHr logout, the sign-out fallback
// (src/client/api.ts, leaveIfFollowRefused) leaves for the public home with a tab mark. Here the home
// reads that mark once after mount and says that the AAI@EduHr sign-out was not completed. Without
// the mark nothing is shown. Classes only, no inline style (the page policy allows none).
import { createElement as h, useEffect, useState } from "react";

import { messagesHr as t } from "../../../locales/hr.ts";
import { takeSignOutIncomplete } from "../../client/signout-incomplete";

import styles from "./SignOutNotice.module.css";

/** The notice itself; shown only when the mark was there. */
export function SignOutNoticeView({ shown }: { readonly shown: boolean }) {
  if (!shown) return null;
  return h(
    "section",
    { role: "status", className: styles.notice },
    h("p", { className: styles.title }, t.landing.signOutIncomplete.title),
    h("p", { className: styles.body }, t.landing.signOutIncomplete.body),
  );
}

export default function SignOutNotice() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (takeSignOutIncomplete()) setShown(true);
  }, []);
  return h(SignOutNoticeView, { shown });
}
