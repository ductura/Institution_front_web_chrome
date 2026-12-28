"use client";

import { Drawer } from "@ductura/ui";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import { BREAKPOINTS, PANEL_WIDTHS, RAIL_WIDTHS, SHEET_TRUE_WIDTH, loadSettings, pageFit, type LayoutSettings, DEFAULT_SETTINGS } from "./layout-settings";
import styles from "./Layout.module.css";
import { pageZoomNow, pageZoomOnServer, subscribePageZoom } from "./page-zoom";

const wideOnServer = () => false;

export function atMost(width: number) {
  const query = `(max-width: ${width}px)`;
  return {
    subscribe(listener: () => void) {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    snapshot: () => window.matchMedia(query).matches,
  };
}

const railQuery = atMost(BREAKPOINTS.rail);
const panelQuery = atMost(BREAKPOINTS.panel);

type NavigateFromRail = (showDestination: () => void) => void;

export type EditorShellProps = {
  header: ReactNode;
  tools?: ReactNode;
  /** Navigation in the rail can close its drawer on a narrow screen. */
  rail?: ReactNode | ((navigate: NavigateFromRail) => ReactNode);
  panel?: ReactNode;
  status: ReactNode;
  children: ReactNode;
  /** Names for the drawers' regions (Croatian, from the page's catalogue). */
  railLabel: string;
  panelLabel: string;
  closeLabel: string;
};

export function EditorShellFrame({ header, headerNote, tools, rail, split, panel, status, dock, children, controls, className, style, focus, experience }: {
  header: ReactNode; headerNote?: ReactNode; tools?: ReactNode; rail?: ReactNode; panel?: ReactNode; status: ReactNode;
  /** STUD-1: the phone's bottom dock, a grid row of its own under the status bar. */
  dock?: ReactNode;
  /** ED-POB-71: the second view of the work, beside the stage; it draws nothing while closed. */
  split?: ReactNode;
  children: ReactNode; controls?: ReactNode; className?: string; style?: CSSProperties; focus?: boolean;
  /** Shared sample/native continuous text workspace. */
  experience?: boolean;
}) {
  const stage = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  // Safari can move and shrink only the visual viewport while the keyboard is open.
  // Leave native pinch zoom and the layout of other editors alone.
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = frame.current;
    const scroll = stage.current;
    if (!experience || !viewport || !root || !scroll) return;
    const phone = window.matchMedia("(any-pointer: coarse) and (max-width: 920px)");
    let pending = 0;
    // A notice or a late citation label can move the line after the keyboard has settled.
    const paper = scroll.querySelector("article");
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => schedule());
    const reset = () => {
      observer?.disconnect();
      root.style.removeProperty("--writing-top");
      root.style.removeProperty("--writing-height");
      root.removeAttribute("data-writing-viewport");
    };
    // Chrome on a Galaxy S23 can hide the IME during rotation while the
    // same paragraph stays focused. Never refocus or move the selection.
    let portraitWriter: Element | null = null;
    let portraitWidth = 0;
    let expire: number | undefined;
    let reopen: number | undefined;
    let release: (() => void) | undefined;
    const cancelReopen = () => {
      portraitWriter = null;
      window.clearTimeout(expire);
      expire = undefined;
      window.clearTimeout(reopen);
      release?.();
    };
    const trackKeyboard = (field: Element, obscured: number) => {
      const keyboard = (navigator as Navigator & { virtualKeyboard?: { show(): void } }).virtualKeyboard;
      if (!keyboard || typeof keyboard.show !== "function") return;
      const portrait = window.innerWidth < window.innerHeight;
      if (portrait && obscured >= 80) {
        cancelReopen();
        portraitWriter = field;
        portraitWidth = window.innerWidth;
        return;
      }
      if (release && obscured >= 80) cancelReopen();
      if (portraitWriter !== field) return;
      // The IME resize and the orientation resize can arrive in either
      // order. Keep the prior state briefly, never past a user interaction.
      if (portrait || obscured >= 80 || window.innerWidth <= portraitWidth) {
        if (expire === undefined) expire = window.setTimeout(cancelReopen, 750);
        return;
      }
      cancelReopen();
      reopen = window.setTimeout(() => {
        if (document.activeElement !== field || !phone.matches || !scroll.contains(field)
            || window.innerWidth <= window.innerHeight || viewport.scale > 1.05
            || window.innerHeight - viewport.height >= 80 || viewport.offsetTop >= 80
            || field.getAttribute("inputmode") === "none" || !field.matches('[contenteditable="true"]')) return;
        const previous = field.getAttribute("virtualkeyboardpolicy");
        field.setAttribute("virtualkeyboardpolicy", "manual");
        release = () => {
          release = undefined;
          if (previous === null) field.removeAttribute("virtualkeyboardpolicy");
          else field.setAttribute("virtualkeyboardpolicy", previous);
        };
        try {
          keyboard.show();
          reopen = window.setTimeout(cancelReopen, 500);
        } catch {
          cancelReopen();
        }
      }, 350);
    };
    let followInput = false;
    const fit = () => {
      const typed = followInput;
      followInput = false;
      pending = 0;
      const field = document.activeElement;
      // In landscape Safari may shrink innerHeight too. The pan still puts
      // part of the layout above the visible area even at normal zoom.
      const obscured = Math.max(viewport.offsetTop, window.innerHeight - viewport.height);
      if (!phone.matches || !field?.matches('.ProseMirror[contenteditable="true"]') || !scroll.contains(field)
          || viewport.scale > 1.05 || viewport.height <= 0) {
        cancelReopen();
        reset();
        return;
      }
      trackKeyboard(field, obscured);
      if (obscured < 80) {
        if (root.hasAttribute("data-writing-viewport")) reset();
        // Follow edits with a hardware keyboard too, without pinning the
        // text during ordinary reading or changing the viewport layout.
        if (!typed) return;
      } else {
        if (paper && !root.hasAttribute("data-writing-viewport")) observer?.observe(paper);
        root.style.setProperty("--writing-top", Math.max(0, viewport.offsetTop) + "px");
        root.style.setProperty("--writing-height", viewport.height + "px");
        root.setAttribute("data-writing-viewport", viewport.height < 260 ? "short" : "normal");
      }
      const selection = window.getSelection();
      if (!selection?.rangeCount || !selection.isCollapsed || !field.contains(selection.anchorNode)) return;
      const range = selection.getRangeAt(0);
      const caret = range.getBoundingClientRect();
      // The trailing space after an inline citation can have an empty caret rectangle.
      const node = range.startContainer;
      const adjacent = node.nodeType === Node.TEXT_NODE
        ? node.previousSibling : node.childNodes[range.startOffset - 1];
      const line = caret.height ? caret : (adjacent instanceof Element ? adjacent :
        node instanceof Element ? node : node.parentElement)?.getBoundingClientRect();
      if (!line?.height) return;
      const area = scroll.getBoundingClientRect();
      const delta = line.bottom > area.bottom - 8 ? line.bottom - area.bottom + 8
        : line.top < area.top + 8 ? line.top - area.top - 8 : 0;
      if (delta) scroll.scrollBy({ top: delta, behavior: "instant" });
    };
    const schedule = () => { if (!pending && (phone.matches || root.hasAttribute("data-writing-viewport"))) pending = requestAnimationFrame(fit); };
    const input = () => {
      if (!phone.matches || root.hasAttribute("data-writing-viewport")) return;
      followInput = true;
      schedule();
    };
    // A keyboard pan can finish after the final resize event during rotation.
    // Re-read the viewport after the animation, without polling while typing.
    let settled: number | undefined;
    const resize = () => {
      schedule();
      window.clearTimeout(settled);
      if (phone.matches && scroll.contains(document.activeElement)) {
        settled = window.setTimeout(schedule, 800);
      }
    };
    schedule();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", schedule);
    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
    scroll.addEventListener("input", input, true);
    root.addEventListener("focusin", schedule);
    root.addEventListener("focusout", schedule);
    root.addEventListener("focusout", cancelReopen);
    root.addEventListener("pointerdown", cancelReopen, true);
    return () => {
      cancelAnimationFrame(pending);
      window.clearTimeout(settled);
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      window.removeEventListener("orientationchange", resize);
      scroll.removeEventListener("input", input, true);
      root.removeEventListener("focusin", schedule);
      root.removeEventListener("focusout", schedule);
      root.removeEventListener("focusout", cancelReopen);
      root.removeEventListener("pointerdown", cancelReopen, true);
      cancelReopen();
      reset();
    };
  }, [experience]);
  const pageZoom = useSyncExternalStore(subscribePageZoom, pageZoomNow, pageZoomOnServer);
  // STUD-3: the sheet keeps its true width (794 px) when the stage has room; a narrower stage draws it scaled down to fit,
  // like "page width" in Word. Only the view changes, not the document. A phone reflows the text instead.
  // ED-POB-68: the writer can also ask for the page as wide as the stage, or whole in it (page-zoom.ts).
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const style = getComputedStyle(el);
      const inner = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      // The foot's breathing room is not counted: a whole page may stand in it.
      const tall = el.clientHeight - 2 * parseFloat(style.paddingTop);
      const fit = window.innerWidth <= BREAKPOINTS.phone ? 1 : pageFit(pageZoom, inner, tall);
      // A rounded zoom must not change the page width and move words between pages.
      el.style.setProperty("--a4-width", SHEET_TRUE_WIDTH + "px");
      el.style.setProperty("--sheet-fit", String(fit));
      if (pageZoom === "normal") delete el.dataset.pageZoom; else el.dataset.pageZoom = pageZoom;
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => { observer.disconnect(); el.style.removeProperty("--sheet-fit"); el.style.removeProperty("--a4-width"); delete el.dataset.pageZoom; };
  }, [pageZoom]);
  // The framed grid is chosen by a class, not by `.app:has(> .tools)`: that selector made each keystroke re-match the
  // whole tree (30 000 words: ~100 ms a key).
  return <div ref={frame} className={[styles.app, tools != null && styles.framed, className].filter(Boolean).join(" ")} style={style} data-focus={focus} data-work-experience={experience ? "" : undefined}>
    {/* ED-CIJELI: the one skip link of the page is the root layout's (packages/app/app/layout.tsx, first in tab order); it leads to this main. */}
    <div className={styles.top} data-editor-chrome>{header}</div>
    {headerNote != null && <div className={styles.headerNote} data-editor-chrome>{headerNote}</div>}
    {tools != null && <div className={styles.tools} data-editor-chrome data-editor-tools="">{tools}</div>}
    <div className={styles.body}>
      {rail}
      <main id="sadrzaj" ref={stage} tabIndex={-1} className={styles.stage} data-work-scroll>{children}</main>
      {split != null && <div className={styles.split}>{split}</div>}
      {panel}
    </div>
    <div className={styles.status}>{status}</div>
    {dock}
    {controls}
  </div>;
}

