import { redirect } from "next/navigation";
import { Suspense } from "react";

import CourseCodesRoot from "../../../../src/host/nastavnik/kolegiji/CourseCodesRoot";

// FUN-NAV-KOLEGIJI-KODOVI: "Kolegiji i kodovi za upis", the teacher's courses and the state of their enrolment codes.
// NZ-1 (WEB-NUZ-NZ): a link that still carries a query (`?objava=prekinuta&kolegij=…&zadatak=…`, `?pokusaj=…`) is the
// old address of N-01, so it keeps forwarding, query and all, to /nastavnik, where the banner of an interrupted publish lives.
type Search = Record<string, string | string[] | undefined>;

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const one of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, one);
  }
  const rest = query.toString();
  // redirect() adds the basePath (/aplikacija) itself.
  if (rest !== "") redirect(`/nastavnik/moji-kolegiji?${rest}`);
  return <Suspense><CourseCodesRoot /></Suspense>;
}
