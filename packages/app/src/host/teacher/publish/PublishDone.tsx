"use client";

import { ActionRow, LinkArrow, Notice } from "@ductura/ui";
import { useContext } from "react";

import { appHref } from "../../../../../../src/components/shell/nav";
import { HostContext } from "../../context";

import { publishHr } from "./messages.hr";

/** What the teacher sees after a confirmed publish: the confirmation and a link back to the courses (no automatic jump). */
export function PublishDone() {
  const host = useContext(HostContext);
  return (
    <Notice>
      <p>{publishHr.published}</p>
      {host && <ActionRow><a className="btn secondary" href={appHref(host.base, "/nastavnik/moji-kolegiji")}>{publishHr.toCourses}<LinkArrow /></a></ActionRow>}
    </Notice>
  );
}
