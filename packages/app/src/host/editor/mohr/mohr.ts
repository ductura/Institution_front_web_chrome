// TEH-190: Mohr's circle of a plane stress state: the values, the construction steps and the drawing. Convention:
// X = (σx, τxy), Y = (σy, −τxy), the τ axis points up. No verdict about strength is given.
import { mohrHr as t } from "./messages.hr";

export const UNITS = ["MPa", "GPa", "kPa", "Pa", "N/mm²"] as const;
export type Unit = (typeof UNITS)[number];
export type Stress = { readonly sx: number; readonly sy: number; readonly txy: number };
export type Circle = { centre: number; radius: number; s1: number; s2: number; angle: number | null };

/** A number as typed in Croatian (decimal comma, the typographic minus); null when it is not one. */
export function readNumber(text: string): number | null {
  const plain = text.trim().replace(",", ".").replace("−", "-");
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(plain)) return null;
  const value = Number(plain);
  return Number.isFinite(value) && Math.abs(value) <= 1e12 ? value : null;
}

export function circleOf({ sx, sy, txy }: Stress): Circle {
  const centre = (sx + sy) / 2;
  const radius = Math.hypot((sx - sy) / 2, txy);
  const angle = radius === 0 ? null : (Math.atan2(2 * txy, sx - sy) * 90) / Math.PI;
  return { centre, radius, s1: centre + radius, s2: centre - radius, angle };
}

const number = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 3 });
/** Rounded for reading; a rounding leftover such as -0 reads as 0. */
export const show = (value: number): string => number.format(Math.abs(value) < 5e-4 ? 0 : value);

export function stepsOf(stress: Stress, unit: Unit): string[] {
  const c = circleOf(stress);
  const v = (value: number) => `${show(value)} ${unit}`;
  return [
    t.given(v(stress.sx), v(stress.sy), v(stress.txy)),
    t.points(v(stress.sx), v(stress.sy), v(stress.txy), v(-stress.txy)),
    t.centre(v(c.centre)),
    t.radius(v(c.radius)),
    t.principal(v(c.s1), v(c.s2)),
    t.shear(v(c.radius)),
    c.angle === null ? t.noAngle : t.angle(show(c.angle)),
  ];
}

export const WIDTH = 1200;
export const HEIGHT = 900;
const PAD = 90;

/** One scale for both axes, so the circle stays a circle; the τ axis (σ = 0) is always inside. */
export function frameOf(stress: Stress) {
  const c = circleOf(stress);
  const left = Math.min(c.s2, 0), right = Math.max(c.s1, 0);
  const wide = right - left || 1, tall = 2 * c.radius || 1;
  const scale = Math.min((WIDTH - 2 * PAD) / wide, (HEIGHT - 2 * PAD) / tall);
  const mid = (left + right) / 2;
  return { x: (s: number) => WIDTH / 2 + (s - mid) * scale, y: (tau: number) => HEIGHT / 2 - tau * scale, scale };
}

export function drawMohr(ctx: CanvasRenderingContext2D, stress: Stress, unit: Unit): void {
  const c = circleOf(stress);
  const f = frameOf(stress);
  const line = (x1: number, y1: number, x2: number, y2: number) => { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  const taken: { l: number; r: number; y: number }[] = [];
  /** Writes at the first of the places that is inside the picture and clear of everything already written. */
  const write = (label: string, places: readonly (readonly [number, number, "left" | "right"])[]) => {
    const wide = ctx.measureText(label).width;
    const boxes = places.map(([x, y, align]) => ({ x, y, align, l: align === "left" ? x : x - wide, r: align === "left" ? x + wide : x }));
    const box = boxes.find((c) => c.l >= 0 && c.r <= WIDTH && c.y >= 18 && c.y <= HEIGHT - 18
      && taken.every((o) => c.r <= o.l || c.l >= o.r || Math.abs(c.y - o.y) >= 34)) ?? boxes[0]!;
    taken.push(box);
    ctx.textAlign = box.align;
    ctx.fillText(label, box.x, box.y);
  };
  const point = (s: number, tau: number, label: string, above: boolean) => {
    const x = f.x(s), y = f.y(tau);
    ctx.beginPath(); ctx.arc(x, y, 6, 0, 2 * Math.PI); ctx.fill();
    // Away from the centre first, so a label does not sit on the diameter.
    const side = s >= c.centre ? (["left", "right"] as const) : (["right", "left"] as const);
    const rows = (above ? [-20, 24] : [24, -20]).flatMap((dy) => [dy, dy + Math.sign(dy) * 40, dy + Math.sign(dy) * 80]);
    write(label, rows.flatMap((dy) => side.map((align) => [x + (align === "left" ? 12 : -12), y + dy, align] as const)));
  };
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.strokeStyle = ctx.fillStyle = "#222";
  ctx.font = '32px "Times New Roman", serif';
  ctx.textBaseline = "middle";
  ctx.lineWidth = 1.5;
  line(PAD / 2, f.y(0), WIDTH - PAD / 2, f.y(0));
  line(f.x(0), PAD / 2, f.x(0), HEIGHT - PAD / 2);
  write(`σ [${unit}]`, [[WIDTH - 10, f.y(0) - 24, "right"]]);
  write(`τ [${unit}]`, [[f.x(0) + 10, 24, "left"], [f.x(0) - 10, 24, "right"]]);
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(f.x(c.centre), f.y(0), c.radius * f.scale, 0, 2 * Math.PI); ctx.stroke();
  ctx.lineWidth = 1.5;
  line(f.x(stress.sx), f.y(stress.txy), f.x(stress.sy), f.y(-stress.txy));
  // A circle that is one point: the three points are the same, so they share one label.
  if (c.radius === 0) point(c.centre, 0, `C = X = Y (${show(c.centre)})`, true);
  else {
    point(c.centre, 0, `C (${show(c.centre)})`, false);
    point(stress.sx, stress.txy, `X (${show(stress.sx)}; ${show(stress.txy)})`, stress.txy >= 0);
    point(stress.sy, -stress.txy, `Y (${show(stress.sy)}; ${show(-stress.txy)})`, stress.txy < 0);
  }
  if (c.radius > 0) {
    point(c.s1, 0, `σ1 = ${show(c.s1)}`, true);
    point(c.s2, 0, `σ2 = ${show(c.s2)}`, true);
  }
}
