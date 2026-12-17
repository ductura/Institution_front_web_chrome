"use client";

// QA-ODJAVA: when the browser refused the redirect to the AAI@EduHr logout, the sign-out fallback
// (src/client/api.ts, leaveIfFollowRefused) leaves for the public home with a tab mark. Here the home
// reads that mark once after mount and says that the AAI@EduHr sign-out was not completed. Without
// the mark nothing is shown. Classes only, no inline style (the page policy allows none).
import { createElement as h, useEffect, useState } from "react";

import { messagesHr as t } from "../../../locales/hr.ts";
import { takeSignOutIncomplete } from "../../client/signout-incomplete";

import styles from "./SignOutNotice.module.css";

type NoticeText = { readonly title: string; readonly body: string };

/** The notice itself; shown only when the mark was there. */
export function SignOutNoticeView({ shown, text = t.landing.signOutIncomplete }: { readonly shown: boolean; readonly text?: NoticeText }) {
  if (!shown) return null;
  return h(
    "section",
    { role: "status", className: styles.notice },
    h("p", { className: styles.title }, text.title),
    h("p", { className: styles.body }, text.body),
  );
}

export default function SignOutNotice({ text }: { readonly text?: NoticeText } = {}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (takeSignOutIncomplete()) setShown(true);
  }, []);
  return h(SignOutNoticeView, { shown, text });
}
