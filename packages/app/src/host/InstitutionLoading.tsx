import { useEffect, useState } from "react";
import type { UiLocale } from "@ductura/ui";
import { DucturaMark } from "../../../ui/src/components/side-shell/rail-icons";
import { institutionLoadingText, entryLoadingText, type InstitutionLoadingContext } from "./institution-loading";
import { brandFromBranding, NEUTRAL_BRAND, readInstitutionBranding, type InstitutionBrand, type InstitutionBranding } from "./institution-branding";
import styles from "./InstitutionLoading.module.css";

/** Approved motion: draw the existing mark, lift it, reveal the confirmed institution.
 * Pure presentation: navigation is never held back by this animation.
 */
export function InstitutionLoading({ context, locale }: { context: InstitutionLoadingContext | null; locale: UiLocale }) {
  const entry = entryLoadingText(locale);
  const t = context === null ? null : institutionLoadingText(context, locale);
  const brand = useInstitutionBrand(context?.slug ?? null, locale);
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
          {context !== null && t !== null && (
            <div className={styles.faculty}>
              <BrandMark key={context.slug} brand={brand} />
              <h1>{context.institution}</h1>
              <div className={styles.label}>{brand.university}</div>
              <p className={styles.role}>{t.role}</p>
            </div>
          )}
        </div>
        <p className={styles.footer} aria-hidden="true">AAI@EduHr i Ductura</p>
      </div>
    </main>
  );
}

/**
 * The institution's mark from the server. Nothing waits for it: the neutral Ductura mark is the
 * first and the fallback result, the read starts only once the institution is confirmed, and
 * navigation (SignedInHost) never reads it, so a slow or failed answer changes nothing but the mark.
 */
function useInstitutionBrand(slug: string | null, locale: UiLocale): InstitutionBrand {
  const [answer, setAnswer] = useState<{ slug: string; branding: InstitutionBranding } | null>(null);
  useEffect(() => {
    if (slug === null) return;
    let active = true;
    void readInstitutionBranding().then((branding) => {
      if (active && branding !== null) setAnswer({ slug, branding });
    });
    return () => { active = false; };
  }, [slug]);
  return brandFromBranding(slug !== null && answer?.slug === slug ? answer.branding : null, locale);
}

/** FAK-5: the faculty's logo, or its abbreviation, beside its name in the side bar; nothing until the server says which. */
export function RailInstitutionMark({ slug, locale }: { slug: string | null; locale: UiLocale }) {
  const brand = useInstitutionBrand(slug, locale);
  const [failed, setFailed] = useState<string | null>(null);
  const logo = brand.officialLogo;
  if (logo !== null && failed !== logo.src) {
    return <img src={logo.src} width={logo.width} height={logo.height} alt="" onError={() => setFailed(logo.src)} />;
  }
  return brand.mark === NEUTRAL_BRAND.mark ? null : <span aria-hidden="true">{brand.mark}</span>;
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
