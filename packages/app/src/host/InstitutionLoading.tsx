import { useState } from "react";
import { RouteLoading, type UiLocale } from "@ductura/ui";
import { institutionLoadingText, type InstitutionLoadingContext } from "./institution-loading";
import { institutionBrand, type InstitutionBrand } from "./institution-branding";
import styles from "./InstitutionLoading.module.css";

/** Reuses the existing honest loading skeleton; no timer or fake progress. */
export function InstitutionLoading({ context, locale }: { context: InstitutionLoadingContext; locale: UiLocale }) {
  const t = institutionLoadingText(context, locale);
  const brand = institutionBrand(context.slug);
  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <BrandMark key={context.slug} brand={brand} />
        {brand.university !== null && <p className={styles.label}>{brand.university}</p>}
        <p className={styles.label}>{t.opening}</p>
        <h1>{context.institution}</h1>
        <p className={styles.label}>{t.role}</p>
      </header>
      <RouteLoading label={t.status} />
    </div>
  );
}

function BrandMark({ brand }: { brand: InstitutionBrand }) {
  const [failed, setFailed] = useState(false);
  const logo = failed ? null : brand.officialLogo;
  return (
    <div className={styles.mark} aria-hidden="true">
      {logo === null ? brand.mark : (
        <img src={logo.src} width={logo.width} height={logo.height} alt="" onError={() => setFailed(true)} />
      )}
    </div>
  );
}
