"use client";

import { Button, Card, FileInput, PageFrame, TextField } from "@ductura/ui";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { appHref } from "@/components/index";

import { useHost } from "../../context";
import { checkLogoFile, toBase64, type LogoCheck } from "../institution-branding/upload";
import pageStyles from "../operator-page.module.css";
import { BACK_TO_MEASURES } from "./path";
import styles from "./institutions.module.css";
import { institutionsMessages as t } from "./messages.hr";
import { appointAdministrator, createInstitution, readInstitutions, setBranding, type Institution, type InstitutionsData, type InstitutionsState, type WriteResult } from "./read";
import { EMPTY_DRAFT, invalidFields, newRef, onboardingOf, sortEvents, sortInstitutions, type Draft, type DraftField } from "./view";

const stamp = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Zagreb" });
const when = (iso: string) => stamp.format(new Date(iso));

/** "failed": the server refused the step. "unconfirmed": no answer to rely on, so the step may have been written. */
type StepState = "pending" | "done" | "failed" | "unconfirmed" | "skipped";
type Progress = { created: StepState; admin: StepState; branding: StepState; failure: Exclude<WriteResult["kind"], "done"> | null; existing: boolean };
const FRESH: Progress = { created: "pending", admin: "pending", branding: "pending", failure: null, existing: false };
type Chosen = Extract<LogoCheck, { ok: true }>;

const stateText = (s: StepState) => t.progress[s];

function InstitutionItem({ item }: { item: Institution }) {
  const o = onboardingOf(item);
  return (
    <li className={styles.item} data-e2="institution" data-slug={item.slug}>
      <h3>{item.displayName ?? t.list.unnamed}</h3>
      <p className={styles.meta}>{t.list.slug}: {item.slug}. {t.list.home}: {item.aaiHomeOrg ?? t.list.noHome}. {t.list.createdAt} {when(item.createdAt)}.</p>
      <p>{t.seats.summary(item.studentSeats, item.teacherSeats, item.networkEngineerSeats, item.institutionAdminSeats)}</p>
      <p><strong>{o.done === o.total ? t.onboarding.done : t.onboarding.steps(o.done, o.total)}</strong></p>
      <ul className={styles.progress} aria-label={`${t.list.state}: ${item.displayName ?? item.slug}`}>
        <li>{t.onboarding.created}</li>
        <li>{o.admin ? `${t.onboarding.admin}. ${t.onboarding.adminCount(item.administrators)}` : t.onboarding.adminMissing}</li>
        <li>{o.branded ? t.onboarding.branded : t.onboarding.brandedMissing}</li>
      </ul>
    </li>
  );
}

function Board({ data }: { data: InstitutionsData }) {
  const events = sortEvents(data.events);
  return (
    <>
      {data.truncated && <p role="status" className={styles.line}>{t.truncated}</p>}
      <Card title={t.list.title} level={2} empty={data.institutions.length === 0 ? t.list.empty : undefined}>
        {data.institutions.length > 0 ? <ul className={styles.list} aria-label={t.list.label} data-e2="institutions">{sortInstitutions(data.institutions).map((i) => <InstitutionItem key={i.slug} item={i} />)}</ul> : null}
      </Card>
      <Card title={t.events.title} level={2} empty={events.length === 0 ? t.events.empty : undefined}>
        {events.length > 0 ? <ul className={styles.progress} aria-label={t.events.label}>{events.map((e) => <li key={e.eventId}>{t.events.line(when(e.at), t.events.action[e.action], e.slug)}</li>)}</ul> : null}
      </Card>
    </>
  );
}

const ERROR_FOR: Record<DraftField, string> = {
  slug: t.wizard.errors.slug, displayName: t.wizard.errors.displayName, aaiHomeOrg: t.wizard.errors.aaiHomeOrg,
  studentSeats: t.wizard.errors.seats, teacherSeats: t.wizard.errors.seats, networkEngineerSeats: t.wizard.errors.seats, institutionAdminSeats: t.wizard.errors.seats,
  adminId: t.wizard.errors.adminId, shortLabel: t.wizard.errors.shortLabel,
};

