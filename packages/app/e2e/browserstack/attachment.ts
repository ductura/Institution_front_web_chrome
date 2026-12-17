// Plain 32 × 16 PNG, RGB (193, 38, 118). Only the isolated device build
// substitutes this transport. The viewer still verifies and decodes the bytes.
export const attachmentId = "cccccccc-cccc-4ccc-8ccc-cccccccccc99";
export const attachmentSha256 = "3433eedaad5054dc1fa313e7ff468764edb7140d844f71750ccdee02ff63a98f";
export async function readAttachment(_client: unknown, id: string) {
  if (id !== attachmentId) throw new Error("Unknown synthetic attachment");
  const png = "iVBORw0KGgoAAAANSUhEUgAAACAAAAAQCAIAAAD4YuoOAAAAHUlEQVR4nGM4qFZGU8QwasGoBaMWjFowasFQsAAA6Ay6H0sJAscAAAAASUVORK5CYII=";
  return { kind: "ready", bytes: Uint8Array.from(atob(png), c => c.charCodeAt(0)), mediaType: "image/png", sha256: attachmentSha256 };
}
