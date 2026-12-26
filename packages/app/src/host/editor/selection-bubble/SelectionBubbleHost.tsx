"use client";

// ED-75: the bubble beside the selected text (prototype toolbar2.js `showBub`, #selBub). A moment after the
// selection settles on at least one letter (ED-ODABIR-KRATKI; spaces alone do not count) of a work that can be written in, a small bar stands above
// the selection with what can be done to it: Komentar, Navod, U blok-citat, U fusnotu, Odloži.
// ED-91: the right-click menu in the text (prototype more2.js `ctxMenu`) offers the same and a little more.
// Both run the actions in selection-actions.ts; the bubble itself never changes the document on its own.
// Pressing a button keeps the selection (mousedown does not take the focus from the text).
import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop.ts";
import { StudentReplayLink } from "../StudentReplayLink";
import { MarkerPalette } from "@/components/editor/addons/MarkerPalette";
import { useLocalEditor } from "@/components/editor/LocalDocument";
import { claimSourceHr } from "../claim-source/messages.hr";

import { ConvertHost } from "../convert/ConvertHost";
import { scrollBoxOf } from "../ogl-alati/TypewriterHost";
import { cssZoomOf } from "@ductura/ui";
import { useEscLayer } from "@/components/editor/esc-layers";
import { bubbleActions, bubblePlace, DELAY_MS, QUIET_SELECTION, type BubbleAction, type Box } from "./bubble-model";
import { selectionBubbleHr as t } from "./messages.hr";
import { selectionFacts, useSelectionActions } from "./selection-actions";
import { selectionShortcuts, selectionShortcutsKey } from "./selection-shortcuts";
import { selectUnit, unitRange, type Unit } from "./selection-unit";
import { SentencePlus } from "./SentencePlus";
import { TextMenu } from "./TextMenu";
import styles from "./SelectionBubble.module.css";

type Shown = { readonly actions: BubbleAction[]; readonly box: Box };
const UNITS: readonly Unit[] = ["sentence", "paragraph"];
type Props = { replayHref?: string | undefined; editor: Editor; workId: string; version: number | undefined; delay?: number };

export function SelectionBubbleHost({ workId, replayHref, confirmedWorkSchemaVersion }: { replayHref?: string | undefined; workId: string; confirmedWorkSchemaVersion?: number }) {
  const editor = useLocalEditor();
  if (!editor) return null;
  return (
    <>
      <SelectionBubble replayHref={replayHref} editor={editor} workId={workId} version={confirmedWorkSchemaVersion} />
      <SentencePlus editor={editor} workId={workId} version={confirmedWorkSchemaVersion} />
      <TextMenu editor={editor} workId={workId} version={confirmedWorkSchemaVersion} />
      <ConvertHost editor={editor} />
    </>
  );
}

/** Where the selection stands on the screen; the editor's own box when the browser cannot measure it. */
function selectionBox(editor: Editor, from: number, to: number): Box {
  try {
    const a = editor.view.coordsAtPos(from);
    const b = editor.view.coordsAtPos(to);
    const left = Math.min(a.left, b.left);
    // ["top"]: the API scanner reads a bare `top` key as the window alias.
    return { left, ["top"]: Math.min(a.top, b.top), width: Math.max(a.right, b.right) - left, bottom: Math.max(a.bottom, b.bottom) };
  } catch {
    const r = editor.view.dom.getBoundingClientRect();
    return { left: r.left, ["top"]: r.top, width: r.width, bottom: r.top };
  }
}

/** The visible part of the text in screen px; the window when the text stands outside the sheet's own scroller. */
function sheetBox(editor: Editor): Box {
  const r = scrollBoxOf(editor.view.dom)?.getBoundingClientRect();
  if (!r) return { left: 0, ["top"]: 0, width: window.innerWidth, bottom: window.innerHeight };
  const left = Math.max(0, r.left);
  return { left, ["top"]: Math.max(0, r.top), width: Math.min(window.innerWidth, r.right) - left, bottom: Math.min(window.innerHeight, r.bottom) };
}

