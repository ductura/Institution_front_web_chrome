"use client";

import { Button, Drawer, ToastRegion, useToasts } from "@ductura/ui";
import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { editorPanelLayoutsHr as t, messagesHr } from "@/lib/i18n/messages.hr";

import { useSheetTheme } from "../../shell/useSheetTheme";
import sheet from "../EditorPage.module.css";
import { useLocalSignedOutIfAny } from "../LocalDocument";
import { useWorkspaceEditor } from "../experience/WorkspaceDocument";
import { availableWorkPanels, writingPanel, WORK_PANEL_ORDER, WORK_EXPERIENCE_BREAKPOINTS } from "../experience/work-experience";
import manuscript from "./StudentManuscript.module.css";
import { atMost, EditorShellFrame } from "../layout/EditorShell";
import { takeEsc } from "../esc-layers";
import { BelowBarTarget } from "./below-bar";
import { ContentsMenuSlot, studentSidesHr } from "./contents-menu";
import { StudentMasthead } from "./StudentMasthead";
import { ReadingSlot, ReviewSlot, TopBarCenterSlot } from "../WorkspaceTopBar";
import {
  BREAKPOINTS, SHEET_TRUE_WIDTH, DEFAULT_SETTINGS, loadSettings, onSettingsChange, PANEL_WIDTHS, RAIL_WIDTHS, saveSettings, STORAGE_KEY,
} from "../layout/layout-settings";
import shell from "../layout/Layout.module.css";
import styles from "../SidePanels.module.css";
import { LeftPanel, type LeftSections } from "./LeftPanel";
import { PanelSettingsDialog, PanelSettingsOpener } from "./PanelSettings";
import { useOfferLeftLayout } from "./panel-settings-request";
import { FOCUS_MODE_EVENT, FocusModeState, requestedFocus, togglesFocus } from "./focus-mode";
import { CLOSE_DRAWER_EVENT, OPEN_PANEL_EVENT, requestedPanel } from "./open-panel";
import { applyPanelsChoice, PANELS_CHANGED, readPanelsChoice } from "./panels-choice";
import { DEFAULT_PREFERENCES, RIGHT_GROUPS, effectiveLayout, readPreferences, rowShows, visibleGroups, writePreferences, type LayoutPreferences, type Side } from "./preferences";
import { RightPanel, type PanelGroup, type RightSections } from "./RightPanel";
import { REVEAL_SECTION_EVENT, requestRevealSection } from "./reveal-section";
import { DEFAULT_VISIBILITY, sideChoices, togglesPanel, writeVisibility, type SideVisibility } from "./side-visibility";
import { onSplitChange, setSplitOpen, splitRoomChanges, splitIsOpen, useSplitOpen } from "../split/split-open";
import { STRUCTURE_RAIL_EVENT, togglesRail } from "./structure-rail";
import { DOCK_GROUPS, LandscapeKeyboardButton, StudentDock, type DockPart } from "./StudentDock";

const w = messagesHr.workspace;
const serverSnapshot = () => false;

const railQuery = atMost(BREAKPOINTS.rail);
const genericPanelQuery = atMost(BREAKPOINTS.panel);
const workPanelQuery = atMost(WORK_EXPERIENCE_BREAKPOINTS.panel);
const phoneQuery = atMost(BREAKPOINTS.phone);
const dockQuery = atMost(BREAKPOINTS.grid);
/** The sides as drawn: the kept choice, and whether the person asked for the structure while the second view was open. */
type ShownSides = SideVisibility & { readonly beside?: boolean };
/** ED-POB-71: the second view as a column makes the structure step aside until the person asks for it; its drawer does not. */
const railShown = (sides: ShownSides, column: boolean) => sides.rail && (!column || sides.beside === true);

