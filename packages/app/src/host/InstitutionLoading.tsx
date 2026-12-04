import { useState } from "react";
import type { UiLocale } from "@ductura/ui";
import { DucturaMark } from "../../../ui/src/components/side-shell/rail-icons";
import { institutionLoadingText, entryLoadingText, type InstitutionLoadingContext } from "./institution-loading";
import { institutionBrand, type InstitutionBrand } from "./institution-branding";
import styles from "./InstitutionLoading.module.css";

/** Approved motion: draw the existing mark, lift it, reveal the confirmed institution.
 * Pure presentation: navigation is never held back by this animation.
 */
export function InstitutionLoading({ context, locale }: { context: InstitutionLoadingContext | null; locale: UiLocale }) {
  const entry = entryLoadingText(locale);
  const t = context === null ? null : institutionLoadingText(context, locale);
  const brand = context === null ? null : institutionBrand(context.slug, locale);
  return (
    <main id="sadrzaj" tabIndex={-1} className={styles.root} aria-busy="true">
      <p role="status" className="visually-hidden">{t?.status ?? entry.preparing}</p>
      <div className={styles.frame} data-confirmed={context !== null}>
        <p className={styles.wordmark} aria-hidden="true">Ductura</p>
        <div className={styles.stage} aria-hidden="true">
          <div className={styles.symbol}>
            <DucturaMark className={styles.ducturaMark} />
            <svg className={styles.orbit} viewBox="0 0 200 200" aria-hidden="true" focusable="false">
              {Array.from({ length: 9 }, (_, i) => {
                const angle = i * Math.PI * 2 / 9;
                return <circle key={i} cx={100 + 82 * Math.cos(angle)} cy={100 + 82 * Math.sin(angle)} r="1.7" />;
              })}
            </svg>
          </div>
        </div>
        <div className={styles.identity}>
          <div className={styles.preparing} aria-hidden="true">
            <p className={styles.preparingTitle}>{entry.preparing}</p>
            <p className={styles.label}>{context === null ? entry.checking : entry.opening}</p>
            <div className={styles.dots}><span /><span /><span /></div>
          </div>
          {context !== null && t !== null && brand !== null && (
            <div className={styles.faculty}>
              <BrandMark key={context.slug} brand={brand} />
              <h1>{context.institution}</h1>
              {brand.university !== null && <p className={styles.label}>{brand.university}</p>}
              <p className={styles.role}>{t.role}</p>
            </div>
          )}
        </div>
        <p className={styles.footer} aria-hidden="true">AAI@EduHr · Ductura</p>
      </div>
    </main>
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
