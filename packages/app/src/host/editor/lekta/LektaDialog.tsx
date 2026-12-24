"use client";

import { useMemo, useState } from "react";
import type { Editor } from "@tiptap/core";

import { requestDialog, useDialogOffered } from "@/components/editor/commands/dialog-request";
import { requestPanel } from "@/components/editor/layout-prefs/open-panel";
import { coverCardState } from "@/components/editor/pages/CoverCard";
import { CoverDialog } from "@/components/editor/pages/CoverDialog";
import { applyCover, coverDraftOf, readCover, sheetHasCover } from "@/components/editor/pages/cover-v4";
import { numbersText, spacingText, typeSize } from "@/components/editor/pages/format-text";
import type { PageFormat } from "@/components/editor/pages/page-format";
import { SectionPreview } from "../paged/SectionPreview";
import { PageFormatDialog } from "@/components/editor/pages/PageFormatDialog";
import { OglButton, OglFoot, OglModal } from "@/components/editor/ogl-modal/OglModal";
import { useSettledDoc } from "@/components/editor/use-editor-read";
import type { RulesRead } from "../format-check/format-rules-port";
import { OglRow } from "../ogl-naredbe-b/OglRow";
import { requestPregledView, requestPregledWholeWork } from "../right/pregled-view";
import { More, Muted, Rows, ValueRow } from "../rules/RuleRows";
import { canCiteAfterSelection } from "../sources-mention/mention-model";
import { insertSourceAction, openSourceEdit } from "../sources-mention/new-source-request";
import { applyFormatAction, formatActions, pageChecks, type Fix } from "./format-actions";
import { lektaCheck } from "./lekta-check";

type View = "home" | "cover" | "format" | "sources" | "check";
type Props = {
  editor: Editor;
  writable: boolean;
  schemaVersion?: number;
  format: PageFormat;
  read: RulesRead | null;
  onClose: () => void;
};

