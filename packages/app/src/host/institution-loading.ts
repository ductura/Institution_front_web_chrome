import type { Session } from "../../../../src/client/api.ts";
import type { UiLocale } from "@ductura/ui";

const text = {
  hr: { opening: "Otvaramo Vaš prostor", student: "Otvaramo Vaš studentski prostor", teacher: "Otvaramo Vaš nastavnički prostor" },
  en: { opening: "Opening your workspace", student: "Opening your student workspace", teacher: "Opening your teacher workspace" },
} as const;

export type InstitutionLoadingContext = { readonly institution: string; readonly slug: string; readonly role: "student" | "teacher" };

/** Presentation only: never infer an institution from a route or device. */
export function institutionLoadingContext(
  session: Session | null,
  destination: string | null,
  home: string,
): InstitutionLoadingContext | null {
  if (!session?.institutionSlug || !session.institution?.trim() || destination !== home) return null;
  if (session.role !== "student" && session.role !== "teacher") return null;
  return { institution: session.institution.trim(), slug: session.institutionSlug, role: session.role };
}

export function institutionLoadingText(context: InstitutionLoadingContext, locale: UiLocale) {
  const t = text[locale];
  return { opening: t.opening, role: t[context.role], status: `${t.opening}: ${context.institution} — ${t[context.role]}` };
}

export function entryLoadingText(locale: UiLocale) {
  return locale === "en"
    ? { preparing: "Preparing your workspace", checking: "Checking institution and role", opening: "Preparing the confirmed workspace" }
    : { preparing: "Pripremamo Vaš prostor", checking: "Potvrđivanje ustanove i uloge", opening: "Pripremamo potvrđeni prostor" };
}
