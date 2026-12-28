"use client";

import { Card } from "@ductura/ui";

import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import sheet from "../sheet/sheet.module.css";
import { workTeamText as t } from "./messages.hr";
import { byName, categoriesInOrder, CATEGORY_ORDER, countOf, fullName, isReady } from "./model";
import type { Category, ContributionRead, ContributionView } from "./read";

type Member = Extract<ContributionView, { state: "ready" }>["members"][number];
type Props = { read: ContributionRead | null; retry: () => void };

const amount = (member: Member, category: Category): number => categoriesInOrder(member.categories).find((c) => c.category === category)!.codePoints;

/**
 * WEB-V19-GRUPA: what the server recorded for the parts of a team, the same for the student and the teacher.
 * Members are in alphabetical order, categories in the contract's order, numbers are counts of characters; there is
 * no share, no order by amount, no colour, no threshold and no "high" or "low". "Nije dokaz autorstva" is always
 * there. Loading, error, "not ready" and "failed" are different things, and none of them is an empty table.
 * `read` is null while it loads.
 */
export function Contribution({ read, retry }: Props) {
  if (read === null || read.kind === "signedOut") return <ListSkeleton label={t.contribution.loading} />;
  if (read.kind !== "ok") {
    return <LoadAlert body={read.kind === "notFound" ? t.gone : t.contribution.unavailable}
      retry={read.kind === "unavailable" ? { label: t.retry, onRetry: retry } : undefined} />;
  }
  const view = read.view;
  if (!isReady(view)) {
    return view.state === "failed"
      ? <div data-testid="contribution-state"><LoadAlert body={t.contribution.failed} retry={{ label: t.retry, onRetry: retry }} /></div>
      : <p role="status" data-testid="contribution-state">{t.contribution[view.state]}</p>;
  }
  const members = byName(view.members);
  return (
    <>
      <p>{t.contribution.lead}</p>
      <p role="note" data-testid="contribution-notice">{t.contribution.notice}</p>
      <div data-testid="contribution-table">
        <div className={sheet.scroll} role="region" aria-label={t.contribution.title} tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">{t.contribution.way}</th>
                {members.map((m, i) => <th key={i} scope="col" data-n="" data-testid="contribution-member"><strong>{fullName(m)}</strong></th>)}
              </tr>
            </thead>
            <tbody>
              {CATEGORY_ORDER.map((category) => (
                <tr key={category}>
                  <th scope="row">{t.contribution.categories[category]}</th>
                  {members.map((m, i) => <td key={i} data-n="">{countOf(amount(m, category))}</td>)}
                </tr>
              ))}
              <tr>
                <th scope="row">{t.contribution.total}</th>
                {members.map((m, i) => <td key={i} data-n="">{countOf(m.totalCodePoints)}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/** The same in the teacher's card. */
export const ContributionCard = (props: Props) => <Card level={2} title={t.contribution.title}><Contribution {...props} /></Card>;
