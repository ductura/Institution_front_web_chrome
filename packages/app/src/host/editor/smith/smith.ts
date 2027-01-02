import { smithHr as t } from "./messages.hr";

export type Complex = { re: number; im: number };
export type Move = { kind: "series" | "line"; value: number };

/** Decimal comma or point; the minus sign may be U+2212, as hr-HR prints it. */
export function readNumber(text: string): number | null {
  const plain = text.trim().replace("−", "-").replace(",", ".");
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/u.test(plain)) return null;
  const value = Number(plain);
  return Math.abs(value) <= 1e9 ? value : null;
}

export const show = (value: number): string =>
  new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 3 }).format(Math.abs(value) < 5e-4 ? 0 : value);

/** A length as it was typed, so the step can be repeated from the text. */
const exact = (value: number): string => new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 9 }).format(value);

const showComplex = ({ re, im }: Complex): string => `${show(re)} ${im < -5e-4 ? "−" : "+"} j${show(Math.abs(im))}`;

/** Γ = (z − 1) / (z + 1) for the normalised impedance z. */
export function gammaOf(z: Complex): Complex {
  const d = (z.re + 1) ** 2 + z.im ** 2;
  return { re: (z.re ** 2 + z.im ** 2 - 1) / d, im: (2 * z.im) / d };
}

/** z = (1 + Γ) / (1 − Γ); null at the open-circuit point, where it has no finite value. */
export function impedanceOf(g: Complex): Complex | null {
  const d = (1 - g.re) ** 2 + g.im ** 2;
  if (d < 1e-12) return null;
  return { re: (1 - g.re ** 2 - g.im ** 2) / d, im: (2 * g.im) / d };
}

/** The reflection after a move. A series reactance cannot move an open circuit. */
export function moved(g: Complex, move: Move, z0: number): Complex {
  if (move.kind === "line") {
    // Towards the generator: clockwise, one full turn per half wavelength.
    const a = -4 * Math.PI * move.value;
    return { re: g.re * Math.cos(a) - g.im * Math.sin(a), im: g.re * Math.sin(a) + g.im * Math.cos(a) };
  }
  const z = impedanceOf(g);
  return z ? gammaOf({ re: z.re, im: z.im + move.value / z0 }) : g;
}

export function pointsOf(z0: number, load: Complex, moves: readonly Move[]): Complex[] {
  const points = [gammaOf({ re: load.re / z0, im: load.im / z0 })];
  for (const move of moves) points.push(moved(points[points.length - 1]!, move, z0));
  return points;
}

export const nameOf = (index: number): string => String.fromCharCode(65 + index);

export function stepsOf(z0: number, load: Complex, moves: readonly Move[]): string[] {
  const steps = [t.reference(show(z0))];
  pointsOf(z0, load, moves).forEach((g, i) => {
    const move = moves[i - 1];
    if (move) steps.push(move.kind === "series" ? t.movedSeries(show(move.value)) : t.movedLine(exact(move.value)));
    const zn = impedanceOf(g);
    const angle = Math.hypot(g.re, g.im) < 5e-4 ? 0 : (Math.atan2(g.im, g.re) * 180) / Math.PI;
    steps.push(t.start(
      nameOf(i),
      zn ? showComplex({ re: zn.re * z0, im: zn.im * z0 }) : t.infinite,
      zn ? showComplex(zn) : t.infinite,
      `${show(Math.hypot(g.re, g.im))} ∠ ${show(angle)}°`,
    ));
  });
  return steps;
}

export const SIZE = 1000;
const RADIUS = 440;
const RESISTANCES = [0, 0.2, 0.5, 1, 2, 5];
const REACTANCES = [0.2, 0.5, 1, 2, 5];

/** Where a reflection coefficient lands on the picture. */
export const place = (g: Complex) => ({ x: SIZE / 2 + g.re * RADIUS, y: SIZE / 2 - g.im * RADIUS });

export function drawSmith(ctx: CanvasRenderingContext2D, z0: number, load: Complex, moves: readonly Move[]): void {
  const circle = (re: number, im: number, radius: number) => {
    const p = place({ re, im });
    ctx.beginPath(); ctx.arc(p.x, p.y, radius * RADIUS, 0, 2 * Math.PI); ctx.stroke();
  };
  const write = (text: string, g: Complex, dx = 6, dy = -12) => { const p = place(g); ctx.fillText(text, p.x + dx, p.y + dy); };
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.font = '26px "Times New Roman", serif';
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  ctx.save();
  ctx.beginPath(); ctx.arc(SIZE / 2, SIZE / 2, RADIUS, 0, 2 * Math.PI); ctx.clip();
  ctx.strokeStyle = "#999"; ctx.lineWidth = 1;
  for (const r of RESISTANCES) circle(r / (r + 1), 0, 1 / (r + 1));
  for (const x of REACTANCES) { circle(1, 1 / x, 1 / x); circle(1, -1 / x, 1 / x); }
  ctx.restore();

  ctx.strokeStyle = ctx.fillStyle = "#222"; ctx.lineWidth = 2;
  circle(0, 0, 1);
  ctx.beginPath(); ctx.moveTo(SIZE / 2 - RADIUS, SIZE / 2); ctx.lineTo(SIZE / 2 + RADIUS, SIZE / 2); ctx.stroke();
  for (const r of RESISTANCES) write(show(r), gammaOf({ re: r, im: 0 }), 4, 16);
  for (const x of REACTANCES) {
    for (const sign of [1, -1]) write(`${sign < 0 ? "−" : ""}j${show(x)}`, gammaOf({ re: 0, im: sign * x }), x < 1 ? -48 : 4, -sign * 14);
  }
  ctx.fillText(`Z0 = ${show(z0)} Ω`, 16, 30);

  const points = pointsOf(z0, load, moves);
  ctx.lineWidth = 4;
  moves.forEach((move, i) => pathOf(ctx, points[i]!, move, points[i + 1]!));
  ctx.font = 'bold 34px "Times New Roman", serif';
  // Points that fall on the same place share one label, "A, B".
  const marks: { g: Complex; names: string }[] = [];
  points.forEach((g, i) => {
    const same = marks.find((m) => Math.hypot(m.g.re - g.re, m.g.im - g.im) * RADIUS < 24);
    if (same) same.names += `, ${nameOf(i)}`; else marks.push({ g, names: nameOf(i) });
    const p = place(g);
    ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, 2 * Math.PI); ctx.fill();
  });
  for (const mark of marks) write(mark.names, mark.g, 12, -20);
}

/** The path of one move as a true arc: of constant |Γ| for a line (at most one turn), of constant r for a reactance. */
function pathOf(ctx: CanvasRenderingContext2D, from: Complex, move: Move, to: Complex): void {
  if (move.value === 0) return;
  // Canvas angles run clockwise, as the picture's y axis points down.
  const angle = (g: Complex, centre: number) => Math.atan2(-g.im, g.re - centre);
  let centre = 0, radius = Math.hypot(from.re, from.im), start = angle(from, 0), end: number;
  if (move.kind === "line") {
    end = start + Math.sign(move.value) * Math.min(4 * Math.PI * Math.abs(move.value), 2 * Math.PI);
  } else {
    const z = impedanceOf(from);
    if (!z) return;
    centre = z.re / (z.re + 1);
    radius = 1 / (z.re + 1);
    start = angle(from, centre);
    end = angle(to, centre);
    if (Math.abs(end - start) < 1e-6) return;
  }
  const p = place({ re: centre, im: 0 });
  ctx.beginPath(); ctx.arc(p.x, p.y, radius * RADIUS, start, end, move.value < 0); ctx.stroke();
}
