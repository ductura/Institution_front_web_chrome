"use client";

// The top of the summary on paper: what it is and when it was printed. Paper is light, so the page is too while it prints,
// from the button or from the browser's own menu.
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

import { zagrebWall } from "../../../../../../src/lib/i18n/zagreb";
import { n10Messages as text } from "./messages.hr";
import local from "./SummaryPage.module.css";

export default function PrintHead() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const root = document.documentElement;
    let theme: string | null | undefined;
    const before = () => {
      if (theme !== undefined) return;
      theme = root.getAttribute("data-theme");
      root.setAttribute("data-theme", "light");
      flushSync(() => setNow(Date.now()));
    };
    const after = () => {
      if (theme === null) root.removeAttribute("data-theme");
      else if (theme !== undefined) root.setAttribute("data-theme", theme);
      theme = undefined;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => { after(); window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); };
  }, []);
  const at = zagrebWall(now);
  return <p className={local.printHead}><b>{text.title}</b><span>{text.printedAt(`${at.day}. ${at.month}. ${at.year}.`)}</span></p>;
}
