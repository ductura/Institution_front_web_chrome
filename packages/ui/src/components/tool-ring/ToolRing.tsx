"use client";

// ED-KRUG-01: a dot beside the pointer and the ring of tools it opens (ductura/.github, prototipovi/editor-krug).
// It knows nothing of the page: it takes the tools and a place, says which tool is looked at (onPreview) and which
// one is chosen (onPick). Opened with the pointer it never takes the focus, so the text keeps its cursor.
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

import { uiMessagesFor, useUiLocale } from "../../i18n";
import { reducedMotion } from "../../theme/display";
import { cssZoomOf } from "../side-shell/page-scale";
import { angleOf, dotSpot, needlePath, needleTurn, partAt, petalPath, ringRadius, ringSpot, roomNeeded, wedgePath, type RingPlace, type Size } from "./ring-geometry";
import styles from "./ToolRing.module.css";

export type RingItem = {
  id: string;
  /** The word in the ring, drawn in `style`, so it looks like what it does. */
  label: string;
  style?: CSSProperties;
  /** What a screen reader says when the drawn word is not enough ("1.  Brojevi"). */
  name?: string;
  /** A colour behind the word (a marker). */
  mark?: string;
  /** What the middle shows while the tool is looked at. */
  sample: { text: string; style?: CSSProperties };
  /** An on/off tool: shown and announced as on or off. */
  checked?: boolean;
  /** More than one value: choosing it opens a second ring in the same place. */
  items?: readonly RingItem[];
};

/** How the ring was opened; with the keyboard the focus moves into it. */
export type RingOpen = false | "pointer" | "keyboard";

export type ToolRingProps = {
  /** The name of the menu for a screen reader. */
  label: string;
  items: readonly RingItem[];
  /** Where the dot and the marked text are now, in window px; read again on scroll. null: no dot. */
  place: () => RingPlace | null;
  /** Scrolls the sheet by `px` (window px) at once, so that the ring fits. */
  makeRoom?: (px: number) => void;
  /** The dot came from a finger: it feels a wider place than its drawing. A mouse gets the drawing alone, so the text beside it can be clicked. */
  touch?: boolean | undefined;
  /** Mark the insertion point between non-text blocks. */
  gapInsertion?: boolean | undefined;
  open: RingOpen;
  onOpenChange: (open: RingOpen) => void;
  /** The tool under the pointer or the focus; null takes the preview back. Not called after `onPick`. */
  onPreview: (item: RingItem | null) => void;
  /** The chosen tool, once. The page drops its preview and does the real thing. */
  onPick: (item: RingItem) => void;
};

type Point = { x: number; y: number };
const NO_MOTION = 'html:is([data-animation="off"], [data-animation="less"], [data-look="Focus"])';
const moves = () => !reducedMotion() && !document.querySelector(NO_MOTION);
const wait = (ms: number) => (moves() ? ms : 0);

/** The place and the window in the element's own px: the page around it may be zoomed. */
function measure(place: () => RingPlace | null, el: Element): { place: RingPlace; view: Size; zoom: number } | null {
  const at = place();
  if (!at) return null;
  const zoom = cssZoomOf(el);
  const own = Object.fromEntries(Object.entries(at).map(([key, px]) => [key, px / zoom])) as RingPlace;
  return { place: own, view: { width: innerWidth / zoom, height: innerHeight / zoom }, zoom };
}

