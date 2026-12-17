// The same size and signature check runs both before publication and before playback.
// It validates the container signature only. A decoder can still reject the recording.
export function isClip(value: string): boolean {
  if (typeof value !== "string" || value.length > 413_360) return false;
  const header = /^data:audio\/(mpeg|mp4|aac|ogg|webm|wav|x-wav|x-m4a|m4a|mp3|flac);base64,/i.exec(value);
  if (!header) return false;
  const payload = value.slice(header[0].length);
  if (payload.length % 4 !== 0 || payload.length > 413_336 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) return false;
  let bytes: string;
  try {
    bytes = atob(payload);
    if (bytes.length < 8 || bytes.length > 310_000 || btoa(bytes) !== payload) return false;
  } catch {
    return false;
  }
  switch (header[1]?.toLowerCase()) {
    case "wav":
    case "x-wav":
      return bytes.startsWith("RIFF") && bytes.startsWith("WAVE", 8);
    case "mp4":
    case "m4a":
    case "x-m4a":
      return bytes.startsWith("ftyp", 4) && bytes.length >= 12;
    case "ogg":
      return bytes.startsWith("OggS") && bytes.charCodeAt(4) === 0;
    case "flac":
      return bytes.startsWith("fLaC");
    case "webm":
      return bytes.startsWith("\x1a\x45\xdf\xa3") && bytes.slice(0, 256).includes("webm");
    case "aac":
      return bytes.startsWith("ADIF") || (bytes.charCodeAt(0) === 255 && (bytes.charCodeAt(1) & 246) === 240);
    case "mp3":
    case "mpeg":
      return bytes.startsWith("ID3") || (bytes.charCodeAt(0) === 255 && (bytes.charCodeAt(1) & 224) === 224 && (bytes.charCodeAt(1) & 6) !== 0);
    default:
      return false;
  }
}
