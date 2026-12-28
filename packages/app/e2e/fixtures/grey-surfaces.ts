import type { Page } from "@playwright/test";

/**
 * UREDIVAC-CRNO: the grey surfaces on the screen. Every visible part of 14 px or more whose own fill is a neutral dark or
 * middle grey, a thin veil of light over the black included, and is not one of the shared colours of the editor (the ground, the hover, the chosen part and the black of a quote). The sheet of
 * the work has its own colour, a tint of the gold is gold, and a slider is drawn by the browser.
 * Light paper in a panel or a window (a quote, a preview) counts too; only a picture or a file keeps its own white.
 */
export const greySurfaces = (page: Page) => page.evaluate(() => {
  const read = (colour: string) => {
    const found = /^(rgba?|color)\((?:srgb )?([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?/u.exec(colour);
    if (!found) return null;
    const scale = found[1] === "color" ? 255 : 1;
    return { rgb: [found[2], found[3], found[4]].map((part) => Number(part) * scale), alpha: Number(found[5] ?? 1) };
  };
  const shell = document.querySelector<HTMLElement>("dialog[open], .ProseMirror")?.parentElement ?? document.body;
  const probe = document.createElement("i");
  shell.append(probe);
  const shared = ["--menu-ground", "--hover", "--selected", "--work-paper-dark"].map((name) => {
    probe.style.background = `var(${name})`;
    return getComputedStyle(probe).backgroundColor;
  });
  probe.style.background = "var(--dialog-fill), var(--dialog-base)";
  const glass = getComputedStyle(probe).backgroundColor;
  const gradient = getComputedStyle(probe).backgroundImage;
  probe.remove();
  /** What is seen of the element's fill: the fill laid over everything under it. */
  const seen = (el: Element | null): number[] => {
    if (!el) return [255, 255, 255];
    const own = read(getComputedStyle(el).backgroundColor);
    if (!own || own.alpha === 0) return seen(el.parentElement);
    if (own.alpha === 1) return own.rgb;
    const under = seen(el.parentElement);
    return own.rgb.map((part, at) => part * own.alpha + under[at]! * (1 - own.alpha));
  };
  return [...document.querySelectorAll<HTMLElement>("body *")].flatMap((el) => {
    if (el.closest("article.sheet, .skip-link") || el.matches('input[type="range"]')) return [];
    const style = getComputedStyle(el);
    if (el.matches("[data-window]") && style.backgroundColor === glass && style.backgroundImage === gradient) return [];
    const colour = read(style.backgroundColor);
    if (!colour || colour.alpha === 0 || shared.includes(style.backgroundColor) || style.maskImage !== "none") return [];
    if (Math.max(...colour.rgb) - Math.min(...colour.rgb) >= 12) return [];
    const fill = seen(el);
    const [low, high] = [Math.min(...fill), Math.max(...fill)];
    const paper = low > 235 && el.closest('dialog, aside, [role="dialog"], [role="menu"]') !== null && !el.matches("canvas, img, iframe, object, embed");
    if (high - low >= 12 || low < 28 || (low > 235 && !paper)) return [];
    const box = el.getBoundingClientRect();
    if (box.width < 14 || box.height < 14 || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return [];
    return [`${el.tagName.toLowerCase()}.${el.getAttribute("class") ?? ""} ${style.backgroundColor}`];
  });
});