function Wizard({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [touched, setTouched] = useState<readonly DraftField[]>([]);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [busy, setBusy] = useState(false);
  /** The entry the running or stopped writes belong to; while it stands, the fields and the way back are closed. */
  const [sent, setSent] = useState<{ draft: Draft; chosen: Chosen | null } | null>(null);
  /** The server may have saved an unconfirmed first step, so no later refusal of it reopens the entry. */
  const doubted = useRef(false);
  const refs = useRef({ created: newRef("created"), admin: newRef("admin"), branding: newRef("branding") });
  const outcome = useRef<HTMLParagraphElement>(null);
  // Each run sets a new progress object, so a repeated refusal is announced again.
  useEffect(() => { if (progress !== null) outcome.current?.focus(); }, [progress]);
  const fileId = useId();
  const set = (field: DraftField) => (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [field]: event.target.value }));
  const err = (field: DraftField) => (touched.includes(field) && invalidFields(draft, stepOf[field]).includes(field) ? { error: ERROR_FOR[field] } : {});
  const stepOf: Record<DraftField, 0 | 1 | 2 | 3> = { slug: 0, displayName: 0, aaiHomeOrg: 0, studentSeats: 1, teacherSeats: 1, networkEngineerSeats: 1, institutionAdminSeats: 1, adminId: 2, shortLabel: 3 };
  const locked = sent !== null;

  const next = (event: FormEvent) => {
    event.preventDefault();
    if (step === 4) return void submit();
    const bad = invalidFields(draft, step);
    setTouched((all) => [...all, ...bad]);
    if (bad.length === 0 && logoError === null) setStep((n) => (n + 1) as typeof step);
  };

  async function choose(file: File | undefined) {
    if (file === undefined) { setChosen(null); setLogoError(null); return; }
    const check = await checkLogoFile(file);
    if (!check.ok) { setChosen(null); setLogoError(t.wizard.errors.logo[check.problem]); return; }
    setChosen(check); setLogoError(null);
  }

  /** The three writes go one after another; a step that the server confirmed is not repeated, and a refusal stops the run. */
  async function submit() {
    // A retry repeats the entry that was sent, not what the fields hold by then.
    const entry = sent ?? { draft, chosen };
    const { draft: d, chosen: logo } = entry;
    setSent(entry);
    setBusy(true);
    const p: Progress = { ...(progress ?? FRESH), failure: null };
    const stop = (key: "created" | "admin" | "branding", result: Exclude<WriteResult, { kind: "done" }>) => { p[key] = result.kind === "failed" ? "unconfirmed" : "failed"; p.failure = result.kind; };
    if (p.created !== "done") {
      const r = await createInstitution({ slug: d.slug, displayName: d.displayName, aaiHomeOrg: d.aaiHomeOrg, studentSeats: Number(d.studentSeats), teacherSeats: Number(d.teacherSeats), networkEngineerSeats: Number(d.networkEngineerSeats), institutionAdminSeats: Number(d.institutionAdminSeats), requestRef: refs.current.created });
      if (r.kind === "done") { p.created = "done"; p.existing = r.created === false; } else stop("created", r);
    }
    if (p.failure === null && p.admin !== "done") {
      const r = await appointAdministrator(d.slug, { hrEduPersonUniqueId: d.adminId, requestRef: refs.current.admin });
      if (r.kind === "done") p.admin = "done"; else stop("admin", r);
    }
    if (p.failure === null && p.branding !== "done" && p.branding !== "skipped") {
      if (d.shortLabel === "") p.branding = "skipped";
      else {
        const r = await setBranding(d.slug, { shortLabel: d.shortLabel, logoMediaType: logo?.mediaType ?? null, logoBase64: logo === null ? null : toBase64(logo.bytes), requestRef: refs.current.branding });
        if (r.kind === "done") p.branding = "done"; else stop("branding", r);
      }
    }
    if (p.created === "unconfirmed") doubted.current = true;
    if (p.created === "failed" && !doubted.current) {
      // Nothing was saved: the entry can be corrected and goes out as a new request.
      refs.current.created = newRef("created");
      setSent(null);
    }
    setProgress(p);
    setBusy(false);
    if (p.created === "done") onDone();
  }

  const finished = progress !== null && progress.failure === null;
  const failure = progress?.failure ?? null;
  return (
    <Card title={t.wizard.title} level={2}>
      <form className={styles.form} onSubmit={next} noValidate data-e2="institution-wizard">
        <ol className={styles.steps} aria-label={t.wizard.title}>
          {t.wizard.steps.map((name, i) => <li key={name} aria-current={i === step ? "step" : undefined}>{i + 1}. {name}</li>)}
        </ol>
        <h3 className={styles.line}>{t.wizard.stepOf(step + 1, t.wizard.steps.length, t.wizard.steps[step]!)}</h3>
        {step === 0 && (
          <>
            <TextField label={t.wizard.data.slug} hint={t.wizard.data.slugHint} value={draft.slug} onChange={set("slug")} disabled={locked} autoComplete="off" {...err("slug")} />
            <TextField label={t.wizard.data.displayName} value={draft.displayName} onChange={set("displayName")} disabled={locked} {...err("displayName")} />
            <TextField label={t.wizard.data.aaiHomeOrg} hint={t.wizard.data.aaiHomeOrgHint} value={draft.aaiHomeOrg} onChange={set("aaiHomeOrg")} disabled={locked} autoComplete="off" {...err("aaiHomeOrg")} />
          </>
        )}
        {step === 1 && (
          <div className={styles.seats}>
            <TextField label={t.wizard.seats.student} hint={t.wizard.seats.hint} inputMode="numeric" value={draft.studentSeats} onChange={set("studentSeats")} disabled={locked} {...err("studentSeats")} />
            <TextField label={t.wizard.seats.teacher} hint={t.wizard.seats.hint} inputMode="numeric" value={draft.teacherSeats} onChange={set("teacherSeats")} disabled={locked} {...err("teacherSeats")} />
            <TextField label={t.wizard.seats.networkEngineer} hint={t.wizard.seats.hint} inputMode="numeric" value={draft.networkEngineerSeats} onChange={set("networkEngineerSeats")} disabled={locked} {...err("networkEngineerSeats")} />
            <TextField label={t.wizard.seats.institutionAdmin} hint={t.wizard.seats.hint} inputMode="numeric" value={draft.institutionAdminSeats} onChange={set("institutionAdminSeats")} disabled={locked} {...err("institutionAdminSeats")} />
          </div>
        )}
        {step === 2 && <TextField label={t.wizard.admin.id} hint={t.wizard.admin.hint} value={draft.adminId} onChange={set("adminId")} autoComplete="off" disabled={locked} {...err("adminId")} />}
        {step === 3 && (
          <>
            <TextField label={t.wizard.brand.shortLabel} hint={t.wizard.brand.shortLabelHint} value={draft.shortLabel} onChange={set("shortLabel")} disabled={locked} {...err("shortLabel")} />
            <div>
              <label htmlFor={fileId}>{t.wizard.brand.logo}</label>
              <FileInput id={fileId} accept="image/png,image/webp" disabled={locked} aria-describedby={`${fileId}-note`} aria-invalid={logoError ? true : undefined} onChange={(e) => { void choose(e.target.files?.[0]); }} />
              <p id={`${fileId}-note`} className={styles.line} role={logoError ? "alert" : undefined}>{logoError ?? (chosen === null ? t.wizard.skipBranding : t.wizard.brand.logoChosen(chosen.mediaType === "image/png" ? "PNG" : "WebP", chosen.width, chosen.height))}</p>
            </div>
          </>
        )}
        {step === 4 && (
          <div>
            <h4 className={styles.line}>{t.wizard.review.title}</h4>
            <ul className={styles.progress} aria-label={t.wizard.review.title}>
              <li>{draft.displayName} ({draft.slug}), {draft.aaiHomeOrg}</li>
              <li>{t.seats.summary(Number(draft.studentSeats), Number(draft.teacherSeats), Number(draft.networkEngineerSeats), Number(draft.institutionAdminSeats))}</li>
              <li>{t.wizard.review.adminLine(draft.adminId)}</li>
              <li>{draft.shortLabel === "" ? t.wizard.review.brandNone : t.wizard.review.brandLine(draft.shortLabel, (sent ?? { chosen }).chosen !== null)}</li>
            </ul>
          </div>
        )}
        {progress !== null && (
          <div data-e2="institution-progress">
            <h4 className={styles.line}>{t.progress.title}</h4>
            <ul className={styles.progress} aria-label={t.progress.title}>
              <li>{t.progress.created}: {stateText(progress.created)}</li>
              <li>{t.progress.adminAppointed}: {stateText(progress.admin)}</li>
              <li>{t.progress.brandingSet}: {stateText(progress.branding)}</li>
            </ul>
            {progress.existing && <p role="status" className={styles.line}>{t.progress.existing}</p>}
            {finished && <p ref={outcome} tabIndex={-1} role="status" className={styles.line}>{t.progress.allDone}</p>}
            {failure !== null && <p ref={outcome} tabIndex={-1} role="alert" className={styles.line}>{t.status[failure]} {t.progress.partial}</p>}
          </div>
        )}
        <div className={styles.actions}>
          {!finished && step > 0 && !locked && <Button type="button" tone="quiet" onClick={() => setStep((n) => (n - 1) as typeof step)}>{t.wizard.back}</Button>}
          {!finished && step < 4 && <Button type="submit">{t.wizard.next}</Button>}
          {!finished && step === 4 && <Button type="submit" busy={busy}>{failure !== null ? t.progress.retry : t.wizard.submit}</Button>}
          <Button type="button" tone="quiet" onClick={onClose}>{finished ? t.progress.close : t.wizard.cancel}</Button>
        </div>
      </form>
    </Card>
  );
}

