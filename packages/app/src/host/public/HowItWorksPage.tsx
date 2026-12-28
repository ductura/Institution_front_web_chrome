"use client";

import { appHref } from "../../../../../src/components/shell/nav.ts";

import { accessDeniedHr } from "../../i18n/messages.hr";
import { useHost } from "../context";
import { BareMain } from "./doc/DocPage";
import HowItWorks from "./how-it-works/HowItWorks";

// Figma 7. 12. (d05): the page stands alone, without the bar, so it brings its own main.
export default function HowItWorksPage() {
  const { base } = useHost();
  return <BareMain><HowItWorks back={{ href: appHref(base, "/"), label: accessDeniedHr.home }} /></BareMain>;
}
