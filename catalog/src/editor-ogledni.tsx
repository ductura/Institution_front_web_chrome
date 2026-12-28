import { Editor } from "@tiptap/core";
import { Button, type Command } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { createEditorExtensionsV2 } from "@/editor";

import {
  AllTools, CaseDialog, EditHoldNotice, FindReplaceDialog, OglModal, PrikazMenu, SaveStateDialog, SideBySide, SpotlightTour, WorkHead,
  WorkWindows, type TourStep, type WorkWindow,
} from "../../src/components/index.ts";
import { PRIKAZ_ITEM } from "../../src/components/editor/layout-prefs/PrikazMenu.tsx";
import { LAYOUTS } from "../../src/components/editor/layout-prefs/preferences.ts";
import { OglButton, OglCheck, OglEmpty, OglEntry, OglField, OglFoot, OglInfoBox, OglNote, OglTitleRow } from "../../src/components/editor/ogl-modal/OglModal.tsx";
import type { SaveStateShown } from "../../src/components/editor/save-state/save-state-store.ts";
import type { CatalogState } from "./coverage";

// The sample-work (ogledni rad) dialogs of the editor, ED-OGL. Invented example text only; no real people or student work.
// Every one of them takes over the page (modal dialog, or a veil over the editor), so each state opens from its own button,
// as the palette and the shortcut dialogs do. The three helper modules (ogl-dialog/parts.tsx, panels/parts.tsx and
// panels/icons.tsx) are not screens: their pieces show inside OglModal, SaveStateDialog and WorkHead below.
const nothing = () => undefined;

const note = (text: string, rest?: ReactNode) => <><p>{text}</p>{rest}</>;