/** NF-O-USTANOVE-WEB: the list of institutions with the state of onboarding, and the wizard of a new one. States: loading, empty, error with a retry, denied. */
export default function InstitutionsPage() {
  const { base, role } = useHost();
  const [view, setView] = useState<InstitutionsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [wizard, setWizard] = useState(false);
  useEffect(() => {
    let active = true;
    void readInstitutions().then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt]);
  const retry = () => { setView({ kind: "loading" }); setAttempt((n) => n + 1); };
  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="institutions-page">
      <PageFrame title={t.title} lede={t.lead}>
        <p className={styles.line}><a href={appHref(base, "/operater/izlazak-ustanove")}>Izlazak ustanove</a></p>
        <p className={styles.line}><a href={appHref(base, BACK_TO_MEASURES)}>{t.back}</a></p>
        {view.kind === "ready" && !wizard && <div className={styles.actions}><Button onClick={() => setWizard(true)}>{t.newInstitution}</Button></div>}
        {/* Outside the states of the list: its requestRefs and outcome must survive a reread that fails. */}
        {wizard && <Wizard onClose={() => setWizard(false)} onDone={() => setAttempt((n) => n + 1)} />}
        {view.kind === "loading" && <Card title={t.list.title} level={2} busy />}
        {view.kind === "denied" && <Card title={t.list.title} level={2} error={t.denied} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.list.title} level={2} error={t.unavailable} />
            <Button onClick={retry}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && <Board data={view.data} />}
      </PageFrame>
    </section>
  );
}
