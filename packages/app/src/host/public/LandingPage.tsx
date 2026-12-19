"use client";

import { Landing } from "./landing/Landing";
import { useHost } from "../context";
import { useLocale } from "../../i18n";
import SignOutNotice from "../../../../../src/components/shell/SignOutNotice";

// DAN-1520: the public home page; the host gives the address prefix for its links.
export default function LandingPage() {
  const { base } = useHost();
  const { t } = useLocale();
  return <Landing base={base} notice={<SignOutNotice text={t.landing.signOutIncomplete} />} />;
}
