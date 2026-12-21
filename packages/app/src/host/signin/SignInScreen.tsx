"use client";

import { LinkArrow } from "@ductura/ui";
import type { ReactNode } from "react";

import { ThemeSwitch } from "@ductura/ui";

import { signInHref } from "../../../../../src/client/api";
import { appHref } from "../../../../../src/components/shell/nav";
import { messagesFor } from "../../../../../src/lib/i18n/locale";
import { useLocale } from "../../i18n";
import { DisplayPrefs } from "../public/DisplayPrefs";
import { Mark } from "../public/landing/Mark";
import { SignOutDialogButton } from "../SignOut";
import EnrolForm from "../student/enrol/EnrolForm";
import s from "./SignIn.module.css";
import { FOOTER_LINKS, type SignInView } from "./sign-in-view";
import { signInTextFor } from "./text";

/** Official AAI@EduHr help: identity problems belong to the home institution (R-8). */
const AAI_HELP_URL = "https://www.aaiedu.hr/kontakt";

/** The official AAI@EduHr logo (Srce; owner approved 26 Nov 2026): negative on dark, in colour on light. */
const AAI_LOGO_DARK = "/aplikacija/aai/aai-eduhr-vodoravno-negativ.svg";
const AAI_LOGO_LIGHT = "/aplikacija/aai/aai-eduhr-vodoravno.svg";

export type SignInScreenProps = {
  view: SignInView;
  /** The login route with a checked returnTo (signInHref). */
  href: string;
  /** The button and "Pokušaj ponovno": the page shows "preusmjeravanje" and leaves for `href`. */
  onStart: () => void;
  /** The base the app is served under ("/aplikacija"); the footer links are built on it. */
  base?: string;
  /** ARH-B1a: with it, `noRole` is the "nepotvrđen" state: the enrolment code, then the session is read again. */
  onEnrolled?: () => void;
};

function Arrow() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

function Chevron() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M4 6l4 4 4-4" />
    </svg>
  );
}

/** The layered graphite waves at the foot of the page (concept symbol "slojevi"). */
function Layers() {
  return (
    <svg className={s.layers} viewBox="0 0 1440 558" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path className={s.layerSheet} d="M0 120C240 60 480 40 720 90S1200 150 1440 70V558H0Z" />
      <path className={s.layerCard} d="M0 230C260 170 520 200 760 230S1180 190 1440 150V558H0Z" />
      <path className={s.layerHover} d="M0 330C300 290 560 300 800 330S1200 300 1440 260V558H0Z" />
      <path className={s.layerLine} vectorEffect="non-scaling-stroke" d="M0 318C280 296 520 344 820 332S1220 290 1440 306" />
      <path className={s.layerRule1} d="M0 400C300 370 600 390 880 410S1240 370 1440 380V558H0Z" />
      <path className={s.layerRule2} d="M0 470C320 440 620 470 900 480S1260 450 1440 460V558H0Z" />
      <path className={s.layerRule3} d="M0 520C360 500 700 530 1000 520S1300 505 1440 515V558H0Z" />
    </svg>
  );
}

/**
 * E-1 Prijava in the host (paritet 2101), drawn after the concept
 * koncepti/prijava: a centred column on the line background, no boxed card.
 * The states: zadano, pomoc (help open, first details closed), preusmjeravanje
 * (role=status, bar, disabled button), greska (role=alert, "Pokušaj ponovno" and
 * "Na početnu"), nedostupno and bezuloge (role=status, "Odjava" with its dialog).
 * AAI@EduHr is the only way in (D-09): no role picker, e-mail or password
 * field; the button is a link to the login route, so it works without script.
 */