function Opener({ label, disabled = false, children }: { label: string; disabled?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={() => setOpen(true)}>{label}</Button>
    {open ? children(() => setOpen(false)) : null}
  </>;
}

// AllTools -----------------------------------------------------------------------------------------------------------------
const TOOLS: Command[] = [
  { id: "bold", label: "Podebljano", hint: "Ctrl+B", group: "Oblikovanje" },
  { id: "italic", label: "Kurziv", hint: "Ctrl+I", group: "Oblikovanje" },
  { id: "find", label: "Traži u radu", hint: "Ctrl+F", group: "Rad" },
  { id: "locked", label: "Dodaj izvor", group: "Rad", disabled: true },
];
function AllToolsExample({ commands }: { commands: Command[] }) {
  const [ran, setRan] = useState("");
  return <>
    <Opener label="Otvori sve alate">
      {(close) => <AllTools open commands={commands} onRun={(id) => { setRan(id); close(); }} onClose={close} />}
    </Opener>
    <p role="status">{ran === "" ? "" : `Pokrenuto: ${ran}`}</p>
  </>;
}

// CaseDialog ---------------------------------------------------------------------------------------------------------------
function CaseExample({ disabled = false }: { disabled?: boolean }) {
  const [picked, setPicked] = useState("");
  return <>
    <Opener label="Promijeni velika i mala slova" disabled={disabled}>
      {(close) => <CaseDialog onPick={(entry) => { setPicked(entry); close(); }} onClose={close} />}
    </Opener>
    <p role="status">{picked === "" ? "" : `Odabrano: ${picked}`}</p>
  </>;
}

// SideBySide ---------------------------------------------------------------------------------------------------------------
type Blocks = Parameters<typeof SideBySide>[0]["comparison"]["blocks"];
const SAMPLE_BLOCKS: Blocks = [
  { kind: "heading", level: 1, change: "unchanged", text: "Ogledni seminar" },
  { kind: "paragraph", change: "removed", text: "Prva inačica uvoda stoji ovdje." },
  { kind: "paragraph", change: "added", text: "Druga inačica uvoda stoji ovdje." },
  { kind: "paragraph", change: "unchanged", text: "Zaključak ostaje isti." },
  { kind: "paragraph", change: "added", text: "Dodan je jedan odlomak." },
];
const sideBySide = (blocks: Blocks, note_: string, disabled = false) => note(note_,
  <Opener label="Usporedi jedno pored drugog" disabled={disabled}>
    {(close) => <SideBySide comparison={{ from: 1, to: 2, blocks }} fromLabel="Predaja 1" toLabel="Predaja 2" onClose={close} />}
  </Opener>);

// FindReplaceDialog --------------------------------------------------------------------------------------------------------
function FindReplaceExample({ text, editable = true }: { text: string; editable?: boolean }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  useEffect(() => {
    const created = new Editor({
      extensions: createEditorExtensionsV2(), editable,
      content: { type: "doc", content: text === "" ? [{ type: "paragraph" }] : [{ type: "paragraph", content: [{ type: "text", text }] }] },
    });
    setEditor(created);
    return () => { created.destroy(); };
  }, [text, editable]);
  return editor === null ? <p role="status">Učitavanje uređivača…</p> : (
    <Opener label="Traži i zamijeni">
      {(close) => <FindReplaceDialog editor={editor as never} open onClose={close} />}
    </Opener>
  );
}

// OglModal (and the sample's markup helpers) -------------------------------------------------------------------------------
function OglModalExample({ variant }: { variant: CatalogState }) {
  return (
    <Opener label="Otvori prozor" disabled={variant === "onemogućeno"}>
      {(close) => (
        <OglModal title="Ogledni prozor" onClose={close} error={variant === "greška" ? "Nije moguće spremiti promjenu." : undefined}>
          {variant === "prazno" ? <OglEmpty>Još nema zapisa.</OglEmpty> : null}
          {variant === "učitavanje" ? <OglNote>Učitavanje zapisa…</OglNote> : null}
          {variant === "puno" || variant === "greška" ? <>
            <OglField name="Naziv"><input type="text" defaultValue="Ogledni seminar" /></OglField>
            <OglCheck label="Cijela riječ" checked onChange={nothing} />
            <OglTitleRow title="Pronađeno 2" />
            <OglInfoBox title="Ogledna bilješka" body="Tekst oglednog zapisa." />
            <OglEntry icon="Search" title="Ogledni redak" small="Dodatni opis" onClick={nothing} />
          </> : null}
          <OglFoot>
            <OglButton kind="quiet" onClick={close}>Zatvori</OglButton>
            <OglButton kind="primary" icon="Check" disabled={variant === "učitavanje"} onClick={close}>Spremi</OglButton>
          </OglFoot>
        </OglModal>
      )}
    </Opener>
  );
}

// SaveStateDialog ----------------------------------------------------------------------------------------------------------
const saveState = (shown: SaveStateShown, text: string, disabled = false) => note(text,
  <Opener label="Stanje spremanja" disabled={disabled}>{(close) => <SaveStateDialog shown={shown} onClose={close} />}</Opener>);

// EditHoldNotice -----------------------------------------------------------------------------------------------------------
// It stands over the page while the sheet is held, so each state shows it with its own button. The empty state gives the
// sheet back: there the page has the notice's region and no sentence.
function HoldExample({ text, held = true, disabled = false }: { text: string; held?: boolean; disabled?: boolean }) {
  const [on, setOn] = useState(false);
  return note(text, <>
    <Button aria-pressed={on} disabled={disabled} onClick={() => setOn(!on)}>Zaključan list</Button>
    {on ? <EditHoldNotice held={held} /> : null}
  </>);
}

// SpotlightTour ------------------------------------------------------------------------------------------------------------
const PART_STEPS: TourStep[] = [
  { section: "Gornja traka", title: "Stanje spremanja", text: "Ovdje se vidi je li tekst spremljen.", target: "[data-catalog-part=\"save\"]" },
  { section: "Lijevi stupac", title: "Sadržaj rada", text: "Poglavlja rada na jednom mjestu.", target: "[data-catalog-part=\"contents\"]" },
  { section: "Desni stupac", title: "Komentari", text: "Komentari i prijedlozi uz rad.", target: "[data-catalog-part=\"comments\"]" },
];
function TourExample({ steps, withParts = true, disabled = false }: { steps: readonly TourStep[]; withParts?: boolean; disabled?: boolean }) {
  const [last, setLast] = useState("");
  return <>
    {withParts ? <p>
      <span data-catalog-part="save">Spremljeno na uređaju</span>{" "}
      <span data-catalog-part="contents">Sadržaj</span>{" "}
      <span data-catalog-part="comments">Komentari</span>
    </p> : null}
    <Opener label="Pokreni vodič" disabled={disabled}>
      {(close) => <SpotlightTour steps={steps} onClose={(how) => { setLast(how); close(); }} />}
    </Opener>
    <p role="status">{last === "" ? "" : `Vodič je zatvoren: ${last}`}</p>
  </>;
}

// WorkHead / WorkWindows ---------------------------------------------------------------------------------------------------
const windowExample = (win: WorkWindow, text: string, disabled = false) => note(text,
  <Opener label="Otvori prozor rada" disabled={disabled}>{(close) => <WorkWindows assignmentId="ogledni-zadatak" open={win} onClose={close} />}</Opener>);

const SETTINGS = <button type="button" role="menuitem" className={PRIKAZ_ITEM}>Prilagodi panel</button>;
const noSettings = <button type="button" role="menuitem" className={PRIKAZ_ITEM} disabled>Prilagodi panel</button>;

type Entry = Record<CatalogState, () => ReactNode>;

export const editorOglEntries = {
  SpotlightTour: {
    prazno: () => note("Dijelovi vodiča nisu na stranici: vodič se sam zatvara.", <TourExample steps={PART_STEPS} withParts={false} />),
    učitavanje: () => note("Vodič s jednim korakom.", <TourExample steps={PART_STEPS.slice(0, 1)} />),
    greška: () => note("Korak čiji dio nije na stranici preskače se.",
      <TourExample steps={[...PART_STEPS.slice(0, 1), { section: "Desni stupac", title: "Nema ga", text: "Taj dio nije na stranici.", target: "[data-catalog-part=\"missing\"]" }]} />),
    puno: () => <TourExample steps={PART_STEPS} />,
    onemogućeno: () => note("Vodič se ne može pokrenuti.", <TourExample steps={PART_STEPS} disabled />),
  },
  AllTools: {
    prazno: () => note("Nema alata za prikaz.", <AllToolsExample commands={[]} />),
    učitavanje: () => note("Alati se učitavaju: popis je za sada samo jedan alat.", <AllToolsExample commands={TOOLS.slice(0, 1)} />),
    greška: () => note("Alat koji se ne može pokrenuti prikazan je prigušeno.", <AllToolsExample commands={TOOLS.filter((tool) => tool.disabled === true)} />),
    puno: () => <AllToolsExample commands={TOOLS} />,
    onemogućeno: () => note("Prozor se ne može otvoriti.", <Opener label="Otvori sve alate" disabled>{() => null}</Opener>),
  },
  CaseDialog: {
    prazno: () => note("Ništa nije odabrano.", <CaseExample />),
    učitavanje: () => note("Odabir se obrađuje.", <CaseExample />),
    greška: () => note("Odabir nije moguće promijeniti.", <CaseExample />),
    puno: () => <CaseExample />,
    onemogućeno: () => note("Rad je zaključan.", <CaseExample disabled />),
  },
  SideBySide: {
    prazno: () => sideBySide([], "Verzije nemaju razlike."),
    učitavanje: () => sideBySide(SAMPLE_BLOCKS.slice(0, 1), "Usporedba se učitava: stoji samo prvi redak."),
    greška: () => sideBySide(SAMPLE_BLOCKS.filter((block) => block.change === "removed"), "Samo uklonjen tekst."),
    puno: () => sideBySide(SAMPLE_BLOCKS, "Uklonjeno i dodano stoji u istom retku."),
    onemogućeno: () => sideBySide(SAMPLE_BLOCKS, "Usporedba nije dostupna.", true),
  },
  FindReplaceDialog: {
    prazno: () => note("Prazan rad.", <FindReplaceExample text="" />),
    učitavanje: () => note("Uređivač se učitava.", <FindReplaceExample text="Ogledni tekst." />),
    greška: () => note("Pojave u izvornom citatu ne mijenjaju se.", <FindReplaceExample text="Ogledni tekst o oglednim rukopisima." />),
    puno: () => <FindReplaceExample text="Ogledni tekst o oglednim rukopisima. Ogledni zaključak." />,
    onemogućeno: () => note("Rad je zaključan: traži se, ne mijenja.", <FindReplaceExample text="Ogledni tekst." editable={false} />),
  },
  PrikazMenu: {
    prazno: () => <PrikazMenu layout={LAYOUTS[0]} settings={SETTINGS} />,
    učitavanje: () => <PrikazMenu layout={LAYOUTS[1]} settings={SETTINGS} />,
    greška: () => <PrikazMenu layout={LAYOUTS[2]} settings={SETTINGS} />,
    puno: () => <PrikazMenu layout={LAYOUTS[0]} onLayout={nothing} onPicked={nothing} settings={SETTINGS} />,
    onemogućeno: () => <PrikazMenu layout={LAYOUTS[0]} settings={noSettings} />,
  },
  OglModal: {
    prazno: () => <OglModalExample variant="prazno" />,
    učitavanje: () => <OglModalExample variant="učitavanje" />,
    greška: () => <OglModalExample variant="greška" />,
    puno: () => <OglModalExample variant="puno" />,
    onemogućeno: () => <OglModalExample variant="onemogućeno" />,
  },
  SaveStateDialog: {
    prazno: () => saveState({ level: null, blocked: false }, "Nema stanja spremanja."),
    učitavanje: () => saveState({ level: "device", blocked: false }, "Spremljeno na ovom uređaju, čeka poslužitelj."),
    greška: () => saveState({ level: "error", blocked: false }, "Spremanje nije dostupno."),
    puno: () => saveState({ level: "server", blocked: false }, "Poslužitelj je potvrdio primitak."),
    onemogućeno: () => saveState({ level: "device", blocked: true }, "Rad je otvoren u drugoj kartici.", false),
  },
  EditHoldNotice: {
    prazno: () => <HoldExample text="List je otključan: obavijesti nema." held={false} />,
    učitavanje: () => <HoldExample text="Izmjena čeka poslužitelj." />,
    greška: () => <HoldExample text="Poslužitelj ne odgovara; list se vraća nakon isteka roka." />,
    puno: () => <HoldExample text="Obavijest se može zatvoriti, a list ostaje zaključan." />,
    onemogućeno: () => <HoldExample text="U radu samo za čitanje nema zaključavanja." disabled />,
  },
  WorkHead: {
    prazno: () => <WorkHead assignmentId="ogledni-zadatak" title="" />,
    učitavanje: () => note("Radnje koje čekaju stranicu prigušene su.", <WorkHead assignmentId="ogledni-zadatak" title="Ogledni seminar" />),
    greška: () => note("Bez mreže predaja nije dostupna.", <WorkHead assignmentId="ogledni-zadatak" title="Ogledni seminar" />),
    puno: () => <WorkHead assignmentId="ogledni-zadatak" title="Ogledni seminar" />,
    onemogućeno: () => note("Predani rad nema predaje.", <WorkHead assignmentId="ogledni-zadatak" title="Ogledni seminar" readOnly />),
  },
  WorkWindows: {
    prazno: () => windowExample("minutes", "Nema zapisnika sa sastanaka."),
    učitavanje: () => windowExample("origin", "Dnevnik podrijetla čita se s uređaja."),
    greška: () => windowExample("planner", "Plan s neispravnim ciljem ne sprema se."),
    puno: () => windowExample("templates", "Predlošci za bilješke."),
    onemogućeno: () => windowExample("templates", "Prozor se ne može otvoriti.", true),
  },
} satisfies Record<string, Entry>;
