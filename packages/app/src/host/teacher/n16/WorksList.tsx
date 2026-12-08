"use client";

// N-16 (VIZ-N3): the list of mentored works. DIZ-KARTICE-MENTORSTVA: each work is a card of "Moji zadaci":
// the student, then the title and type of the work and its state in words, then "Otvori rad" for a started work.
import { TaskCard, TaskCardLink, TaskCardList } from "@ductura/ui";

import { messagesHr } from "../../../../../../locales/hr";
import type { MentoredWork } from "../../../../../../src/components/teacher/mentored-works-read";
import { byFamilyName, liveHref, stateText, studentName, workTypeText } from "../../../../../../src/components/teacher/mentored-works-view";
import { appHref } from "../../../../../../src/components/shell/nav";
import { PinButton } from "../../shell/pins/PinButton";
import { courseSlot } from "../../student/home/desk";

const mw = messagesHr.mentoredWorks;

/** The state sentence of the prototype: "Seminarski rad „Naslov”. U pisanju." */
export function workLine(work: MentoredWork): string {
  const type = workTypeText(work);
  const state = stateText(work);
  return `${type === "" ? "" : `${type} `}„${work.title}”. ${state.endsWith(".") ? state : `${state}.`}`;
}

export function WorksList({ works, base }: { works: readonly MentoredWork[]; base: string }) {
  if (works.length === 0) {
    return (
      <section className="card center" aria-labelledby="bez-mentorstava">
        <h2 id="bez-mentorstava">{mw.empty}</h2>
        <p className="note">{mw.emptyHint}</p>
      </section>
    );
  }
  return (
    <TaskCardList aria-label={mw.listTitle}>
      {byFamilyName(works).map((work) => {
        const href = liveHref(work);
        // Each work in its own hue, as each course on the student's cards.
        return (
          <TaskCard key={work.mentorshipId} as="li" slot={courseSlot(work.title)} marks={{ "data-testid": "mentored-work" }}
            title={studentName(work)} meta={workLine(work)}
            action={href === null ? null : <TaskCardLink href={appHref(base, href)}>{mw.open}</TaskCardLink>}
            tools={href === null ? undefined : <PinButton href={href} label={work.title} />} />
        );
      })}
    </TaskCardList>
  );
}
