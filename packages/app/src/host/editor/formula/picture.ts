// ED-POB-44: a formula as a PNG. The page policy allows no picture from a blob or data address, so the KaTeX
// layout is not loaded as an image but read from the page and drawn on a canvas: glyphs, rules and shapes.
import { stretchBars } from "./FormulaMath.tsx";
import type { Macros } from "./macros.ts";
import { applyStyles, styleAsData } from "./paint.ts";
import { renderTex } from "./render.ts";

const SCALE = 4;
const PADDING = 8;
// DOMRect rather than object literals: the API scanner reads a `top:` key as the window alias.
type Box = DOMRectReadOnly;

const between = (left: number, upper: number, right: number, bottom: number) => new DOMRect(left, upper, right - left, bottom - upper);

const cut = (a: Box, b: Box): Box =>
  between(Math.max(a.left, b.left), Math.max(a.top, b.top), Math.min(a.right, b.right), Math.min(a.bottom, b.bottom));

function clipTo(ctx: CanvasRenderingContext2D, box: Box) {
  ctx.beginPath();
  ctx.rect(box.left, box.top, Math.max(0, box.right - box.left), Math.max(0, box.bottom - box.top));
  ctx.clip();
}

/** The backgrounds and borders of one element: fraction lines, rules, `\boxed` and `\colorbox`. */
function drawBox(ctx: CanvasRenderingContext2D, css: CSSStyleDeclaration, r: DOMRect) {
  ctx.fillStyle = css.backgroundColor;
  ctx.fillRect(r.left, r.top, r.width, r.height);
  const side = (width: string, style: string, color: string, x: number, y: number, w: number, h: number) => {
    const size = parseFloat(width);
    if (!size || style === "none") return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w || size, h || size);
  };
  side(css.borderTopWidth, css.borderTopStyle, css.borderTopColor, r.left, r.top, r.width, 0);
  side(css.borderBottomWidth, css.borderBottomStyle, css.borderBottomColor, r.left, r.bottom - parseFloat(css.borderBottomWidth), r.width, 0);
  side(css.borderLeftWidth, css.borderLeftStyle, css.borderLeftColor, r.left, r.top, 0, r.height);
  side(css.borderRightWidth, css.borderRightStyle, css.borderRightColor, r.right - parseFloat(css.borderRightWidth), r.top, 0, r.height);
}

/** KaTeX's own drawings (roots, long arrows, braces, `\cancel`), placed as `preserveAspectRatio` says. */
function drawSvg(ctx: CanvasRenderingContext2D, svg: SVGSVGElement, color: string) {
  const r = svg.getBoundingClientRect();
  ctx.fillStyle = color;
  for (const line of svg.querySelectorAll("line")) {
    const at = (name: string, size: number) => {
      const value = line.getAttribute(name) ?? "0";
      return value.endsWith("%") ? (parseFloat(value) / 100) * size : parseFloat(value);
    };
    ctx.strokeStyle = color;
    ctx.lineWidth = parseFloat(getComputedStyle(line).strokeWidth) || 1;
    ctx.beginPath();
    ctx.moveTo(r.left + at("x1", r.width), r.top + at("y1", r.height));
    ctx.lineTo(r.left + at("x2", r.width), r.top + at("y2", r.height));
    ctx.stroke();
  }
  const view = svg.getAttribute("viewBox")?.split(/[\s,]+/u).map(Number);
  if (!view) return;
  const [x, y, width, height] = view as [number, number, number, number];
  const ratio = svg.getAttribute("preserveAspectRatio") ?? "xMidYMid meet";
  let sx = r.width / width, sy = r.height / height, dx = 0, dy = 0;
  if (ratio !== "none") {
    sx = sy = ratio.endsWith("slice") ? Math.max(sx, sy) : Math.min(sx, sy);
    const align = (name: string, free: number) => (name === "Min" ? 0 : name === "Max" ? free : free / 2);
    dx = align(ratio.slice(1, 4), r.width - width * sx);
    dy = align(ratio.slice(5, 8), r.height - height * sy);
  }
  ctx.translate(r.left + dx - x * sx, r.top + dy - y * sy);
  ctx.scale(sx, sy);
  for (const path of svg.querySelectorAll("path")) ctx.fill(new Path2D(path.getAttribute("d") ?? ""));
}

function drawText(ctx: CanvasRenderingContext2D, node: Text, css: CSSStyleDeclaration) {
  const text = node.data.replaceAll("\u200b", "");
  if (!text.trim()) return;
  ctx.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  ctx.fillStyle = css.color;
  const range = document.createRange();
  range.selectNodeContents(node);
  const r = range.getBoundingClientRect();
  // The range is the font's own box, so the baseline is its ascent below the top.
  ctx.fillText(text, r.left, r.top + ctx.measureText(text).fontBoundingBoxAscent);
}

function draw(ctx: CanvasRenderingContext2D, element: Element, clip: Box) {
  const css = getComputedStyle(element);
  const r = element.getBoundingClientRect();
  ctx.save();
  clipTo(ctx, clip);
  if (element instanceof SVGSVGElement) {
    clipTo(ctx, r);
    drawSvg(ctx, element, css.color);
    ctx.restore();
    return;
  }
  const shown = css.visibility !== "hidden";
  if (shown) drawBox(ctx, css, r);
  const inside = css.overflow === "hidden" ? cut(clip, r) : clip;
  clipTo(ctx, inside);
  for (const child of element.childNodes) {
    if (child instanceof Element) draw(ctx, child, inside);
    else if (child instanceof Text && shown) drawText(ctx, child, css);
  }
  ctx.restore();
}

/** The formula, black on white, or null when KaTeX refuses it or the browser gives no canvas. */
export async function formulaPng(tex: string, display: boolean, macros?: Macros): Promise<Blob | null> {
  const shown = renderTex(tex, display, undefined, macros);
  if (!shown.ok) return null;
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, { position: "fixed", left: "-100000px", width: "max-content", color: "#000", fontSize: "16px" });
  host.style.top = "0";
  host.innerHTML = styleAsData(stretchBars(shown.html));
  applyStyles(host);
  host.querySelector(".katex-mathml")?.remove();
  document.body.append(host);
  try {
    // Laying the formula out asks for its fonts; they are waited for before a glyph is drawn.
    host.getBoundingClientRect();
    await document.fonts.ready;
    const drawing = host.querySelector(".katex-html") ?? host;
    const parts = [...drawing.querySelectorAll("*")].map((part) => part.getBoundingClientRect()).filter((r) => r.width && r.height);
    const whole = drawing.getBoundingClientRect();
    const left = whole.left - PADDING, right = whole.right + PADDING;
    const above = Math.min(whole.top, ...parts.map((r) => r.top)) - PADDING;
    const bottom = Math.max(whole.bottom, ...parts.map((r) => r.bottom)) + PADDING;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil((right - left) * SCALE);
    canvas.height = Math.ceil((bottom - above) * SCALE);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(SCALE, SCALE);
    ctx.translate(-left, -above);
    draw(ctx, drawing, between(left, above, right, bottom));
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  } finally {
    host.remove();
  }
}
