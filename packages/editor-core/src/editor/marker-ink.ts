/** WCAG relative luminance of an opaque sRGB marker. The higher of the
 * black and white contrast ratios always exceeds 4.5:1 for normal text. */
export function markerInk(color: string): "#000000" | "#ffffff" {
  const channel = (offset: number) => {
    const c = parseInt(color.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const light = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  const black = (light + 0.05) / 0.05;
  const white = 1.05 / (light + 0.05);
  return black >= white ? "#000000" : "#ffffff";
}
