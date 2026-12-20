import { PAGE_HEIGHT_CM, PAGE_WIDTH_CM, textHeightCm, textWidthCm, type PageFormat } from "./page-format";
import { pagesMessages as t } from "./messages.hr";

const decimal = (value: number) => String(Math.round(value * 100) / 100).replace(".", ",");

const dimensions = (width: number, height: number) => `${decimal(width)} × ${decimal(height)} cm`;
export const paperSize = dimensions(PAGE_WIDTH_CM, PAGE_HEIGHT_CM);
export const textSize = (format: PageFormat) => dimensions(textWidthCm(format), textHeightCm(format));
export const typeSize = (format: PageFormat) => `${decimal(format.size)} pt`;

export function marginsText({ margins: m }: PageFormat) {
  return `${t.marginLeft} ${decimal(m.left)} cm, ${t.marginRight} ${decimal(m.right)} cm, ${t.marginTop} ${decimal(m.top)} cm, ${t.marginBottom} ${decimal(m.bottom)} cm`;
}

export function numbersText(format: PageFormat) {
  const place = format.numberPosition === "right" ? t.numberBottomRight : t.numberBottomCenter;
  const start = format.numberStart === "intro" ? (format.romanFront ? t.numberRoman : t.numberIntro)
    : format.known.numbering ? t.numberAll : t.numberBody;
  return `${place}, ${start}`;
}

export const fontText = (format: PageFormat) => `${format.font}, ${typeSize(format)}`;
export const spacingText = (format: PageFormat) => decimal(format.spacing);