/** Give it a new `key` for every new place, so the dot appears anew there. */
export function ToolRing(props: ToolRingProps) {
  const { items, place, touch, open, onOpenChange } = props;
  const t = uiMessagesFor(useUiLocale()).toolRing;
  const dot = useRef<HTMLButtonElement>(null);
  const [spot, setSpot] = useState<ReturnType<typeof dotSpot> | null>(null);
  const [drag, setDrag] = useState<Point | null>(null);

  const follow = useEffectEvent(() => {
    const now = dot.current && measure(place, dot.current);
    const next = now ? dotSpot(now.place, now.view) : null;
    if (next?.x !== spot?.x || next?.y !== spot?.y || next?.visible !== spot?.visible) setSpot(next);
  });
  useLayoutEffect(() => { follow(); });
  useEffect(() => {
    const on = () => follow();
    window.addEventListener("scroll", on, true);
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on, true); window.removeEventListener("resize", on); };
  }, []);

  if (items.length === 0) return null;
  const moving = !!spot && moves();
  const shown = !!spot?.visible && !open;
  return (
    <>
      <button ref={dot} type="button" className={styles.dot} data-gap-insertion={props.gapInsertion || undefined} data-on={shown || undefined} data-touch={touch || undefined} data-moves={moving || undefined} aria-label={t.open} aria-haspopup="menu" aria-expanded={!!open}
        style={{ left: spot?.x ?? 0, insetBlockStart: spot?.y ?? 0, "--n": items.length } as CSSProperties}
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          // The dot hides under the pointer: without this the page would get the release, as a click in the text.
          e.currentTarget.setPointerCapture?.(e.pointerId);
          setDrag({ x: e.clientX, y: e.clientY });
          onOpenChange("pointer");
        }}
        // A click without a pointer: the keyboard or a screen reader.
        onClick={(e) => { if (e.detail === 0 && !open) { setDrag(null); onOpenChange("keyboard"); } }}>
        {/* A new drawing each time it is shown, so it drops and opens again. */}
        <svg key={String(shown)} className={styles.face} viewBox="-20 -20 40 40" aria-hidden="true">
          <circle className={styles.wave} r="16" />
          <circle className={styles.plate} r="16.5" />
          {items.map((item, i) => <path key={item.id} className={styles.petal} style={{ "--i": i } as CSSProperties} d={petalPath(i, items.length)} />)}
          {props.gapInsertion
            ? <path className={styles.plus} d="M-5 0H5M0 -5V5" />
            : <circle className={styles.core} r="3.4" />}
        </svg>
      </button>
      {open ? <OpenRing {...props} dot={dot} drag={drag} onClosed={() => { setDrag(null); onOpenChange(false); }} /> : null}
    </>
  );
}

type OpenRingProps = ToolRingProps & { dot: RefObject<HTMLButtonElement | null>; drag: Point | null; onClosed: () => void };
/** `owner` is the tool whose submenu is shown; `turn` counts the rings shown, `fresh` until the first look. */
type View = { items: readonly RingItem[]; owner: RingItem | null; hot: number; needle: number; turn: number; fresh: boolean; picking: boolean };