export type EditorPanelLayoutProps = {
  header: ReactNode;
  headerNote?: ReactNode;
  tools: ReactNode;
  focusInTools?: boolean;
  /** ED-TRAKA-GORE: the header is the workspace's top bar, which puts the tools in its middle (no row of their own). */
  toolsInHeader?: boolean;
  /** Keep navigation and the same paper around an immutable submitted document. */
  readOnly?: boolean;
  status: ReactNode;
  title: string;
  /** ED-CIJELI (prototype `#toc` before the document's level-1 title): what stands on the sheet above the work's title. */
  /** The title as a field on the sheet, in place of its text (a skica, which has no assignment to name it). */
  titleField?: ReactNode;
  aboveTitle?: ReactNode;
  children: ReactNode;
  leftSections?: LeftSections;
  rightSections?: RightSections;
  renderWork?: (closeDrawer: () => void) => ReactNode;
  /** Only these right tabs may show, whatever the person keeps (the teacher's live view has no Pomoćnik). */
  rightGroups?: readonly PanelGroup[];
  /** ED-POB-71: the second, read-only view of the work; while open it takes the right panel's column, and the structure steps aside. */
  split?: ReactNode;
};

export function EditorPanelLayout({ header, headerNote, tools, focusInTools = false, toolsInHeader = false, readOnly = false, status, title, titleField, aboveTitle, children, leftSections, rightSections, renderWork, rightGroups: allowed = RIGHT_GROUPS, split }: EditorPanelLayoutProps) {
  const merged = toolsInHeader && tools != null;
  const student = merged && leftSections?.workTitle != null;
  const panelQuery = student ? workPanelQuery : genericPanelQuery;
  const theme = useSheetTheme();
  const reading = useContext(ReadingSlot);
  const narrowRail = useSyncExternalStore(railQuery.subscribe, railQuery.snapshot, serverSnapshot);
  const narrowPanel = useSyncExternalStore(panelQuery.subscribe, panelQuery.snapshot, serverSnapshot);
  const phone = useSyncExternalStore(phoneQuery.subscribe, phoneQuery.snapshot, serverSnapshot);
  const docked = useSyncExternalStore(dockQuery.subscribe, dockQuery.snapshot, serverSnapshot);
  const [stored, setPrefs] = useState(DEFAULT_PREFERENCES);
  // ED-OGL-7: the "Prilagodi panele" choice overrides what the side panels show and the order.
  const [panelsTick, setPanelsTick] = useState(0);
  const prefs = useMemo(() => applyPanelsChoice(stored, readPanelsChoice(phone)), [stored, phone, panelsTick]);
  const [sizes, setSizes] = useState(DEFAULT_SETTINGS);
  const [drawer, setDrawer] = useState<Side | null>(null);
  // ED-PANEL-PREKIDAC: the wide-window columns, kept by the browser (side-visibility.ts).
  const paper = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const panelChosen = useRef(false);
  const [sides, setSides] = useState<ShownSides>(DEFAULT_VISIBILITY);
  // The second view and the panel take turns, so the sheet between the columns is never squeezed. The kept choice stays.
  const splitOpen = useSplitOpen() && split != null;
  const splitNarrow = useSyncExternalStore(genericPanelQuery.subscribe, genericPanelQuery.snapshot, serverSnapshot);
  const railVisible = railShown(sides, splitOpen && !splitNarrow);
  const panelVisible = sides.panel && !splitOpen;
  const changeSides = (change: (old: ShownSides) => Partial<ShownSides>) => setSides((old) => {
    const next = { ...old, ...change(old) };
    writeVisibility({ rail: next.rail, ...(panelChosen.current ? { panel: next.panel } : {}) });
    return next;
  });
  // Each opening starts without the structure; only the person's own click on it is kept, never the opening itself.
  useEffect(() => onSplitChange(() => { if (!splitIsOpen()) setSides((old) => old.beside ? { ...old, beside: false } : old); }), []);
  const setRailVisible = (value: boolean | ((old: boolean) => boolean)) => {
    if (splitIsOpen()) splitRoomChanges();
    changeSides((old) => ({ beside: splitIsOpen(), rail: typeof value === "function" ? value(railShown(old, splitIsOpen() && !genericPanelQuery.snapshot())) : value }));
  };
  const setPanelVisible = (value: boolean | ((old: boolean) => boolean)) => {
    // Behind the second view the panel is hidden, so every request for it is a request to open it.
    panelChosen.current = true;
    if (splitIsOpen()) { setSplitOpen(false); changeSides(() => ({ panel: true })); return; }
    changeSides((old) => ({ panel: typeof value === "function" ? value(old.panel) : value }));
  };
  // Undefined follows the layout's default. Null means the icon strip was explicitly closed.
  const [picked, setSelection] = useState<PanelGroup | null | undefined>(undefined);
  // Explicitly opened hidden groups stay mounted for this visit, including unsent replies.
  const [revealedGroups, setRevealedGroups] = useState<PanelGroup[]>([]);
  const [context, setContextView] = useState<PanelGroup | null>(null);
  // A role or document change can withdraw a panel while the drawer stays open.
  // Keep the user's choices, but use the same available selection for tabs, modes and docks.
  const pickedGroup = picked && !allowed.includes(picked) ? undefined : picked;
  const contextView = context && !allowed.includes(context) ? null : context;
  const [focus, setFocus] = useState(false);
  const [settingsSide, setSettingsSide] = useState<Side | null>(null);
  const [belowBar, setBelowBar] = useState<HTMLDivElement | null>(null);
  const enter = useRef<HTMLButtonElement>(null);
  const exit = useRef<HTMLButtonElement>(null);
  const toolFocusReturn = useRef<HTMLElement | null>(null);
  const moveFocus = useRef(false);
  const { toasts, show, dismiss } = useToasts();
  // The structure can go away with the focus in it (its key, the second view); the focus then goes to the button that brings it back.
  const railHadFocus = useRef(false);
  const railRef = useCallback((rail: HTMLElement) => () => { railHadFocus.current = rail.contains(document.activeElement); }, []);
  useEffect(() => {
    if (!railVisible && !focus && railHadFocus.current) document.querySelector<HTMLElement>('[data-side-toggle="left"]')?.focus();
    railHadFocus.current = false;
  }, [railVisible, focus]);

  useEffect(() => {
    setPrefs(readPreferences());
    setSizes(loadSettings());
    const choices = sideChoices();
    panelChosen.current = choices.panel !== undefined;
    setSides({ ...DEFAULT_VISIBILITY, ...choices });
    // ED-39: a width chosen in the shell's "Raspored" menu shows at once, and in the dialog.
    const onPanels = () => setPanelsTick((n) => n + 1);
    window.addEventListener(PANELS_CHANGED, onPanels);
    const stopSizes = onSettingsChange(setSizes);
    return () => { window.removeEventListener(PANELS_CHANGED, onPanels); stopSizes(); };
  }, []);

  useEffect(() => {
    if ((drawer === "left" && !narrowRail) || (drawer === "right" && !narrowPanel)) setDrawer(null);
  }, [drawer, narrowRail, narrowPanel]);

  useEffect(() => {
    if (moveFocus.current) {
      // ED-OGL-15: the tool row's focus button can be drawn anew when its label turns into "Izađi iz fokusa",
      // so the live button is looked up again when the one remembered is gone.
      const seen = (el: HTMLElement | null | undefined) => (el?.isConnected && el.getClientRects().length ? el : null);
      const tool = seen(toolFocusReturn.current) ?? seen(document.querySelector<HTMLElement>('[data-student-tools] [data-tool="focus"]'));
      if (focus) (seen(exit.current) ?? tool)?.focus();
      else if (tool) tool.focus();
      else (enter.current ?? document.querySelector<HTMLElement>('[data-student-tools] [data-toolbar-action="more"]'))?.focus();
    }
    if (!focus) toolFocusReturn.current = null;
    moveFocus.current = false;
    if (focus) {
      const notice = show(t.focusNotice);
      return () => dismiss(notice);
    }
  }, [focus, show, dismiss]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!togglesFocus(event, focus, document.querySelector("dialog:modal") !== null)) return;
      takeEsc(event);
      // Esc on the tool row's focus button (ED-OGL-15) keeps the focus on that button, as on the exit button.
      const onTool = document.activeElement?.closest<HTMLElement>('[data-tool="focus"], [data-tool-bar="focus"]') ?? null;
      if (onTool) toolFocusReturn.current = onTool;
      moveFocus.current = document.activeElement === exit.current || document.activeElement === enter.current || onTool !== null;
      setFocus(!focus);
    };
    const onRequest = (event: Event) => {
      const next = requestedFocus(event, focus);
      if (next === focus) return;
      const active = document.activeElement?.closest<HTMLElement>('[data-tool="focus"], [data-tool-bar="focus"]');
      if (next && active) {
        toolFocusReturn.current = active;
        moveFocus.current = true;
      }
      setFocus(next);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener(FOCUS_MODE_EVENT, onRequest);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener(FOCUS_MODE_EVENT, onRequest);
    };
  }, [focus]);

  // ED-112: Ctrl+\ and the palette's "Struktura rada" show or hide the structure, as its button does.
  // In focus mode the structure is hidden with everything else, so asking for it leaves focus mode
  // and shows it, rather than changing something the person cannot see.
  useEffect(() => {
    const toggle = () => {
      const narrow = railQuery.snapshot();
      if (focus) {
        setFocus(false);
        if (narrow) setDrawer("left"); else setRailVisible(true);
        return;
      }
      if (narrow) setDrawer((open) => open === "left" ? null : "left");
      else setRailVisible((visible) => !visible);
    };
    // ED-PANEL-PREKIDAC: Ctrl+Shift+\ does the same for the side panel on the right.
    const togglePanel = () => {
      const narrow = panelQuery.snapshot();
      if (focus) {
        setFocus(false);
        if (narrow) setDrawer("right"); else setPanelVisible(true);
        return;
      }
      if (narrow) setDrawer((open) => open === "right" ? null : "right");
      else setPanelVisible((visible) => !visible);
    };
    const onKey = (event: KeyboardEvent) => {
      // A side's own drawer is a modal dialog too; its key closes it, any other dialog keeps the key.
      const modals = document.querySelectorAll("dialog:modal").length;
      const ownLeft = drawer === "left" && railQuery.snapshot() ? 1 : 0;
      const ownRight = drawer === "right" && panelQuery.snapshot() ? 1 : 0;
      if (togglesRail(event, modals > ownLeft)) { event.preventDefault(); toggle(); return; }
      if (togglesPanel(event, modals > ownRight)) { event.preventDefault(); togglePanel(); }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener(STRUCTURE_RAIL_EVENT, toggle);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener(STRUCTURE_RAIL_EVENT, toggle);
    };
  }, [focus, drawer, panelQuery]);

  // ED-45: a mark's popover or the chapter sheet asks for a group ("Poveži u Literaturi" → Literatura).
  useEffect(() => {
    const onRequest = (event: Event) => {
      const group = requestedPanel(event);
      if (!group || !allowed.includes(group)) return;
      setFocus(false);
      setSelection(group);
      setContextView(group);
      if (panelQuery.snapshot()) setDrawer("right"); else setPanelVisible(true);
    };
    document.addEventListener(OPEN_PANEL_EVENT, onRequest);
    return () => document.removeEventListener(OPEN_PANEL_EVENT, onRequest);
  }, [panelQuery, allowed]);

  useEffect(() => {
    // At once: the caller puts the cursor in the text right after, and closing gives the focus back to the drawer's opener.
    const closeNow = () => flushSync(() => setDrawer(null));
    document.addEventListener(CLOSE_DRAWER_EVENT, closeNow);
    return () => document.removeEventListener(CLOSE_DRAWER_EVENT, closeNow);
  }, []);

  // A request to reveal a section of the structure panel (e.g. "make a note from a proof") has no receiver while the panel is not
  // mounted (hidden rail, closed drawer, focus mode). Show the panel first, then repeat the request once it is there.
  const leftShown = useRef(true);
  leftShown.current = !focus && (narrowRail ? drawer === "left" : railVisible);
  const [revealAfterShow, setRevealAfterShow] = useState<{ id: string; n: number } | null>(null);
  useEffect(() => {
    const onReveal = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (typeof id !== "string" || leftShown.current) return;
      setFocus(false);
      if (railQuery.snapshot()) setDrawer("left"); else setRailVisible(true);
      setRevealAfterShow((old) => ({ id, n: (old?.n ?? 0) + 1 }));
    };
    document.addEventListener(REVEAL_SECTION_EVENT, onReveal);
    return () => document.removeEventListener(REVEAL_SECTION_EVENT, onReveal);
  }, []);
  useEffect(() => {
    if (!revealAfterShow) return;
    const timer = setTimeout(() => requestRevealSection(revealAfterShow.id), 0);
    return () => clearTimeout(timer);
  }, [revealAfterShow]);

  const setSide = (side: Side, value: LayoutPreferences[Side]) => {
    const next = { ...stored, [side]: value };
    writePreferences(next);
    setPrefs(next);
    if (side === "right") {
      const shown = visibleGroups(value);
      const hiddenNow = visibleGroups(prefs.right).filter((group) => !shown.includes(group));
      // Density, ordering and other settings do not discard an unfinished reply.
      // Only an explicit change hiding this group removes its temporary reveal.
      if (hiddenNow.length > 0) {
        setRevealedGroups((groups) => groups.filter((group) => !hiddenNow.includes(group)));
        if (pickedGroup && hiddenNow.includes(pickedGroup)) setSelection(undefined);
        if (contextView && hiddenNow.includes(contextView)) setContextView(null);
      }
    }
  };
  const leftLayout = effectiveLayout(prefs.left, phone);
  useOfferLeftLayout(phone ? null : leftLayout, (layout) => setSide("left", { ...prefs.left, layout }));
  // STUD-1: the phone's bottom sheet is the package's `#right`: the icon tabs on top, whatever layout the person chose.
  const rightLayout = docked && narrowPanel ? "c" : effectiveLayout(prefs.right, phone);
  const vars = { "--rail-w": `${RAIL_WIDTHS[sizes.rail]}px`, "--panel-w": `${PANEL_WIDTHS[sizes.panel]}px` } as CSSProperties;
  const close = () => setDrawer(null);
  const leftOpen = narrowRail ? drawer === "left" : railVisible;
  const rightOpen = narrowPanel ? drawer === "right" : panelVisible;
  const pickWidth = (key: "rail" | "panel") => (size: "narrow" | "medium" | "wide", reset = false) => {
    const next = { ...sizes, [key]: size };
    saveSettings(next);
    if (reset && next.rail === DEFAULT_SETTINGS.rail && next.panel === DEFAULT_SETTINGS.panel) {
      // Return to the fluid initial layout, including after a reload. Explicit
      // choices of the narrow preset still use its fixed desktop width.
      try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* use the default for this visit */ }
      setSizes(DEFAULT_SETTINGS);
    } else setSizes(next);
  };
  // ED-39 "Gustoća: Zbijeno": one class on the side's content; `display: contents` keeps the layout.
  // Always the same wrapper, only its density changes: a new element would mount the side again and
  // close the open dialog, the open tab and the comments with it.
  const withDensity = (side: Side, node: ReactNode) => <div className={styles.density} data-density={prefs[side].dense ? "dense" : "airy"}>{node}</div>;
  const left = withDensity("left", <LeftPanel layout={leftLayout} sections={leftSections} onJump={close} row={rowShows(prefs.left)} parts={prefs.left}
    onLayout={(layout) => setSide("left", { ...prefs.left, layout })}
    settings={<PanelSettingsOpener side="left" onOpen={() => setSettingsSide("left")} />} />);
  const sections = renderWork ? { ...rightSections, work: renderWork(close) } : rightSections;
  // STUD-1: the phone's sheet lists the tabs in the package's order (Mentor, Izvori, Pregled, then the rest), whatever order the person chose.
  const sheetOrder = WORK_PANEL_ORDER;
  const shownGroups = visibleGroups(prefs.right).filter(group => allowed.includes(group));
  // Mentor is the first student tab on desktop and in the phone sheet. Direct panel requests take priority.
  const studentTabs = student && (rightLayout === "a" || (docked && narrowPanel));
  const initialGroup = studentTabs ? writingPanel(shownGroups) ?? shownGroups[0] ?? null
    : shownGroups.includes("sources") ? "sources" : shownGroups[0] ?? null;
  const selection = pickedGroup === undefined ? initialGroup : pickedGroup;
  const openGroup = rightLayout === "b" ? contextView : selection;
  // An explicit check can temporarily reveal a hidden review without changing the saved panel preferences.
  const reviewing = student && rightOpen && !focus && openGroup === "review";
  const requestedGroup = rightLayout === "b" ? contextView : pickedGroup ?? null;
  useEffect(() => {
    if (requestedGroup === null || visibleGroups(prefs.right).includes(requestedGroup)) return;
    setRevealedGroups((groups) => groups.includes(requestedGroup) ? groups : [...groups, requestedGroup]);
  }, [requestedGroup, prefs.right]);
  const retainedGroups = [...shownGroups, ...revealedGroups.filter((group) => allowed.includes(group) && !shownGroups.includes(group))];
  const available = availableWorkPanels(retainedGroups, requestedGroup, requestedGroup !== null);
  const rightGroups = docked && narrowPanel ? [...available].sort((a, b) => sheetOrder.indexOf(a) - sheetOrder.indexOf(b)) : available;
  const right = withDensity("right", <RightPanel layout={rightLayout} sections={sections} drawer={narrowPanel} sheet={docked && narrowPanel} groups={rightGroups} allowed={allowed}
    selection={rightLayout === "b" ? contextView : selection} onSelect={rightLayout === "b" ? setContextView : setSelection}
    settings={<PanelSettingsOpener side="right" onOpen={() => setSettingsSide("right")} />} />);

  // STUD-1: the phone's bottom dock opens what the header's side buttons and the panel's tabs open.
  const dockActive: DockPart | null = drawer === "left" ? "contents"
    : drawer === "right" ? (Object.keys(DOCK_GROUPS) as DockPart[]).find((part) => DOCK_GROUPS[part] === openGroup) ?? null
    : reading?.active ? null : "write";
  const pickDock = (part: DockPart) => {
    setFocus(false);
    if (part === "contents") { setDrawer("left"); return; }
    const group = DOCK_GROUPS[part];
    if (!group) {
      if (reading?.active && !readOnly) reading.change(false);
      if (student && openGroup === "review") {
        const next = writingPanel(shownGroups);
        setSelection(next);
        setContextView(null);
      }
      const toText = () => (readOnly
        ? document.querySelector<HTMLElement>('main [aria-readonly="true"]') ?? document.querySelector<HTMLElement>('main [data-submitted-text][tabindex]')
        : document.querySelector<HTMLElement>('main [contenteditable="true"]'))?.focus();
      // A closing sheet gives the focus back to what opened it, so from the sheet's dock the text takes it after that.
      if (drawer !== null || reading?.active) setTimeout(toText, 0); else toText();
      setDrawer(null);
      return;
    }
    setSelection(group);
    setContextView(group);
    setDrawer("right");
  };
  const dock = docked && !focus ? <StudentDock active={dockActive} shown={shownGroups} onPick={pickDock} readOnly={readOnly} newComment={sections?.newComment} /> : null;

  // ED-PANEL-PREKIDAC: a mirrored pair, one per side, always there. On a wide window it shows or hides the column, on a
  // narrow one it opens the drawer; the filled pane shows the side is open. STUD-3 (Ductura_Student package): with the
  // one top bar the pair stands at the ends of the tool row (moved, not doubled); otherwise at the header's ends.
  const faculty = leftSections?.faculty;
  const signedOut = useLocalSignedOutIfAny();
  const author = signedOut ? null : leftSections?.workAuthor?.trim();
  const editor = useWorkspaceEditor();
  // The sample's names and places hold for the student's own work; the teacher's live view keeps its pair as it was.
  const own = student && rightSections?.mentorTab !== false;
  // ED-STUD-LIST-VELICINA: decide once, when pagination first identifies the sheet.
  // Never close the column on resize or after a person starts using it. Keep it mounted for drafts.
  useEffect(() => {
    const article = paper.current;
    const stage = article?.closest<HTMLElement>("[data-work-scroll]");
    if (!own || readOnly || panelChosen.current || !article || !stage || workPanelQuery.snapshot()) return;
    const panel = panelRef.current;
    if (!panel) return;
    const stop = () => {
      observer.disconnect();
      panel.removeEventListener("pointerdown", stop);
      panel.removeEventListener("focusin", stop);
    };
    const decide = () => {
      if (!article.dataset.pages) return;
      stop();
      if (article.dataset.pages !== "a4" || panelChosen.current || panel.hidden || panel.contains(document.activeElement)
          || workPanelQuery.snapshot() || !stage.offsetWidth) return;
      const style = getComputedStyle(stage);
      const inner = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const available = inner * stage.getBoundingClientRect().width / stage.offsetWidth;
      if (available > 0 && available < SHEET_TRUE_WIDTH) setSides((old) => ({ ...old, panel: false }));
    };
    const observer = new MutationObserver(decide);
    panel.addEventListener("pointerdown", stop);
    panel.addEventListener("focusin", stop);
    observer.observe(article, { attributes: true, attributeFilter: ["data-pages"] });
    decide();
    return stop;
  }, [own, readOnly]);
  const leftName = !own ? w.structureLabel : phone ? studentSidesHr.menu : studentSidesHr.contents;
  const rightName = own ? studentSidesHr.tools : w.panelTabs;
  const contentsMenu = own && narrowRail && !phone
    ? { open: leftOpen, toggle: () => { setFocus(false); setDrawer(leftOpen ? null : "left"); } } : null;
  const leftToggle = <Button tone="quiet" aria-label={leftName} aria-expanded={leftOpen}
    aria-keyshortcuts="Control+\ Meta+\" title={`${leftName} (Ctrl+\\)`} data-shell-icon="rail" data-side-toggle="left" data-work-toggle={own ? "" : undefined}
    onClick={() => narrowRail ? setDrawer("left") : setRailVisible(!railVisible)}>
    <SideIcon side="left" open={leftOpen} />
    <svg className={shell.menuGlyph} width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16" /><path d="M4 12h16" /><path d="M4 19h16" /></svg>
  </Button>;
  const rightToggle = <Button tone="quiet" aria-label={rightName} aria-expanded={rightOpen}
    aria-keyshortcuts="Control+Shift+\ Meta+Shift+\" title={`${rightName} (Ctrl+Shift+\\)`} data-side-toggle="right" data-work-toggle={own ? "" : undefined}
    onClick={() => narrowPanel ? setDrawer("right") : setPanelVisible(!panelVisible)}>
    <SideIcon side="right" open={rightOpen} />
  </Button>;
  const toolRow = <>
    {merged && !phone && contentsMenu === null && leftToggle}
    {tools}
    {student && !readOnly && !docked && !focus && <LandscapeKeyboardButton />}
    {/* On a phone the bottom dock opens the student's right panel, so the row has no button for it (sample mobile.css). */}
    {merged && !(own && docked) && rightToggle}
    {!focusInTools && <Button ref={enter} tone="quiet" aria-label={t.focus} aria-keyshortcuts="Control+. Meta+."
      onClick={() => { moveFocus.current = true; setFocus(true); }}>◎</Button>}
  </>;
  // STUD-0 (Daniel 13. 12., replaces ED-TRAKA-GORE's tools in the header): the one top bar keeps the mark, the title,
  // Fokus and Predaja rada; the student's tools are one row of their own above the sheet, in the middle column, as in
  // the student package. The bar's middle stays empty (not null), so WorkspaceTopBar still draws the one bar.
  // What opens under the tools goes to the row under them (below-bar.tsx), which the row cannot clip.
  return <BelowBarTarget.Provider value={merged ? belowBar : null}><FocusModeState.Provider value={focus}><EditorShellFrame className={student ? `${styles.workspace} ${manuscript.frame} ${sizes === DEFAULT_SETTINGS ? manuscript.autoColumns : ""}` : styles.workspace} focus={focus} style={vars} experience={student}
    header={<TopBarCenterSlot.Provider value={merged ? <></> : null}>
      {/* ED-PANEL-PREKIDAC: a mirrored pair at the header's ends, one per side, always there. On a wide window
          it shows or hides the column, on a narrow one it opens the drawer; the filled pane shows the side is open. */}
      {(!merged || phone) && leftToggle}
      <ContentsMenuSlot.Provider value={contentsMenu}><ReviewSlot.Provider value={student ? { active: reviewing, resume: () => pickDock("write") } : null}>{header}</ReviewSlot.Provider></ContentsMenuSlot.Provider>
      <span className={shell.grow} />
      {!merged && rightToggle}
    </TopBarCenterSlot.Provider>} headerNote={headerNote} tools={merged ? <TopBarCenterSlot.Provider value={<></>}><div className={shell.tools} role="region" aria-label={t.toolsRegion} data-editor-chrome="" data-in-bar="" data-above-sheet="">{toolRow}</div><div ref={setBelowBar} data-below-bar="" /></TopBarCenterSlot.Provider> : toolRow} status={status} dock={dock}
    rail={!narrowRail && railVisible && <aside ref={railRef} className={`${shell.rail} ${styles.workspaceSide}`} aria-label={w.structureLabel}>{left}</aside>}
    split={split}
    // A hidden panel stays mounted, only `hidden`: an unsent comment reply and the open tab live in its state.
    panel={!narrowPanel && <aside ref={panelRef} className={`${shell.panel} ${styles.workspaceSide} ${rightLayout === "c" && selection === null ? styles.collapsedPanel : ""}`}
      aria-label={w.panelTabs} hidden={!panelVisible}>{right}</aside>}
    controls={<>
    {/* ED-OGL-15: the work layout keeps its tool row in focus mode, and the row's own button leaves it (sample
        workspace.js:99, Minimize "Izađi iz fokusa"); the separate exit is only for the layouts that hide the row. */}
    {focus && !student && <div className={styles.focusControls}>
      <Button ref={exit} tone="quiet" onClick={() => { moveFocus.current = true; setFocus(false); }}>{t.exitFocus}</Button>
    </div>}
    <div className={manuscript.sampleToast}>
      <ToastRegion toasts={toasts} onDismiss={dismiss} label={t.workspaceNotices} closeLabel={t.close} />
    </div>
    {narrowRail && <div className={docked ? styles.leftSheet : undefined}>
      <Drawer side="left" open={drawer === "left" && !focus} title={w.structureLabel} closeLabel={t.closePanel} onClose={close}>
        {left}
        {docked && <StudentDock active={dockActive} shown={shownGroups} onPick={pickDock} readOnly={readOnly} newComment={sections?.newComment} inSheet />}
      </Drawer>
    </div>}
    {narrowPanel && <div className={rightLayout === "c" || docked ? styles.bottomDrawer : undefined}>
      <Drawer side="right" open={drawer === "right" && !focus} title={w.panelTabs} closeLabel={t.closePanel} onClose={close}>
        {right}
        {docked && <StudentDock active={dockActive} shown={shownGroups} onPick={pickDock} readOnly={readOnly} newComment={sections?.newComment} inSheet />}
      </Drawer>
    </div>}
    {/* After the drawers and outside both panels: a hidden panel, tab or menu must not hide its own settings. */}
    <PanelSettingsDialog side="left" open={settingsSide === "left"} onOpenChange={(open) => setSettingsSide(open ? "left" : null)}
      value={prefs.left} onChange={(value) => setSide("left", value)} width={sizes.rail} onWidth={pickWidth("rail")} />
    <PanelSettingsDialog side="right" open={settingsSide === "right"} onOpenChange={(open) => setSettingsSide(open ? "right" : null)}
      allowed={allowed} teacher={sections?.mentorTab === false} value={prefs.right} onChange={(value) => setSide("right", value)}
      width={sizes.panel} onWidth={pickWidth("panel")} />
    </>}>
    <article ref={paper} className={`sheet ${sheet.sheet}${student ? ` ${manuscript.paper}` : ""}`} data-sheet-theme={theme} aria-label={w.documentLabel}>
      {/* PagedSheet reads the direct h1 and supplies its own cover. The continuous screen header
          stays outside the editable document and print/export, including its session-only author. */}
      {student ? <>
        <StudentMasthead title={title} titleField={titleField} kind={leftSections?.workKind?.trim() || faculty?.kind} author={author}
          institution={faculty?.title} course={faculty?.program} editor={signedOut ? null : editor} />
        {aboveTitle}
      </> : <>{aboveTitle}<h1 className={sheet.title}>{title}</h1></>}
      {children}
    </article>
  </EditorShellFrame></FocusModeState.Provider></BelowBarTarget.Provider>;
}

/**
 * A window with its left or right pane, the pane filled while that side is open. Drawn for hosts without the
 * prototype shell (the /rad route); the prototype look masks the same drawing from tool-icons/panel-*.svg.
 */
function SideIcon({ side, open }: { side: Side; open: boolean }) {
  return <svg className={side === "left" ? shell.sideGlyph : undefined} width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    {open && <rect x={side === "left" ? 3 : 15} y="3" width="6" height="18" fill="currentColor" fillOpacity="0.4" stroke="none" />}
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d={side === "left" ? "M9 3v18" : "M15 3v18"} />
  </svg>;
}