export function LektaDialog({ editor, writable, schemaVersion, format, read, onClose }: Props) {
  const [view, setView] = useState<View>("home");
  const [feedback, setFeedback] = useState("");
  const [limit, setLimit] = useState(4);
  const pages = useMemo(() => pageChecks(format, read), [format, read]);
  const rules = useDialogOffered("rules");
  const doc = useSettledDoc(editor);
  const fixes = useMemo(() => doc ? formatActions(doc, read) : [], [doc, read]);
  const check = useMemo(() => doc && lektaCheck(doc, read), [doc, read]);
  if (!doc || !check || editor.isDestroyed) return null;
  const editable = writable && editor.isEditable;
  const coverState = coverCardState({ schemaVersion, sheet: { hasCover: sheetHasCover(editor), editable }, readOnly: !editable });
  const cover = readCover(editor);
  const canSource = editable && !!editor.schema.nodes.citation && Array.isArray(doc.attrs.sources);
  const canCite = canSource && canCiteAfterSelection(editor.state);
  const back = () => { setFeedback(""); setLimit(4); setView("home"); };
  const fixOne = (fix: Fix) => {
    const done = editable && applyFormatAction(editor, doc, read, fix);
    setFeedback(done ? `Ispravljen je odlomak ${fix.block}. Promjenu možeš poništiti u uređivaču.`
      : "Rad ili pravila su se promijenili. Ponovno otvori provjeru.");
  };
  const finish = () => {
    onClose();
    requestAnimationFrame(() => { if (!editor.isDestroyed && !document.querySelector("dialog[open]")) editor.view.focus(); });
  };
  if (view === "cover" && coverState === "open") return <CoverDialog value={coverDraftOf(cover)} rules={format.coverRules}
    onApply={(draft) => {
      if (!writable || editor.isDestroyed || !editor.isEditable) return false;
      const done = applyCover(editor, draft);
      return done === "set" || done === "unchanged";
    }} onClose={back} />;
  if (view === "format") return <PageFormatDialog format={format} onClose={back}><SectionPreview editor={editor} /></PageFormatDialog>;

  const row = (id: string, label: string, detail: string, run: () => void, disabled = false) => (
    <OglRow title={label} small={detail} data-lekta={id} disabled={disabled} onClick={run} />
  );
  const sourceLine = `U radu ${check.sources}, citirano ${check.used}`;
  const hasRules = read?.kind === "ready";
  const note = read === null ? "Učitavam pravila zadatka" : !hasRules ? "Pravila zadatka trenutačno nisu dostupna"
    : "Provjera trenutačnog teksta prema pravilima zadatka";
  const home = view === "home" || view === "cover";
  return (
    <OglModal key={home ? "home" : view} title="Lekta" onClose={home ? finish : back} closeLabel={home ? "Zatvori" : "Natrag"}>
      <div data-lekta-view={view}>
        {home && <>
          {row("cover", "Naslovnica", coverState === "older" ? "Ovaj oblik dokumenta ne podržava uređivanje naslovnice."
            : coverState !== "open" ? "Naslovnica je zaključana."
            : [cover?.study, cover?.place, cover?.date].filter(Boolean).join(", ") || "Uredi studij, mjesto i datum",
          () => setView("cover"), coverState !== "open")}
          {row("format", "Oblik rada", `${format.font}, ${typeSize(format)}, prored ${spacingText(format)}, ${numbersText(format)}`, () => setView("format"))}
          {row("sources", "Izvori", sourceLine, () => setView("sources"))}
          {row("check", "Usklađenost", note, () => setView("check"))}
        </>}
        {view === "sources" && <>
          <h3>Izvori</h3>
          {canSource ? <>
            {row("newSource", "Dodaj izvor", "Upiši podatke ili pronađi izvor prema oznaci.", () => { onClose(); insertSourceAction(editor, "newSource"); })}
            {row("cite", "Umetni navod", canCite ? "Odaberi izvor za navod iza označenog teksta." : "Najprije postavi kursor u odlomak.",
              () => { onClose(); insertSourceAction(editor, "cite"); }, !canCite)}
          </> : <p>{editable ? "Ovaj oblik dokumenta ne podržava dodavanje izvora." : "Izvore možeš samo pregledavati."}</p>}
          {row("literature", "Literatura", sourceLine, () => { onClose(); requestPanel("sources"); })}
        </>}
        {view === "check" && <>
          <h3>Usklađenost</h3>
          <Muted>{note}. Provjera ne zaustavlja predaju.</Muted>
          {feedback && <p role="status">{feedback}</p>}
          {fixes.length > 0 && <>
            <h3>Prijedlozi za oblikovanje ({fixes.length})</h3>
            {fixes.slice(0, limit).map((fix) => <div key={fix.kind + fix.pos}>
              {row(fix.kind, fix.kind === "heading" ? "Primijeni stil poglavlja" : "Poravnaj obostrano",
                `Odlomak ${fix.block}, ${fix.label}`, () => fixOne(fix), !editable)}
            </div>)}
            {limit < fixes.length && <OglButton kind="quiet" onClick={() => setLimit((n) => n + 4)}>Prikaži još</OglButton>}
          </>}
          {check.lines.length > 0 && <Rows>
            {check.lines.map((l) => <ValueRow key={l.id} data-lekta-result={l.id} label={l.label} small={l.detail} value={l.state} />)}
          </Rows>}
          {check.citation && row("citationFinding", "Pokaži sporni navod u radu", "Označi prvi navod koji odstupa od pravila.", () => {
            if (editor.isDestroyed || editor.state.doc !== doc || !check.citation) return;
            editor.chain().setTextSelection(check.citation).scrollIntoView().run();
            finish();
          })}
          {check.minimum > 0 && row("sourceCount", "Citirani izvori", `${check.used} od najmanje ${check.minimum} različitih izvora`, () => setView("sources"))}
          {hasRules && check.lines.length === 0 && !check.minimum && <p>Nema dodatnih provjera opsega i poglavlja za ovaj zadatak.</p>}
          {pages.length > 0 && <More summary={`Oblik stranice: odgovara ${pages.filter((p) => p.actual === p.required).length} od ${pages.length}`}>
            <Muted>Usporedba postavki rada s pravilima zadatka. Izvezenu datoteku provjeri zasebno.</Muted>
            <Rows>
              {pages.map((item) => <ValueRow key={item.label} label={item.label} value={item.actual}
                small={item.actual === item.required ? "Odgovara pravilima" : `Propisano ${item.required}`} />)}
            </Rows>
          </More>}
          {row("review", "Pregledaj cijeli rad", "Pronađi mjesta u tekstu koja treba provjeriti.", () => {
            onClose(); requestPanel("review"); requestPregledView("provjere"); requestPregledWholeWork();
          })}
          {row("export", "Oblik za ispis", "Pismo, prored i prijelome stranica provjeri i u izvozu.", () => setView("format"))}
        </>}
        {!home && check.incomplete.map((s) => <div key={s.id}>
          {row("editSource", s.label || "Nepotpun izvor", "Nedostaje " + s.missing.join(", "), () => { onClose(); openSourceEdit(s.id); }, !canSource)}
        </div>)}
      </div>
      <OglFoot>
        {home && rules && <OglButton kind="quiet" onClick={() => { onClose(); requestDialog("rules"); }}>Zahtjevi rada</OglButton>}
        <OglButton kind="soft" onClick={home ? finish : back}>{!home ? "Natrag" : editable ? "Nastavi pisati" : "Zatvori"}</OglButton>
      </OglFoot>
    </OglModal>
  );
}
