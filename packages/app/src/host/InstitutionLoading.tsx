import { RouteLoading, type UiLocale } from "@ductura/ui";
import { institutionLoadingText, type InstitutionLoadingContext } from "./institution-loading";
import styles from "./InstitutionLoading.module.css";

/** Reuses the existing honest loading skeleton; no timer or fake progress. */
export function InstitutionLoading({ context, locale }: { context: InstitutionLoadingContext; locale: UiLocale }) {
  const t = institutionLoadingText(context, locale);
  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <p className={styles.label}>{t.opening}</p>
        <h1>{context.institution}</h1>
        <p className={styles.label}>{t.role}</p>
      </header>
      <RouteLoading label={t.status} />
    </div>
  );
}
