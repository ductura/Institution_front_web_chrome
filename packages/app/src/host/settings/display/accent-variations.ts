// Use the same sRGB value for the native colour input, HEX field and preview.
export function swatchHex(hue: number, saturation: number, lightness: number) {
  const l = lightness / 100;
  const amplitude = saturation / 100 * Math.min(l, 1 - l);
  return "#" + [0, 8, 4].map(n => {
    const k = (n + hue / 30 + 12) % 12;
    const channel = l - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(channel * 255).toString(16).padStart(2, "0");
  }).join("");
}

const channel = (hex: string, offset: number) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
const linear = (c: number) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
function luminance(hex: string) {
  return 0.2126 * linear(channel(hex, 1)) + 0.7152 * linear(channel(hex, 3)) + 0.0722 * linear(channel(hex, 5));
}

const dark = "#161719";
const base = luminance(dark) + 0.05;
export function accentInk(hex: string) {
  const l = luminance(hex) + 0.05;
  if (l / base >= 4.5) return dark;
  return 1.05 / l >= 4.5 ? "#ffffff" : "#000000";
}

export function accentVariations(hex: string, light: boolean) {
  const r = channel(hex, 1), g = channel(hex, 3), b = channel(hex, 5);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  const hue = !delta ? 210 : 60 * (max === r ? (g - b) / delta :
    max === g ? (b - r) / delta + 2 : (r - g) / delta + 4);
  const saturation = delta ? 100 * delta / (1 - Math.abs(max + min - 1)) : 0;
  // Compare only with the named reference surface, not the user's backdrop.
  const contrast = (color: string) => light ? 1.05 / (luminance(color) + 0.05) : (luminance(color) + 0.05) / base;
  function adjust(h: number, s: number, l: number) {
    l = Math.min(99, Math.max(1, l));
    let candidate = swatchHex(h, s, l);
    while (contrast(candidate) < 4.5 && l > 0 && l < 100) {
      l += light ? -1 : 1;
      candidate = swatchHex(h, s, l);
    }
    return candidate;
  }
  return {
    ratio: contrast(hex),
    readable: adjust(hue, saturation, Math.round(50 * (max + min))),
    shades: [18, 30, 43, 58, 72, 85].map(l => swatchHex(hue, saturation, l)),
    harmonies: [-30, 30, 120, 150, 180, 240].map(angle =>
      adjust(hue + angle, Math.max(50, saturation), light ? 32 : 72)),
  };
}
