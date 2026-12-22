"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Card } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { AuthorResponse } from "./AuthorResponse";
import { Denied, Lines, Marks, notAnswer, PeerFrame } from "./Frame";
import { peerReviewText as t } from "./messages.hr";
import { dayLabel, inSentOrder } from "./model";
import { readReceived, type Read, type ReceivedView } from "./read";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();

/**
 * Student: "Primljene recenzije" of one assignment (WEB-V19-RECENZIJA-STUDENT, over student.peer-reviews-received.get).
 * The reviews of the own work, as the server gives them: by rubric and a general comment, never with who wrote
 * them and never with a number, a mark or an order of quality; they come in the order they were sent. A withdrawn
 * review is not in the answer. `call` is for tests.
 */
type Props = { assignmentId: string; call?: () => Api };

export default function ReceivedPage(props: Props) {
  return <ReceivedReviews key={props.assignmentId} {...props} />;
}

function ReceivedReviews({ assignmentId, call = defaultCall }: Props) {
  const { base } = useHost();
  const region = useRegion("hr");
  const here = appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova/primljene`);
  const [read, setRead] = useState<Read<ReceivedView> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void readReceived(call(), assignmentId).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setRead(result);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, assignmentId]);
  const retry = useCallback(() => { setRead(null); setAttempt((n) => n + 1); }, []);

  if (read?.kind === "denied") return <Denied />;
  const frame = (children: ReactNode) => (
    <PeerFrame title={t.received.title} lede={t.received.lead}
      back={{ href: appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova`), label: t.received.linkToList }}>{children}</PeerFrame>
  );
  const pending = notAnswer(read, t.received.review, retry);
  if (pending !== null || read === null || read.kind !== "ok") return frame(pending);
  const reviews = inSentOrder(read.view.reviews);

  return frame(
    <>
      {reviews.length === 0 && <Card level={2} title={t.received.review}><Marks anonymous={false} /><p data-testid="received-none">{t.received.none}</p></Card>}
      {reviews.map((review, i) => (
        <Card key={review.reviewId} level={2} title={t.received.review}>
          {i === 0 && <Marks anonymous={false} />}
          <p>{t.received.submittedAt.replace("{date}", dayLabel(review.submittedAt, region))}</p>
          <div data-testid="received-review">
            {review.byRubric.map((rubric) => (
              <section key={rubric.key}>
                <h3>{rubric.label}</h3>
                <Lines text={rubric.text} />
              </section>
            ))}
            {review.general !== null && (
              <section>
                <h3>{t.received.general}</h3>
                <Lines text={review.general} />
              </section>
            )}
          </div>
          {review.moderated && <AuthorResponse assignmentId={assignmentId} review={review} call={call} here={here} onReread={retry} />}
        </Card>
      ))}
    </>,
  );
}
