"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { Card, ProblemReportForm } from "@ductura/ui";

import { createApi } from "../../../../../src/client/api.ts";
import { sendProblemReport, type ProblemReportCall } from "../../../../../src/components/support/problem-report-send.ts";
import { INITIAL_FORM, createSender, formView, scheduleUnlock, type FormState } from "../../../../../src/components/support/index.ts";
import { messagesHr } from "../../../../../locales/hr.ts";

import type { StatementText } from "./statement";

const APP_VERSION = "0.1.0";
const s = messagesHr.support;

/**
 * "Prijavite prepreku" (PRAVO-PRISTUPACNOST-IZJAVA): the same form and the same
 * route as "Prijavi problem" (support.problem-report.post), with its one
 * category fixed to "technical" and the description marked, so the maintainer
 * reads it as an accessibility barrier. The route asks for a session; a visitor
 * without one is told so by the form's own text and has the contact above.
 */
export function createBarrierCall(prefix: string, api: ProblemReportCall): ProblemReportCall {
  return (id, input) => api(id, { body: { ...input.body, description: prefix + input.body.description } });
}

const transport: ProblemReportCall = async (id, input) => {
  const api = createApi() as unknown as (id: string, input: unknown) => Promise<{ ok: boolean; status: number; body?: unknown }>;
  const answer = await api(id, input);
  return answer.ok ? { ok: true, status: answer.status, body: answer.body } : { ok: false, status: answer.status, body: answer.body };
};

export default function BarrierReport({ text }: { text: StatementText["barrier"] }) {
  const pathname = usePathname();
  const [state, setState] = useState<FormState>(INITIAL_FORM);
  const [now, setNow] = useState(() => Date.now());
  const sender = useRef<ReturnType<typeof createSender> | null>(null);
  sender.current ??= createSender((body) => sendProblemReport(createBarrierCall(text.prefix, transport), body, Date.now()));
  const view = useMemo(() => ({ ...formView(state, now), categories: [] }), [state, now]);
  const button = view.button === null ? null : { ...view.button, label: state.step.kind === "failed" ? s.retry : text.send };

  const submit = async () => {
    const next = await sender.current!(state, Date.now(), { appVersion: APP_VERSION, pathname, syncState: null, userAgent: navigator.userAgent }, setState);
    setState(next);
  };
  useEffect(
    () => scheduleUnlock(state.step, Date.now(), (run, ms) => window.setTimeout(run, ms), window.clearTimeout, () => setNow(Date.now())),
    [state.step],
  );

  return (
    <Card title={text.heading} level={2}>
      <ProblemReportForm
        view={{ ...view, button }}
        labels={{
          intro: text.intro, categoryLegend: s.categoryLegend, description: text.description, attachedTitle: s.attachedTitle,
          attached: [s.attachedPage, s.attachedBrowser, s.attachedVersion.replace("{version}", APP_VERSION)], noContent: s.noContent,
        }}
        description={state.description}
        onDescription={(description) => setState({ ...state, description })}
        onCategory={() => {}}
        onSubmit={() => void submit()}
      />
    </Card>
  );
}