/**
 * Header, tools, rail, sheet area, panel and status bar in the prototype's
 * measures (E§1). Rail and panel become drawers at 1090 and 1160 px; Esc and
 * the scrim close them. Widths come from the writer's local choice.
 */
export default function EditorShell({ header, tools = null, rail = null, panel = null, status, children, railLabel, panelLabel, closeLabel }: EditorShellProps) {
  const narrowRail = useSyncExternalStore(railQuery.subscribe, railQuery.snapshot, wideOnServer);
  const narrowPanel = useSyncExternalStore(panelQuery.subscribe, panelQuery.snapshot, wideOnServer);
  const [settings, setSettings] = useState<LayoutSettings>(DEFAULT_SETTINGS);
  const [drawer, setDrawer] = useState<"rail" | "panel" | null>(null);
  const afterClose = useRef<(() => void) | null>(null);
  useEffect(() => setSettings(loadSettings()), []);
  useEffect(() => {
    if ((drawer === "rail" && !narrowRail) || (drawer === "panel" && !narrowPanel)) setDrawer(null);
  }, [drawer, narrowRail, narrowPanel]);
  useEffect(() => {
    if (drawer !== null) return;
    const pending = afterClose.current;
    afterClose.current = null;
    pending?.();
  }, [drawer]);

  const closeDrawer = () => setDrawer(null);
  const navigate: NavigateFromRail = (showDestination) => {
    if (drawer === null) {
      showDestination();
      return;
    }
    // The chosen chapter can take focus once the modal closes and the sheet is interactive again.
    afterClose.current = showDestination;
    closeDrawer();
  };
  const railContent = typeof rail === "function" ? rail(navigate) : rail;
  const vars = { "--rail-w": `${RAIL_WIDTHS[settings.rail]}px`, "--panel-w": `${PANEL_WIDTHS[settings.panel]}px` } as CSSProperties;
  return (
    <EditorShellFrame style={vars} header={<>
        {rail !== null && (
          <button type="button" className={styles.onlyNarrow} aria-label={railLabel} aria-expanded={drawer === "rail"}
            aria-haspopup="dialog" onClick={() => setDrawer("rail")}>≡</button>
        )}
        {header}
        <span className={styles.grow} />
        {panel !== null && (
          <button type="button" className={styles.onlyMid} aria-label={panelLabel} aria-expanded={drawer === "panel"}
            aria-haspopup="dialog" onClick={() => setDrawer("panel")}>▥</button>
        )}
      </>}
      tools={tools !== null ? <div role="toolbar">{tools}</div> : null}
      rail={rail !== null && !narrowRail && <aside className={styles.rail} aria-label={railLabel}>{railContent}</aside>}
      panel={panel !== null && !narrowPanel && <aside className={styles.panel} aria-label={panelLabel}>{panel}</aside>}
      controls={<>
        {rail !== null && narrowRail && (
          <Drawer side="left" open={drawer === "rail"} title={railLabel} closeLabel={closeLabel} onClose={closeDrawer}>{railContent}</Drawer>
        )}
        {panel !== null && narrowPanel && (
          <Drawer side="right" open={drawer === "panel"} title={panelLabel} closeLabel={closeLabel} onClose={closeDrawer}>{panel}</Drawer>
        )}
      </>}
      status={status}>{children}</EditorShellFrame>
  );
}
