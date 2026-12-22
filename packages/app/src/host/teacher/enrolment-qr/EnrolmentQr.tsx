"use client";

import { useState } from "react";

import { Button } from "@ductura/ui";

import { useHost } from "../../context";
import { enrolLink, enrolQr } from "./model";
import { enrolmentQrMessages as t } from "./messages.hr";

/** Black modules on white whatever the theme, because a phone camera reads only that. */
export function EnrolmentQr({ code, origin }: { code: string; origin?: string }) {
  const { base } = useHost();
  const [open, setOpen] = useState(false);
  const where = origin ?? (typeof window === "undefined" ? "" : window.location.origin);
  const qr = enrolQr(enrolLink(where, base, code));
  if (qr === null) return <p className="meta" data-testid="kod-qr-nedostupan">{t.unavailable}</p>;
  return (
    <div data-testid="kod-qr">
      <Button type="button" tone="secondary" size="small" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? t.hide : t.show}
      </Button>
      {open ? (
        <>
          <h3>{t.title}</h3>
          <p className="meta">{t.lead}</p>
          <svg viewBox={`0 0 ${qr.size} ${qr.size}`} width={qr.size * 5} height={qr.size * 5} role="img" aria-label={t.alt} shapeRendering="crispEdges">
            <rect width={qr.size} height={qr.size} fill="#ffffff" />
            <path d={qr.d} fill="#000000" />
          </svg>
        </>
      ) : null}
    </div>
  );
}
