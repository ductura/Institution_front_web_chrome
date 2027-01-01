"use client";

import { RouteLoading } from "@ductura/ui";

import { useLocale } from "../i18n";
import { deferred } from "./lazy-part";
import { lazyDesk } from "./student/home/lazy-desk";

/* The parts of the signed-in teacher's page that are loaded on their own; a failure leaves the page in place. */

function DeskLoading() {
  return <RouteLoading label={useLocale().app.host.loading} />;
}

export const FirstVisit = deferred(async () => (await import("./teacher/first-visit/FirstVisit")).FirstVisit, () => null);
export const TeachingDesk = lazyDesk(async () => (await import("./teacher/shell/TeachingDesk")).TeachingDesk, <DeskLoading />);
