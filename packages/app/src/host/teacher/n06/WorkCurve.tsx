"use client";

// PRIKAZ-RADA-GRAF (Daniel 5. 12. 2026.): the curve of "Kako je rad nastao", drawn exactly as the chart of the public
// page's "Kako radi" (How.tsx, How.module.css): the same paper, graphite stroke, gold for a paste, loops round the pins
// and the pointer that stops at the end of a session. The geometry comes from the record (curve-model.ts); a click or
// Enter chooses the session the panel below opens.
import { useEffect, useRef } from "react";
import { LinkArrow, reducedMotion } from "@ductura/ui";
import rough from "roughjs";

import { annotate } from "../../public/landing/annotate";
import { GOLD, GRAPHITE, GraphiteFilter, chaikin, el, hand, k01, loop, opts, seeded, stroke, type Pt } from "../../public/landing/How";
import h from "../../public/landing/How.module.css";
import { characters, duration } from "../n10/model";
import { nearestSession, type Curve, type CurvePin } from "./curve-model";
import { workFrameMessages as text } from "./messages.hr";
import type { SessionRow } from "./timeline-model";
import styles from "./timeline.module.css";

const SIDE = { upRight: h.upRight, left: h.left, down: h.down, upLeft: h.upLeft } as const;

export default function WorkCurve({ curve, rows, chosen, onChoose, replayHref }: {
  curve: Curve; rows: readonly SessionRow[]; chosen: number | null; onChoose: (session: number) => void; replayHref: string | null;
}) {
  const root = useRef<HTMLDivElement>(null);
  const select = useRef<(i: number | null) => void>(() => {});
  const amount = (n: number) => (curve.unit === "words" ? text.curveWords(n) : text.curveMinutes(duration(n)));
  const note = (p: CurvePin) => {
    const r = rows[p.session]!;
    if (p.kind === "paste") return `${r.day}, ${characters(Math.max(...r.pastes.map((x) => x.characters)))}`;
    return `${r.day}, ${duration(r.minutes)}`;
  };
  const pinName = { first: text.pinFirst, paste: text.pinPaste, longest: text.pinLongest, last: text.pinLast };

  useEffect(() => {
    const figure = root.current;
    if (figure === null) return;
    const canvas = figure.querySelector<HTMLElement>(`.${CSS.escape(h.canvas!)}`)!;
    const svg = canvas.querySelector("svg")!;
    const caption = canvas.querySelector<HTMLElement>(`.${CSS.escape(h.caption!)}`)!;
    const pins = [...canvas.querySelectorAll<HTMLElement>(`.${CSS.escape(h.pin!)}`)];
    const sm = reducedMotion();
    const frames = new Set<number>();
    const notes: ReturnType<typeof annotate>[] = [];
    figure.classList.add(h.js!);

    type G = { w: number; ht: number; hk: number; size: number; main: Pt[]; second: Pt[]; gold: [number, number][];
      p1: Element; p2: Element; pz: Element; marks: { pts: Pt[]; path: Element; dot: Element | null }[]; ends: Pt[];
      cur: Element; curLine: Element; curDot: Element; sel: Element; selLine: Element; dots: Element; narrow: boolean };
    let G: G | null = null;
    let last = sm ? 1 : 0;
    let curS = -1;
    let selS: number | null = null;

    const build = () => {
      const w = canvas.clientWidth;
      if (!w) return;
      const narrow = figure.clientWidth <= 620;
      const TOP = narrow ? 26 : 34;
      // A strip under the base for the dates or months, inside the drawing so nothing below runs into them.
      const strip = narrow ? 24 : 28;
      const ht = Math.round(w * (narrow ? 0.78 : 0.34)) + strip;
      const hk = ht - strip;
      canvas.style.aspectRatio = `${w} / ${ht}`;
      svg.setAttribute("viewBox", `0 0 ${w} ${ht}`);
      svg.innerHTML = "";
      const X = (x: number) => (x / 1000) * w;
      const Y = (y: number) => TOP + ((y - 36) / 264) * (hk - TOP);
      const P = ([x, y]: readonly [number, number]): Pt => [X(x), Y(y)];
      curve.pins.forEach((p, i) => {
        pins[i]?.style.setProperty("--x", String((X(p.at[0]) / w) * 100));
        pins[i]?.style.setProperty("--y", String((Y(p.at[1]) / ht) * 100));
      });

      // Calendar gaps can squeeze several sessions into just a few pixels. Measure the actual
      // labels, including the loaded font, and move them into the touch list if they collide.
      const bounds = canvas.getBoundingClientRect();
      const pinBoxes = pins.map(pin => pin.querySelector("span")!.getBoundingClientRect());
      const crowded = narrow || pinBoxes.some((a, i) => a.left < bounds.left - 10 || a.right > bounds.right + 10 ||
        a.top < bounds.top - 14 || a.bottom > bounds.bottom || pinBoxes.slice(0, i).some(b =>
          a.left < b.right + 8 && b.left < a.right + 8 && a.top < b.bottom + 6 && b.top < a.bottom + 6));
      figure.toggleAttribute("data-session-list", crowded);

      // Keep the scale clear of a steep rise near the right edge.
      const levels = el("g", {}, svg);
      curve.levels.forEach((l, i) => {
        const y = Y(l.y);
        el("path", { d: `M${X(20)} ${y}H${X(990)}`, stroke: "#34332f", "stroke-opacity": 0.16, "stroke-dasharray": "2 5", fill: "none" }, levels);
        const left = curve.ends.some(([ex, ey]) => ex < 800 && Y(ey) > y + 24);
        const tx = el("text", { x: X(left ? 20 : 990), y: y + (narrow ? 13 : 15), fill: "#5c5a54", "font-size": narrow ? 10 : 11, "text-anchor": left ? "start" : "end", class: styles.mono! }, levels);
        tx.textContent = i === curve.levels.length - 1 && !narrow ? amount(l.value) : String(l.value);
      });
      // The base line and the ticks, by hand; under them the months or the dates.
      const grid = el("g", { opacity: 0.55 }, svg) as SVGGElement;
      const rc = rough.svg(svg);
      const o = { stroke: "#34332f", strokeWidth: 1, roughness: 1.4, bowing: 2 };
      curve.ticks.forEach((x, i) => grid.appendChild(rc.line(X(x), Y(300) + 4, X(x), hk + 6, { ...o, roughness: 0.6, bowing: 0.5, seed: 11 + i })));
      grid.appendChild(rc.line(X(20), Y(300), X(990), Y(300), { ...o, strokeWidth: 0.9, roughness: 1, seed: 7 }));
      const labels = el("g", {}, svg);
      // Labels that would run into the previous one on a narrow drawing are left out; the ticks stay.
      let room = -Infinity;
      curve.labels.forEach((l) => {
        if (X(l.x) - room < (curve.centred ? 34 : 48)) return;
        room = X(l.x);
        const t = el("text", { x: X(l.x) + (curve.centred ? 0 : 4), y: ht - 4, fill: "#5c5a54", "font-size": 12, "text-anchor": curve.centred ? "middle" : "start", class: styles.mono! }, labels);
        t.textContent = l.text;
      });

      const rnd = seeded(23);
      // The public chart's stroke is drawn for a wide page; in the panel it follows the width so it never looks heavy.
      const size = Math.max(3.4, Math.min(5.6, w / 150));
      const pts = curve.points.map(P);
      const main = hand(chaikin(chaikin(pts)), narrow ? 5 : 6, 0.5, rnd);
      const second = hand(chaikin(chaikin(pts.map(([x, y]): Pt => [x + (rnd() - 0.5) * 3, y + (rnd() - 0.5) * 3]))), 8, 1, rnd);
      const near = ([x, y]: Pt) => main.reduce((m, [a, b], k) => (Math.hypot(a - x, b - y) < Math.hypot(main[m]![0] - x, main[m]![1] - y) ? k : m), 0);
      const gp = el("g", { filter: `url(#${GRAPHITE})` }, svg);
      const p1 = el("path", { class: h.ink!, opacity: 0.92 }, gp);
      const p2 = el("path", { class: h.ink!, opacity: 0.35 }, gp);
      const pz = el("g", {}, gp);
      const gold = curve.gold.map(([a, b]): [number, number] => [near(pts[a]!), near(pts[b]!)]);
      gold.forEach(() => el("path", { class: h.gold!, opacity: 0.95 }, pz));
      // A gold marker over each pasting rise, under the stroke.
      curve.gold.forEach(([a, b]) => {
        const [ax, ay] = pts[a]!, [bx, by] = pts[b]!, mw = narrow ? 12 : 16;
        svg.insertBefore(el("rect", { x: (ax + bx) / 2 - mw / 2, y: by - 6, width: mw, height: Math.max(12, ay - by + 12), rx: mw / 2, fill: GOLD, opacity: 0, "data-marker": "" }), gp);
      });
      const marks = curve.pins.map((p, i) => {
        const [x, y] = main[near(P(p.at))]!;
        const end = i === curve.pins.length - 1 && p.kind === "last";
        return {
          pts: loop(x, y, narrow ? 6 : 7.5, rnd),
          path: el("path", { class: (end ? h.gold : h.ink)!, opacity: 0.9 }, gp),
          dot: end ? el("circle", { cx: x, cy: y, r: 3.2, class: h.gold!, opacity: 0 }, gp) : null,
        };
      });
      // A dot at the end of every session: the places a click opens; they come in after the pins.
      const dots = el("g", { opacity: 0, "pointer-events": "none" }, svg);
      curve.ends.map(P).forEach(([x, y]) => el("circle", { cx: x, cy: y, r: narrow ? 3 : 3.6, class: styles.dot!, stroke: "#f2eee5", "stroke-width": 2 }, dots));
      // The chosen session: a gold line down to the dates, a ring that breathes and the gold dot.
      const sel = el("g", { class: styles.sel!, "pointer-events": "none" }, svg);
      const selLine = el("path", { stroke: GOLD, "stroke-width": 1.2, "stroke-dasharray": "3 4", fill: "none" }, sel);
      el("circle", { r: narrow ? 9 : 11, fill: GOLD, opacity: 0.22, class: styles.pulse! }, sel);
      el("circle", { r: narrow ? 5 : 6, fill: GOLD, stroke: "#f2eee5", "stroke-width": 2.5 }, sel);
      const cur = el("g", { opacity: 0, "pointer-events": "none" }, svg);
      const curLine = el("path", { stroke: GOLD, "stroke-width": 1, "stroke-dasharray": "2 3", fill: "none" }, cur);
      const curDot = el("circle", { r: narrow ? 4 : 5, fill: GOLD, stroke: "#f2eee5", "stroke-width": 2.5 }, cur);
      G = { w, ht, hk, size, main, second, gold, p1, p2, pz, marks, ends: curve.ends.map(P), cur, curLine, curDot, sel, selLine, dots, narrow };
      draw(last, true);
      choose(selS);
      if (curS >= 0) pointAt(curS);
    };

    // Three layers as the public chart: the curve is written, the gold stands out, then the pins.
    const F1 = 0.45, F2 = 0.7;
    let ann: ReturnType<typeof annotate> | null = null;
    let annTarget: Element | null = null;
    function draw(u: number, force?: boolean) {
      if (!G || (!force && u === last)) return;
      last = u;
      const { main, second, size } = G;
      const tp1 = k01(u / F1);
      const c = Math.round(tp1 * main.length);
      G.p1.setAttribute("d", c > 1 ? stroke(main.slice(0, c), opts(size, tp1 >= 1)) : "");
      const t2 = k01((tp1 - 0.06) / 0.94);
      const c2 = Math.round(t2 * second.length);
      G.p2.setAttribute("d", c2 > 1 ? stroke(second.slice(0, c2), opts(size * 0.45, t2 >= 1)) : "");
      svg.querySelectorAll("[data-marker]").forEach((m) => m.setAttribute("opacity", (0.32 * k01((u - F1 - 0.06) / 0.1)).toFixed(3)));
      const tz = k01((u - F1 - 0.02) / 0.14);
      [...G.pz.children].forEach((path, k) => {
        const [z0, z1] = G!.gold[k]!;
        const cz = Math.round(tz * (z1 + 1 - z0));
        path.setAttribute("d", cz > 1 ? stroke(main.slice(z0, z0 + cz), { ...opts(size * 3, tz >= 1), thinning: 0.2, start: { taper: size * 2, cap: true } }) : "");
      });
      G.marks.forEach((o, i) => {
        const r = k01((u - F2 - i * 0.05) / 0.08);
        const m = curve.pins[i]!.kind === "paste" ? 0 : Math.round(r * o.pts.length);
        o.path.setAttribute("d", m > 1 ? stroke(o.pts.slice(0, m), opts(G!.size * 0.42, r >= 1, false)) : "");
        o.dot?.setAttribute("opacity", r >= 1 ? "0.95" : "0");
        pins[i]?.classList.toggle(h.shown!, r > 0.4);
      });
      G.dots.setAttribute("opacity", k01((u - F2 - 0.1) / 0.12).toFixed(3));
      G.sel.classList.toggle(styles.selShown!, u >= 1);
      // The paste's name circled in gold, as "zalijepljen ulomak" on the public page.
      const target = figure!.querySelector(figure!.hasAttribute("data-session-list") ? "[data-ann='list']" : "[data-ann='pin']");
      if (target !== annTarget) {
        ann?.remove();
        ann = target === null ? null : annotate(target as HTMLElement, { type: "circle", color: GOLD, strokeWidth: 1.6, padding: G.narrow ? [4, 10] : [4, 12], animate: !sm, animationDuration: 650 });
        if (ann) notes.push(ann);
        annTarget = target;
      }
      if (u >= F2 + 0.13) ann?.show(); else ann?.hide();
      canvas.classList.toggle(h.ready!, u >= 1);
      if (u < 1) pointAt(-1);
    }

    function pointAt(i: number) {
      curS = i;
      if (!G) return;
      if (i < 0) {
        G.cur.setAttribute("opacity", "0");
        caption.classList.remove(h.shown!);
        return;
      }
      const [x, y] = G.ends[i]!;
      G.curLine.setAttribute("d", `M${x} ${y + 8}V${G.hk}`);
      G.curDot.setAttribute("cx", String(x));
      G.curDot.setAttribute("cy", String(y));
      G.cur.setAttribute("opacity", "1");
      caption.style.setProperty("--y", String((y / G.ht) * 100));
      const b = document.createElement("b");
      b.textContent = rows[i]!.day;
      caption.replaceChildren(b, `, ${text.curveTotal} ${amount(curve.amounts[i]!)}`);
      const half = Math.min(G.w, caption.offsetWidth) / 2;
      caption.style.setProperty("--x", String(100 * Math.max(half, Math.min(G.w - half, x)) / G.w));
      caption.classList.add(h.shown!);
    }
    function choose(i: number | null) {
      selS = i;
      if (!G) return;
      const at = i === null ? null : G.ends[i];
      G.sel.classList.toggle(styles.selOn!, at !== null && at !== undefined);
      if (!at) return;
      G.sel.setAttribute("transform", `translate(${at[0]} ${at[1]})`);
      G.selLine.setAttribute("d", `M0 ${G.narrow ? 10 : 12}V${G.hk + 6 - at[1]}`);
    }
    select.current = choose;

    const ac = new AbortController();
    const on = { signal: ac.signal };
    const nearest = (e: { clientX: number; clientY: number }) => {
      const r = canvas.getBoundingClientRect();
      if (!G) return 0;
      return nearestSession(G.ends, (e.clientX - r.left) * G.w / r.width, (e.clientY - r.top) * G.ht / r.height);
    };
    canvas.addEventListener("pointermove", (e) => {
      if (last < 1 || e.pointerType === "touch") return;
      const i = nearest(e);
      if (i !== curS) pointAt(i);
    }, on);
    canvas.addEventListener("pointerleave", () => pointAt(-1), on);
    canvas.addEventListener("click", (e) => {
      if (last < 1) return;
      const pin = (e.target as Element).closest<HTMLElement>(`.${CSS.escape(h.pin!)}`);
      onChooseRef.current(pin ? curve.pins[pins.indexOf(pin)]!.session : nearest(e));
    }, on);
    canvas.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        pointAt(Math.max(0, Math.min(curve.ends.length - 1, (curS < 0 ? selS ?? 0 : curS) + (e.key === "ArrowRight" ? 1 : -1))));
      } else if ((e.key === "Enter" || e.key === " ") && curS >= 0) {
        e.preventDefault();
        onChooseRef.current(curS);
      }
    }, on);
    canvas.addEventListener("blur", () => pointAt(-1), on);

    build();
    const ro = new ResizeObserver(() => build());
    ro.observe(canvas);
    pins.forEach(pin => ro.observe(pin.querySelector("span")!));
    // Draws 0 → 1 once the chart is a third in view, as the public chart; with reduced motion at once.
    let io: IntersectionObserver | null = null;
    if (!sm && "IntersectionObserver" in window) {
      io = new IntersectionObserver((entries) => {
        if (entries[entries.length - 1]!.intersectionRatio < 0.35) return;
        io?.disconnect();
        const t0 = performance.now();
        const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
        const frame = (now: number) => {
          const u = k01((now - t0) / 2400);
          draw(u < 0.72 ? ease(u / 0.72) * 0.72 : u);
          if (u < 1) { const id = requestAnimationFrame((s) => { frames.delete(id); frame(s); }); frames.add(id); }
        };
        frame(t0);
      }, { threshold: [0, 0.35] });
      io.observe(canvas);
    } else draw(1, true);

    return () => {
      ac.abort();
      ro.disconnect();
      io?.disconnect();
      frames.forEach((id) => cancelAnimationFrame(id));
      notes.forEach((n) => n.remove());
      figure.classList.remove(h.js!);
    };
  }, [curve, rows]); // eslint-disable-line react-hooks/exhaustive-deps

  const onChooseRef = useRef(onChoose);
  onChooseRef.current = onChoose;
  useEffect(() => select.current(chosen), [chosen, curve]);

  return (
    <div ref={root} className={`${h.how} ${h.graph} ${styles.curve}`}>
      <div className={h.paper}>
        <div className={h.canvas} role="img" tabIndex={0} aria-label={text.curveLabel(rows.length)}>
          <svg aria-hidden="true" viewBox="0 0 1000 300" preserveAspectRatio="none" />
          {curve.pins.map((p, k) => (
            <div key={p.kind} className={`${h.pin} ${SIDE[p.side]} ${styles.pin}`} aria-hidden="true">
              <b>{k + 1}</b>
              {p.kind === "paste" ? (
                <span className={h.pasted}><i className={h.pastedName} data-ann="pin">{pinName[p.kind]}</i><small>{note(p)}</small></span>
              ) : (
                <span>{pinName[p.kind]}<small>{note(p)}</small></span>
              )}
            </div>
          ))}
          <div className={`${h.caption} ${styles.total}`} aria-hidden="true" />
        </div>
        <ol className={`${h.list} ${styles.sessions}`}>
          {curve.pins.map(p => (
            <li key={p.kind}>
              <button type="button" aria-pressed={p.session === chosen} onClick={() => onChoose(p.session)}>
                <span className={p.kind === "paste" ? `${h.name} ${h.pasted}` : h.name} data-ann={p.kind === "paste" ? "list" : undefined}>{pinName[p.kind]}</span>
                <small>{note(p)}</small>
              </button>
            </li>
          ))}
        </ol>
        <p className={styles.actions}>
          <span className={styles.action}>
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 2.5v10l2.8-2.6 1.9 4.1 1.8-.8-1.9-4.1H12z" /></svg>
            {text.actionChoose}
          </span>
          {replayHref !== null && <a className={styles.actionLink} href={replayHref}>{text.actionReplay}<LinkArrow /></a>}
        </p>
        <p className={styles.curveHint}><i className={styles.goldKey} aria-hidden="true" />{curve.unit === "minutes" ? text.curveHintMinutes : text.curveHint}</p>
      </div>
      <GraphiteFilter />
    </div>
  );
}
