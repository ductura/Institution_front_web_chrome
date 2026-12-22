"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, Select } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import { rosterPath } from "../n04/model";
import { groupPath } from "../group-overview/model";
import { analytics, groupNames, inGroup, rubricAnalyticsPath } from "./model";
import { readRubricAnalytics, type AnalyticsRead, type Call } from "./port";
import { rubricAnalyticsMessages as text } from "./messages.hr";

type Ready = Extract<AnalyticsRead, { kind: "ready" | "noRubric" | "notFound" }>;

/**
 * NTE-NOV-3 "Analitika rubrike": per criterion of the assignment's rubric, how many submitted works of the chosen
 * group are at each level and how many are not marked, and the group's weakest criterion. Logic and plain markup
 * only; the look is the -IZGLED pair's (Design Studio).
 */
export default function RubricAnalytics({ courseId, assignmentId, group: initialGroup = "", client, leave }: {
  courseId: string; assignmentId: string; group?: string;
  /** Tests replace the client and where the browser goes to sign in. */
  client?: Call; leave?: (href: string) => void;
}) {
  const { base } = useHost();
  const call = useMemo(() => client ?? createApi(), [client]);
  const [read, setRead] = useState<AnalyticsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [group, setGroup] = useState(initialGroup);

  useEffect(() => {
    let live = true;
    setRead(null);
    void readRubricAnalytics(call, courseId, assignmentId).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") goToSignIn(appHref(base, rubricAnalyticsPath(courseId, assignmentId, initialGroup)), leave);
      setRead(next);
    });
    return () => { live = false; };
  }, [call, courseId, assignmentId, initialGroup, attempt, base, leave]);

  const teacherRead: TeacherRead<Ready> | null = read === null ? null
    : read.kind === "ready" || read.kind === "noRubric" || read.kind === "notFound" ? { kind: "ready", value: read } : { kind: read.kind };
  const title = read !== null && (read.kind === "ready" || read.kind === "noRubric") && read.title !== null ? text.titleOf(read.title) : text.title;
  const back = group === ""
    ? <a className="btn secondary" href={appHref(base, rosterPath(courseId))}>{text.backToRoster}</a>
    : <a className="btn secondary" href={appHref(base, groupPath(courseId, group))}>{text.backToGroup}</a>;

  return (
    <TeacherPage title={title} lead={text.lead} loading={text.loading} read={teacherRead} retry={() => setAttempt((n) => n + 1)}
      unavailable={read?.kind === "notTeacher" ? text.notTeacher : text.unavailable} retryLabel={text.retry} actions={() => back}
      ready={(value) => {
        if (value.kind === "notFound") return <div data-testid="rubrika-nema"><Card title={text.notFoundTitle} level={2} center empty={text.notFoundBody} /></div>;
        if (value.kind === "noRubric") return <div data-testid="rubrika-bez"><Card title={text.noRubricTitle} level={2} center empty={text.noRubricBody} /></div>;
        const groups = groupNames(value.works);
        const chosen = group !== "" && !groups.includes(group) ? "" : group;
        const result = analytics(value.rubric, value.rubricVersion, inGroup(value.works, chosen));
        return (
          <>
            {groups.length > 0 && (
              <Select label={text.groupLabel} value={chosen} onChange={(event) => setGroup(event.target.value)} data-testid="rubrika-grupa"
                options={[{ value: "", label: text.allGroups }, ...groups.map((g) => ({ value: g, label: text.group(g) }))]} />
            )}
            <div data-testid="rubrika-brojke" role="status">
              <p>{text.submitted(result.submitted)}</p>
              {result.unread > 0 && <p>{text.unread(result.unread)}</p>}
              {result.otherVersion > 0 && <p>{text.otherVersion(result.otherVersion)}</p>}
            </div>
            {result.submitted === 0 ? <p className="note" data-testid="rubrika-prazno">{text.noSubmitted}</p> : (
              <>
                <div data-testid="rubrika-najslabiji"><Card title={text.weakestHeading} level={2}>
                  {result.weakest.length === 0 ? <p>{text.weakestNone}</p> : (
                    <>
                      {result.weakest.length > 1 && <p>{text.weakestTie}</p>}
                      <ul>{result.weakest.map((c) => (
                        <li key={c.criterion.id}>{text.weakest(c.criterion.title, c.criterion.levels[0].label, c.levels[0], c.marked)}</li>
                      ))}</ul>
                    </>
                  )}
                </Card></div>
                <div data-testid="rubrika-kriteriji"><Card title={text.criteriaHeading} level={2}>
                  <ul>{result.criteria.map((c) => (
                    <li key={c.criterion.id} data-testid="rubrika-kriterij">
                      <h3>{c.criterion.title}</h3>
                      <ul>
                        {c.criterion.levels.map((level, i) => <li key={i} data-testid="rubrika-razina">{text.levelCount(level.label, c.levels[i as 0 | 1 | 2])}</li>)}
                        <li data-testid="rubrika-bez-oznake">{text.notMarked(c.notMarked)}</li>
                      </ul>
                    </li>
                  ))}</ul>
                </Card></div>
              </>
            )}
          </>
        );
      }} />
  );
}