export default function SignInScreen({ view, href, onStart, base = "", onEnrolled }: SignInScreenProps) {
  const { work, app, locale } = useLocale();
  const p = work.prijava;
  const extra = signInTextFor(locale);
  const messages = messagesFor(locale === "en" ? "en" : "hr");
  const footer = messages.landing.footer;
  const start = (event: { preventDefault(): void }) => {
    event.preventDefault();
    onStart();
  };
  const notice = view === "signedOut"
    ? { title: work.signInState.signedOutTitle, body: work.signInState.signedOutBody }
    : view === "expired" ? { title: work.access.expiredTitle, body: work.access.expiredBody } : null;

  const brand = (size: number, year: boolean) => (
    <a className={s.brand} href="/" data-edge>
      <Mark width={size} height={size} />
      {messages.app.name}
      {year ? <>{" "}<small>{footer.year}</small></> : null}
    </a>
  );

  const home = <a className={s.quiet} href="/" data-edge>{work.auth.home}</a>;
  const retry = <a className={`${s.button} ${s.primary}`} href={href} onClick={start}>{work.auth.retry}</a>;

  const logo = (
    <span className={s.logo}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a static SVG of the public folder; next/image gives an SVG nothing. */}
      <img className={s.logoDark} src={AAI_LOGO_DARK} alt="AAI@EduHr" width={134} height={32} />
      {/* eslint-disable-next-line @next/next/no-img-element -- as above. */}
      <img className={s.logoLight} src={AAI_LOGO_LIGHT} alt="AAI@EduHr" width={134} height={32} />
    </span>
  );
  const aaiNote = <p className={s.aai}>{logo}{p.passwordNote}</p>;

  // PAR2-A1 (E-1): the help sits below the role text, open for `pomoc`.
  const help = (
    <details open={view === "help"}>
      <summary>{p.helpSummary}<Chevron /></summary>
      <div>
        <h3>{p.helpAaiTitle}</h3>
        <p>
          {p.helpAaiBody}{" "}
          <a href={AAI_HELP_URL} target="_blank" rel="noopener noreferrer">{p.helpAaiLink}<LinkArrow external /></a>
        </p>
        <h3>{p.helpAccessTitle}</h3>
        <p>{extra.helpAccessBody}</p>
      </div>
    </details>
  );

  // The paragraph names the account in the ink colour, not in a heavier weight.
  const bodyParts = p.cardBody.split("AAI@EduHr");
  const body: ReactNode = bodyParts.length === 2
    ? <>{bodyParts[0]}<b>AAI@EduHr</b>{bodyParts[1]}</>
    : p.cardBody;

  const heading = (id: string) => (
    <h1 id={id} className={s.title}>
      <span className={s.line}>{p.heading}</span>
      <span className={`${s.line} ${s.second}`}>{p.headingMore} {p.headingAccent}</span>
    </h1>
  );

  let content;
  if (view === "redirecting") {
    content = (
      <>
        {heading("prijava-naslov")}
        <div className={s.state} role="status" aria-labelledby="prijava-kartica">
          <h2 id="prijava-kartica" className={s.stateTitle}>{app.host.signInRedirecting}</h2>
          <div className={s.bar} aria-hidden="true"><span /></div>
          <div className={s.actions}>
            <button type="button" className={`${s.button} ${s.primary}`} disabled>
              {p.button}
              <Arrow />
            </button>
          </div>
          {aaiNote}
        </div>
      </>
    );
  } else if (view === "refused") {
    // P-15: a refusal is not a fault of the sign-in, so there is no "Pokušaj ponovno".
    content = (
      <>
        {heading("prijava-naslov")}
        <div className={s.state} role="alert" aria-labelledby="prijava-kartica">
          <h2 id="prijava-kartica" className={s.stateTitle}>{extra.refusedTitle}</h2>
          <p className={s.text}>{extra.refusedBody}</p>
          <p className={s.text}>{extra.refusedContact}</p>
          <div className={s.actions}>{home}</div>
        </div>
      </>
    );
  } else if (view === "failed" || view === "unavailable") {
    content = (
      <>
        {heading("prijava-naslov")}
        <div className={s.state} role="alert" aria-labelledby="prijava-kartica">
          <h2 id="prijava-kartica" className={s.stateTitle}>{view === "failed" ? work.auth.failedTitle : extra.unavailableTitle}</h2>
          <p className={s.text}>{view === "failed" ? work.auth.failedBody : work.auth.unavailableBody}</p>
          <div className={s.actions}>
            {retry}
            {view === "failed" ? home : null}
          </div>
        </div>
      </>
    );
  } else if (view === "noRole" && onEnrolled) {
    // ARH-B1a (O5): a student joins a course with a code; a teacher or staff member waits for the administrator.
    content = (
      <>
        {heading("prijava-naslov")}
        <div className={s.state} aria-labelledby="prijava-kartica">
          <h2 id="prijava-kartica" className={s.stateTitle}>{extra.unconfirmedTitle}</h2>
          <p className={s.text}>{extra.unconfirmedBody}</p>
          <p className={s.text}>{extra.unconfirmedStudent}</p>
          <div className={s.enrol}>
            <EnrolForm signInHref={signInHref()} navigate={(to) => window.location.assign(to)} onEnrolled={onEnrolled} />
          </div>
          <p className={s.text}>{extra.unconfirmedStaff}</p>
          <div className={s.actions}>
            <SignOutDialogButton className={s.plain} />
          </div>
        </div>
      </>
    );
  } else if (view === "noRole") {
    content = (
      <>
        {heading("prijava-naslov")}
        <div className={s.state} role="status" aria-labelledby="prijava-kartica">
          <h2 id="prijava-kartica" className={s.stateTitle}>{app.host.signInNoRoleTitle}</h2>
          <p className={s.text}>{app.host.signInNoRoleBody} {extra.noRoleWho}</p>
          <p className={s.text}>{extra.noRoleContact}</p>
          <div className={s.actions}>
            <SignOutDialogButton className={s.plain} />
          </div>
        </div>
      </>
    );
  } else {
    content = (
      <>
        {heading("prijava-kartica")}
        <p className={s.text}>{body}</p>
        {notice ? (
          <div className={s.notice} role="status">
            <strong>{notice.title}</strong> {notice.body}
          </div>
        ) : null}
        <div className={s.actions}>
          <a className={`${s.button} ${s.primary}`} href={href} onClick={start}>
            {p.button}
            <Arrow />
          </a>
        </div>
        {aaiNote}
        <div className={s.more}>
          <div className={s.role}>
            <h2>{p.roleTitle}</h2>
            <p>{p.roleBody}</p>
          </div>
          <details>
            <summary>{p.codeSummary}<Chevron /></summary>
            <div><p>{p.codeNote}</p></div>
          </details>
          {help}
        </div>
      </>
    );
  }

  return (
    <div className={s.screen}>
      <DisplayPrefs />
      <header className={s.top}>
        {brand(32, false)}
        <nav aria-label={messages.landing.header.nav} className={s.topNav}>
          {/* TEMA-1: the same moon and sun as the landing header. */}
          <ThemeSwitch compact text={{ theme: app.profile.display.theme.label, themeDark: app.profile.display.theme.options.dark, themeLight: app.profile.display.theme.options.light }} />
          <a className={s.back} href="/" data-edge>{p.back}</a>
        </nav>
      </header>
      <div className={s.backdrop} aria-hidden="true" />
      <main id="sadrzaj" tabIndex={-1} className={s.main}>
        <Layers />
        <section className={s.entry} aria-labelledby={view === "signIn" || view === "help" || view === "signedOut" || view === "expired" ? "prijava-kartica" : "prijava-naslov"}>
          {content}
        </section>
      </main>
      <footer className={s.foot}>
        <div className={s.footInner}>
          <span className={s.footBrand}>{brand(26, true)}</span>
          <nav className={s.footLinks} aria-label={footer.nav}>
            {FOOTER_LINKS.map((link) => (
              <a key={link.key} href={appHref(base, link.path)}>{footer[link.key]}</a>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** The card of an account signed in through AAI@EduHr that the server answered 403: no role (A-5), outside the shell. */
export function NoRoleScreen({ onEnrolled }: { onEnrolled?: () => void }) {
  return <SignInScreen view="noRole" href="/" onStart={() => undefined} onEnrolled={onEnrolled} />;
}
