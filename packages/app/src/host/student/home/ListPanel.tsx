import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import css from "./ListPanel.module.css";

const menus = ["Filtri", "Poredaj", "Prikaz"] as const;
type Menu = typeof menus[number];
type Props = {
  menu: Menu;
  omitFilters?: boolean;
  select: (menu: Menu) => void;
  close: () => void;
  undo: () => void;
  count: number;
  total: number;
  children: (menu: Menu) => ReactNode;
};

// A non-modal top-layer panel leaves the changed results usable, including on a zoomed shell.
export function ListPanel({ menu, omitFilters, select, close, undo, count, total, children }: Props) {
  const visible = menus.filter(label => !omitFilters || label !== "Filtri");
  const panel = useRef<HTMLElement>(null);
  const [before] = useState(() => undo);
  const [step, resize] = useState(1);
  const [width, setWidth] = useState<number>();
  const start = useRef<{ id: number; x: number; y: number; w: number; h: number } | null>(null);
  const moved = useRef(false);

  useLayoutEffect(() => {
    const desk = panel.current?.closest<HTMLElement>("[data-task-desk]");
    desk?.style.setProperty("--list-width", width ? width + "px" : "clamp(328px,28vw,408px)");
    return () => { desk?.style.removeProperty("--list-width"); };
  }, [width]);

  useLayoutEffect(() => {
    const node = panel.current!;
    const opener = document.activeElement;
    if (node.isConnected) node.showPopover?.();
    const viewport = window.visualViewport;
    const measure = () => {
      node.style.setProperty("--available", (viewport?.height ?? window.innerHeight) + "px");
      node.style.setProperty("--keyboard", Math.max(0, window.innerHeight - (viewport?.height ?? window.innerHeight) - (viewport?.offsetTop ?? 0)) + "px");
    };
    measure();
    viewport?.addEventListener("resize", measure);
    viewport?.addEventListener("scroll", measure);
    window.addEventListener("resize", measure);
    node.focus({ preventScroll: true });
    return () => {
      // Restore keyboard focus only when dismissal left it inside this panel.
      if (opener instanceof HTMLButtonElement && node.contains(document.activeElement)) {
        queueMicrotask(() => {
          if (opener.isConnected && document.activeElement === document.body) opener.focus({ preventScroll: true });
        });
      }
      viewport?.removeEventListener("resize", measure);
      viewport?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, []);
  useLayoutEffect(() => {
    const outside = (e: globalThis.PointerEvent) => {
      const node = panel.current;
      if (!(e.target instanceof Element) || node?.parentElement?.contains(e.target) || e.target.closest("dialog")) return;
      if (window.innerWidth >= 1100 || e.target.closest("input,button,select,a,summary,[role=button]")) close();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")) close();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [close]);

  const begin = (e: PointerEvent<HTMLElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    const node = panel.current!;
    start.current = { id: e.pointerId, x: e.clientX, y: e.clientY, w: node.offsetWidth, h: node.offsetHeight };
    moved.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const adjustWidth = (w: number) => setWidth(Math.max(320, Math.min(530, window.innerWidth - 740, w)));
  const move = (e: PointerEvent<HTMLElement>) => {
    const point = start.current;
    if (!point || point.id !== e.pointerId) return;
    if (window.innerWidth >= 1100) adjustWidth(point.w + point.x - e.clientX);
    else if (Math.abs(point.y - e.clientY) > 5) {
      moved.current = true;
      panel.current!.style.height = Math.min(window.innerHeight * .82, Math.max(172, point.h + point.y - e.clientY)) + "px";
    }
  };
  const end = (e: PointerEvent<HTMLElement>) => {
    const point = start.current;
    if (!point || point.id !== e.pointerId) return;
    start.current = null;
    panel.current!.style.removeProperty("height");
    if (moved.current && e.type === "pointerup") resize(Math.max(0, Math.min(2, step + Math.sign(point.y - e.clientY))));
  };
  const drag = { onPointerDown: begin, onPointerMove: move, onPointerUp: end, onPointerCancel: end };

  return <aside popover="manual" ref={panel} tabIndex={-1} aria-label="Postavke popisa" className={css.panel}
    data-size={step}>
    <div role="separator" aria-orientation="vertical" aria-label="Promijeni širinu panela" tabIndex={0}
      aria-valuenow={width ?? 328} aria-valuemin={320} aria-valuemax={530} className={css.grip} {...drag}
      onDoubleClick={() => setWidth(undefined)}
      onKeyDown={e => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault(); adjustWidth(panel.current!.offsetWidth + (e.key === "ArrowLeft" ? 16 : -16));
        }
      }} />
    <button type="button" className={css.handle} aria-label="Promijeni visinu panela"
      title={["Sažeto", "Standardno", "Prošireno"][step]} {...drag}
      onClick={e => { if (!moved.current || e.detail === 0) resize((step + 1) % 3); moved.current = false; }} />
    <header><strong>Postavke popisa</strong><button type="button" aria-label="Zatvori" onClick={close}>×</button></header>
    <nav aria-label="Opcije popisa">
      {visible.map(label => <button key={label} type="button" aria-pressed={menu === label}
        aria-label={"Otvori " + label} onClick={() => select(label)}>{label}</button>)}
    </nav>
    {visible.map(label => <div key={label} hidden={label !== menu} className={css.body}>
      {children(label)}
    </div>)}
    <footer>
      <button type="button" onClick={() => { before(); close(); }}>Poništi promjene</button>
      <span role="status">{count} od {total}</span>
      <button type="button" onClick={close}>Gotovo</button>
    </footer>
  </aside>;
}