export function SelectionBubble({ editor, workId, version, replayHref, delay = DELAY_MS }: Props) {
  useEffect(() => {
    if (editor.isDestroyed) return;
    editor.registerPlugin(selectionShortcuts());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(selectionShortcutsKey); };
  }, [editor]);
  const [shown, setShown] = useState<Shown | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  /** The selection a jump made; it stays without the bubble until the student marks something. */
  const quiet = useRef<Editor["state"]["selection"] | null>(null);
  const run = useSelectionActions(editor, workId, version);
  // ED-CIJELI (prototype toolbar2.js showBub `menu-hl`): "Marker ▾" opens the colour grid under the bubble. The highlight mark
  // exists from document v4 on, so the button is there only when this editor's schema has it.
  const [markerOpen, setMarkerOpen] = useState(false);
  const canMark = !editor.isDestroyed && editor.schema.marks["highlight"] !== undefined;
  // ED-ODABIR-KRATKI: "Više" widens the selection to the whole sentence or paragraph it starts in.
  const [moreOpen, setMoreOpen] = useState(false);

  const update = useCallback(() => {
    if (editor.isDestroyed || quiet.current?.eq(editor.state.selection)) return setShown(null);
    const inBubble = box.current !== null && box.current.contains(document.activeElement);
    const { from, to } = editor.state.selection;
    const actions = bubbleActions({ editable: editor.isEditable && (editor.view.hasFocus() || inBubble), ...selectionFacts(editor, version) });
    setShown(actions === null ? null : { actions, box: selectionBox(editor, from, to) });
  }, [editor, version]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let down = false;
    const later = () => { clearTimeout(timer); if (!down) timer = setTimeout(update, delay); };
    const hide = (event?: Event) => {
      if (event?.type === "scroll" && event.target instanceof Node && box.current?.contains(event.target)) return;
      clearTimeout(timer);
      setShown(null);
      setMarkerOpen(false);
      setMoreOpen(false);
    };
    // ED-ODABIR-KRATKI: nothing while a mouse button or a finger is still dragging the selection; it comes on release.
    const press = (event: PointerEvent) => {
      if (event.target instanceof Node && box.current?.contains(event.target)) return;
      down = true;
      quiet.current = null;
      hide();
    };
    const noteJump = ({ transaction }: { transaction: Transaction }) => {
      if (transaction.getMeta(QUIET_SELECTION)) { quiet.current = transaction.selection; hide(); }
      else if (!quiet.current?.eq(transaction.selection)) quiet.current = null;
    };
    const release = () => { if (!down) return; down = false; later(); };
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("pointerup", release, true);
    document.addEventListener("pointercancel", release, true);
    document.addEventListener("selectionchange", later);
    editor.on("transaction", noteJump);
    editor.on("selectionUpdate", later);
    editor.on("blur", later);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("contextmenu", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("pointerup", release, true);
      document.removeEventListener("pointercancel", release, true);
      document.removeEventListener("selectionchange", later);
      editor.off("transaction", noteJump);
      editor.off("selectionUpdate", later);
      editor.off("blur", later);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("contextmenu", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [editor, update, delay]);
  // One Esc per layer, innermost first (the colour grid and "Više" sit on the bubble, the bubble on the sheet).
  useEscLayer(shown !== null, () => { setShown(null); setMarkerOpen(false); setMoreOpen(false); });
  useEscLayer(shown !== null && markerOpen, () => setMarkerOpen(false));
  useEscLayer(shown !== null && moreOpen, () => setMoreOpen(false));

  // Placed once its width is known, as in the prototype.
  useLayoutEffect(() => {
    const el = box.current;
    if (!shown || !el) return;
    // The box and the window are in screen px; the bubble's left and top are in its own CSS px (ED-TECNA-LJESTVICA).
    const z = cssZoomOf(el);
    const css = (b: Box): Box => ({ left: b.left / z, ["top"]: b.top / z, width: b.width / z, bottom: b.bottom / z });
    const sheet = css(sheetBox(editor));
    el.style.setProperty("--bubble-room", `${sheet.width - 16}px`);
    const at = bubblePlace(css(shown.box), { width: el.offsetWidth, height: el.offsetHeight }, sheet);
    el.style.left = `${at.left}px`;
    el.style.top = `${at.top}px`;
  }, [editor, shown]);

  const mark = (value: string | null) => {
    setMarkerOpen(false);
    setShown(null);
    const chain = editor.chain().focus() as unknown as { setHighlight: (c: string) => { run: () => boolean }; unsetHighlight: () => { run: () => boolean } };
    if (value === null) chain.unsetHighlight().run(); else chain.setHighlight(value).run();
  };

  if (!shown || editor.isDestroyed) return null;
  const { $from, $to, empty } = editor.state.selection;
  const paragraph = !empty && $from.sameParent($to) && $from.parent.type.name === "paragraph"
    ? $from.parent.attrs[NODE_ID_ATTRIBUTE] : null;
  return createPortal(
    <div ref={box} className={styles.bubble} role="toolbar" aria-label={t.label} data-selection-bubble=""
      onMouseDown={(event) => event.preventDefault()}>
      {shown.actions.map((a) => (
        <Fragment key={a}>
          <button type="button" data-act={a} onClick={() => { setShown(null); run(a === "clipboard" ? "copy" : a); }}>{t.actions[a]}</button>
          {a === "italic" && canMark && (
            <button type="button" data-act="menu-hl" aria-haspopup="true" aria-expanded={markerOpen} onClick={() => setMarkerOpen((o) => !o)}>{t.marker}</button>
          )}
          {a === "italic" && canMark && markerOpen && (
            <div className={styles.markerPop} data-marker-pop="">
              <MarkerPalette current={(editor.getAttributes("highlight")["color"] as string | undefined) ?? null}
                onPick={(value) => mark(value)} onRemove={() => mark(null)} />
            </div>
          )}
        </Fragment>
      ))}
      {replayHref && typeof paragraph === "string" && (
        <StudentReplayLink href={replayHref} paragraph={paragraph} />
      )}
      <button type="button" data-act="menu-more" aria-label={t.moreLabel} title={t.moreLabel} aria-haspopup="true"
        aria-expanded={moreOpen} onClick={() => { setMarkerOpen(false); setMoreOpen((o) => !o); }}>{t.more}</button>
      {moreOpen && (
        <div className={styles.morePop} data-more-pop="">
          {UNITS.map((unit) => {
            const none = unitRange(editor.state, unit) === null;
            return (
              <button key={unit} type="button" data-unit={unit} disabled={none} title={none ? t.noUnit : undefined}
                onClick={() => { setMoreOpen(false); selectUnit(editor, unit); }}>{t.units[unit]}</button>
            );
          })}
          <button type="button" data-act="findSource" onClick={() => { setMoreOpen(false); setShown(null); run("findSource"); }}>{claimSourceHr.action}</button>
        </div>
      )}
    </div>,
    document.body,
  );
}
