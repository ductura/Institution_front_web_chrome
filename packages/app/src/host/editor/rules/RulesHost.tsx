"use client";

// WEB-2135 (paritet E): "Zahtjevi rada" with the faculty profile, and the "Fakultet i profil" dialog.
// The profile comes from sign-in and the assignment in the real app; until the server gives it, invented
// profiles are shown and the Lekta package is "nedostupno" (Q-11). A collaborator only reads.
import { useEffect, useMemo, useState } from "react";

import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { OglModal } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { fill, rulesHr as t } from "./messages.hr";
import { readRealRules, type RealRules } from "../rules-real/assignment-rules-read";
import { readFormatRules, type RulesRead } from "../format-check/format-rules-port";
import { FacultyPicker, UnitTable } from "./FacultyViews";
import { RulesView } from "./RulesView";
import { setActiveProfile } from "../areas/skeleton/active-profile";
import { readStudentProfileTools } from "../../../../../../src/client/profile-tools.ts";
import { DEFAULT_PROFILE_ID, profileById, type RuleProfile, type ToolKey } from "./profiles";
import { itemsOf, toggleTick, type Ticks, type WorkStats } from "./rules-model";

export type RulesRole = "student" | "teacher" | "collaborator";
type View = "rules" | "faculty" | "table";

export const TOAST_MS = 3200;

type Props = {
  role?: RulesRole;
  /** Submitted or read-only works cannot be changed. */
  readOnly?: boolean;
  stats?: WorkStats | null;
  /** Profile named by the assignment; the general academic work when absent. */
  profileId?: string | null;
  /** ED-CIJELI: when given, the dialog reads the assignment's real word range and Lekta profile id. */
  assignmentId?: string | null;
  /** Test seam for the real-rules read. */
  readReal?: typeof readRealRules;
  /** Test seam for the faculty rules (extended format-rules route). */
  readFormat?: typeof readFormatRules;
  /** Test seam for the read of the assignment's tools. */
  readTools?: typeof readStudentProfileTools;
};

export function RulesHost({ role = "student", readOnly = false, stats = null, profileId = null, assignmentId = null, readReal = readRealRules, readFormat = readFormatRules, readTools = readStudentProfileTools }: Props) {
  const [real, setReal] = useState<RealRules | null>(null);
  const [format, setFormat] = useState<RulesRead | null>(null);
  const [realTools, setRealTools] = useState<readonly ToolKey[] | null>(null);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("rules");
  const [chosen, setChosen] = useState<string>(profileById(profileId)?.id ?? DEFAULT_PROFILE_ID);
  const [ticks, setTicks] = useState<Ticks>({});
  const [unitId, setUnitId] = useState<string>(profileById(chosen)?.unitId ?? "");
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const locked = readOnly || role === "collaborator";
  const profile = profileById(chosen);
  const items = useMemo(() => (profile ? itemsOf(profile, stats) : []), [profile, stats]);

  // WEB-DIZ-B-V21: the toolbar (formula, code, "Kostur rada") follows the profile chosen here.
  useEffect(() => {
    if (role !== "student") return;
    setActiveProfile(chosen);
    return () => setActiveProfile(null);
  }, [chosen, role]);

  useEffect(() => {
    if (!open || !assignmentId) return;
    let live = true;
    void readReal(assignmentId).then((rules) => { if (live) setReal(rules); });
    return () => { live = false; };
  }, [open, assignmentId, readReal]);

  useEffect(() => {
    if (!open || !assignmentId) return;
    let live = true;
    void readFormat(assignmentId).then((read) => { if (live) setFormat(read); });
    return () => { live = false; };
  }, [open, assignmentId, readFormat]);

  useEffect(() => {
    if (!open || !assignmentId || role !== "student") return;
    let live = true;
    void readTools(assignmentId).then((res) => { if (live) setRealTools(res.ok ? res.tools : null); }, () => { if (live) setRealTools(null); });
    return () => { live = false; };
  }, [open, assignmentId, role, readTools]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const ticked = ticks[chosen] ?? {};
  const close = () => { setOpen(false); setView("rules"); };
  const pick = (next: RuleProfile) => {
    setChosen(next.id);
    setToast(fill(t.faculty.changed, { label: next.label }));
  };

  // ED-60: opened from the view menu (dialog-request), as in the prototype; nothing is drawn under the shell.
  useDialogRequest("rules", () => setOpen(true));

  if (!open) return null;
  // Each view is a window of its own, as in the sample: the key moves the focus to the new one.
  return (
    <OglModal key={view} wide onClose={close} title={view === "rules" ? t.card.title : view === "faculty" ? t.faculty.title : t.faculty.tableTitle}>
      {view === "rules" && profile ? (
        <RulesView real={real} format={format} asked={!!assignmentId} realTools={realTools} profile={profile} items={items} ticked={ticked} locked={locked} role={role} readOnly={readOnly}
          onTick={(key) => setTicks((current) => toggleTick(current, chosen, key))}
          onChange={() => { setUnitId(profile.unitId); setView("faculty"); }} onLeave={close} />
      ) : null}
      {view === "faculty" ? (
        <FacultyPicker chosen={chosen} unitId={unitId} query={query} locked={locked} role={role} readOnly={readOnly}
          onQuery={setQuery} onUnit={setUnitId} onPick={pick} onTable={() => setView("table")} onDone={close} />
      ) : null}
      {view === "table" ? (
        <UnitTable onGo={(id) => { setUnitId(id); setView("faculty"); }} onBack={() => setView("faculty")} />
      ) : null}
      <p role="status">{toast}</p>
    </OglModal>
  );
}