function OpenRing({ label, items, place, makeRoom, open, onPreview, onPick, dot, drag: dragFrom, onClosed }: OpenRingProps) {
  const t = uiMessagesFor(useUiLocale()).toolRing;
  const ring = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number; r: number; fromX: number; fromY: number; zoom: number } | null>(null);
  // Pointer events can come faster than drawings, so the handlers read and write `live`; `view` is what is drawn.
  const [view, setView] = useState<View>({ items, owner: null, hot: -1, needle: 0, turn: 0, fresh: true, picking: false });
  const live = useRef(view);
  const parents = useRef<Pick<View, "items" | "owner">[]>([]);
  const drag = useRef(dragFrom && { ...dragFrom, far: false });
  const pressed = useRef(false);
  const previewing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const before = useRef<HTMLElement | null>(null);

  const change = (next: Partial<View>) => { live.current = { ...live.current, ...next }; setView(live.current); };
  const look = (item: RingItem | null) => {
    if (!item && !previewing.current) return;
    previewing.current = !!item;
    onPreview(item);
  };
  const setHot = (i: number) => {
    const now = live.current;
    if (i === now.hot || now.picking) return;
    change({ hot: i, fresh: false, needle: i < 0 ? now.needle : needleTurn(now.needle, i, now.items.length) });
    const item = now.items[i];
    look(item && !item.items ? item : null);
  };
  const showRing = (next: readonly RingItem[], owner: RingItem | null) => {
    look(null);
    change({ items: next, owner, hot: -1, turn: live.current.turn + 1, fresh: true, picking: false });
  };
  const back = () => {
    clearTimeout(timer.current);
    const previousRing = parents.current.pop();
    if (previousRing) showRing(previousRing.items, previousRing.owner);
    else onClosed();
  };
  const pick = (i: number) => {
    const item = live.current.items[i];
    if (!item || live.current.picking) return;
    setHot(i);
    change({ picking: true });
    navigator.vibrate?.(12);
    if (item.items) {
      const next = item.items;
      // Only a submenu that actually opens adds a level. Escape can cancel the transition.
      timer.current = setTimeout(() => {
        parents.current.push({ items: live.current.items, owner: live.current.owner });
        showRing(next, item);
      }, wait(150));
    } else {
      // Done at once, so nothing that closes the ring can lose it; only the ring takes its time to go.
      previewing.current = false;
      onPick(item);
      timer.current = setTimeout(onClosed, wait(190));
    }
  };
  const partOf = (e: PointerEvent): number => {
    if (!at) return -1;
    const from = drag.current;
    const [x, y] = from ? [from.x, from.y] : [at.x * at.zoom, at.y * at.zoom];
    return partAt((e.clientX - x) / at.zoom, (e.clientY - y) / at.zoom, live.current.items.length, at.r, !!from);
  };
  const fromCentre = (e: PointerEvent) => (at ? Math.hypot(e.clientX / at.zoom - at.x, e.clientY / at.zoom - at.y) : 0);
  // By the path of the event: the pressed drawing is already replaced when the ring hears of it.
  const onDot = (e: Event) => !!dot.current && e.composedPath().includes(dot.current);

  const down = useEffectEvent((e: PointerEvent) => {
    if (e.button !== 0 || !at || onDot(e)) return;
    if (fromCentre(e) > at.r + 10) { onClosed(); return; }
    pressed.current = true;
    setHot(partOf(e));
  });
  const move = useEffectEvent((e: PointerEvent) => {
    const from = drag.current;
    if (from) from.far ||= Math.hypot(e.clientX - from.x, e.clientY - from.y) > 24;
    else if (e.pointerType !== "mouse" && !e.buttons) return;
    setHot(partOf(e));
  });
  const up = useEffectEvent((e: PointerEvent) => {
    if (live.current.picking) return;
    if (drag.current) {
      const { far } = drag.current;
      drag.current = null;
      if (far) pick(live.current.hot);
      return;
    }
    if (!pressed.current || !at) return;
    pressed.current = false;
    const i = partOf(e);
    if (i >= 0) pick(i);
    else if (fromCentre(e) < at.r * 0.4) back();
  });
  const cancel = useEffectEvent(() => { drag.current = null; pressed.current = false; setHot(-1); });
  const close = useEffectEvent(() => onClosed());
  const focusPart = (i: number) => {
    const active = document.activeElement;
    // A new ring drops the old part and its focus to the body: that is not where the focus came from.
    if (!before.current && active instanceof HTMLElement && !ring.current?.contains(active)) before.current = active;
    ring.current?.querySelectorAll<SVGElement>("[role^=menuitem]")[i]?.focus({ preventScroll: true });
  };
  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const { hot, items: now } = live.current;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const digit = /^[1-9]$/.test(e.key) ? Number(e.key) : 0;
    if (e.key === "Escape") back();
    else if (e.key === "Tab") onClosed();
    else if (step) {
      const i = hot < 0 ? 0 : (hot + step + now.length) % now.length;
      focusPart(i);
      setHot(i);
    } else if ((e.key === "Enter" || e.key === " ") && hot >= 0) pick(hot);
    else if (digit > 0 && digit <= now.length) pick(digit - 1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });

  useEffect(() => {
    const on = new AbortController();
    const { signal } = on;
    window.addEventListener("pointerdown", (e) => down(e), { signal });
    window.addEventListener("pointermove", (e) => move(e), { signal });
    window.addEventListener("pointerup", (e) => up(e), { signal });
    window.addEventListener("pointercancel", () => cancel(), { signal });
    window.addEventListener("keydown", (e) => key(e), { signal, capture: true });
    window.addEventListener("wheel", () => close(), { signal, passive: true });
    window.addEventListener("resize", () => close(), { signal });
    return () => on.abort();
  }, []);

  const settle = useEffectEvent(() => {
    const read = () => (ring.current ? measure(place, ring.current) : null);
    let now = read();
    const room = now ? roomNeeded(now.place, now.view) : 0;
    if (now && room > 0 && makeRoom) { makeRoom(room * now.zoom); now = read(); }
    if (!now) { onClosed(); return; }
    const from = dotSpot(now.place, now.view);
    const to = ringSpot(now.place, now.view);
    setAt({ ...to, r: ringRadius(now.view, now.place), fromX: from.x - to.x, fromY: from.y - to.y, zoom: now.zoom });
  });
  const leave = useEffectEvent(() => {
    clearTimeout(timer.current);
    look(null);
  });
  // The focus goes back to where it was: to the text, or to the dot when it was opened from there.
  useLayoutEffect(() => {
    settle();
    const el = ring.current;
    return () => {
      leave();
      // After this drawing: the dot is hidden until then and takes no focus.
      const to = el?.contains(document.activeElement) ? before.current : null;
      if (to) queueMicrotask(() => to.focus({ preventScroll: true }));
    };
  }, []);
  const placed = at !== null;
  useEffect(() => {
    // A second ring (or the way back) keeps the focus only if the ring had it: a pointer leaves it in the text.
    if (placed && (view.turn === 0 ? open === "keyboard" : before.current)) focusPart(0);
  }, [placed, view.turn]);

  const r = at?.r ?? 0;
  const count = view.items.length;
  const hot = view.items[view.hot];
  return (
    <div ref={ring} className={styles.ring} data-moves={(at && moves()) || undefined} onMouseDown={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}
      style={at ? { left: at.x, insetBlockStart: at.y, "--from-x": `${at.fromX}px`, "--from-y": `${at.fromY}px` } as CSSProperties : { visibility: "hidden" }}>
      {at ? (
        <div className={styles.wrap}>
          <svg key={view.turn} role="menu" aria-label={view.owner ? view.owner.name ?? view.owner.label : label}
            className={[view.fresh && styles.fresh, view.hot >= 0 && styles.has, view.picking && styles.picking].filter(Boolean).join(" ")}
            viewBox={`${-r} ${-r} ${2 * r} ${2 * r}`} style={{ width: 2 * r, height: 2 * r, left: -r, insetBlockStart: -r }}>
            <circle className={styles.base} r={r} />
            <path className={styles.needle} d={needlePath(r)} style={{ transform: `rotate(${view.needle}deg)` }} />
            {view.items.map((item, i) => {
              const a = angleOf(i, count);
              const [x, y] = [r * 0.69 * Math.cos(a), r * 0.69 * Math.sin(a)];
              const width = item.label.length * 8.4 + 18;
              return (
                <g key={item.id} className={styles.part} role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={item.checked}
                  aria-haspopup={item.items ? "menu" : undefined} aria-label={item.name ?? item.label} tabIndex={i === Math.max(0, view.hot) ? 0 : -1}
                  data-hot={i === view.hot || undefined} data-marked={item.mark ? true : undefined}
                  style={{ "--i": i, "--dx": `${(r * 0.065 * Math.cos(a)).toFixed(1)}px`, "--dy": `${(r * 0.065 * Math.sin(a)).toFixed(1)}px` } as CSSProperties}
                  onClick={(e) => { if (e.detail === 0) pick(i); }}
                  onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setHot(i); }}>
                  <path d={wedgePath(i, count, r)} />
                  {item.mark ? <rect x={x - width / 2} y={y - 14} width={width} height="28" rx="2" fill={item.mark} /> : null}
                  <text x={x} y={y} xmlSpace="preserve" style={item.style}>{item.label}</text>
                </g>
              );
            })}
          </svg>
          <div className={styles.hub} aria-hidden="true" style={{ width: r * 0.7, height: r * 0.7 }}>
            {hot ? (
              <span key={hot.id} className={styles.sample} style={hot.sample.style}>
                {hot.mark ? <mark style={{ background: hot.mark }}>{hot.sample.text}</mark> : hot.sample.text}
              </span>
            ) : <span key={`rest-${view.turn}`}>{view.owner ? t.back : t.close}</span>}
          </div>
        </div>
      ) : null}
    </div>
  );
}
