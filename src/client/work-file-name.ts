// Only a single repository filename, never a path, extra suffix or control character.
function valid(name: string, extension: "pdf" | "docx" | "odt") {
  return name.endsWith(`.${extension}`) && new TextEncoder().encode(name.slice(0, -extension.length)).length + 4 <= 200 &&
    /^(?:[\p{L}\p{M}\p{N}-]+_)?[1-9]\d{0,3}_[\p{L}\p{M}\p{N}-]+(?:_[\p{L}\p{M}\p{N}-]+)?\.(?:docx|odt|pdf)$/u.test(name);
}

/** X-Export-Filename encodes the whole PDF name, including the suffix. */
export function pdfAttachmentStem(header: string | null): string {
  if (!header || header.length > 600) return "rad";
  try {
    const name = decodeURIComponent(header).normalize("NFC");
    return valid(name, "pdf") ? name.slice(0, -4) : "rad";
  } catch { return "rad"; }
}

// ED-NOV-21: the server sends one ASCII filename and, for Unicode, its RFC 5987 form.
// Read only that grammar. A bad header must never cancel an otherwise valid download.
export function workAttachmentName(disposition: string | null, extension: "docx" | "odt"): string {
  const neutral = `rad.${extension}`;
  if (!disposition || disposition.length > 1024 || /[\p{Cc}\p{Cf}]/u.test(disposition)) return neutral;
  const header = /^attachment;\s*filename="([A-Za-z0-9._-]+)"(?:;\s*filename\*=UTF-8''([^;\s]+))?$/i.exec(disposition);
  if (!header) return neutral;
  if (header[2]) {
    try {
      const decoded = decodeURIComponent(header[2]).normalize("NFC");
      if (valid(decoded, extension)) return decoded;
    } catch { /* The ASCII filename is still usable. */ }
  }
  return valid(header[1]!, extension) ? header[1]! : neutral;
}
