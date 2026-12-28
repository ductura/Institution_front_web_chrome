/**
 * ED-POB-92: the pictures of a passage copied from Word. Its HTML names them only by a path on the disk, which a page
 * may not read; the same clipboard's RTF holds their bytes. One entry per picture in the order of the text, null for
 * one that cannot be taken as it is: a drawing (EMF, WMF) or a cropped picture, whose hidden part would come along.
 */
export type RtfPicture = { readonly type: "image/png" | "image/jpeg"; readonly bytes: Uint8Array<ArrayBuffer> };

/** What is not a picture of the text: the second copy for older programs, the pictures of list bullets, page headers and footers. */
const ASIDE = /^(?:nonshppict|shprslt|listpicture|(?:header|footer)[lrf]?)$/u;
const CONTROL = /\\(?:([a-z]+)(-?\d+)? ?|'[\da-f]{2}|[^])/iuy;

type Group = { aside: boolean; picture: { type: RtfPicture["type"] | null; cropped: boolean; from: number } | null };

function bytesOf(hex: string): Uint8Array<ArrayBuffer> | null {
  const digits = hex.replace(/\s+/gu, "");
  if (digits === "" || digits.length % 2 !== 0 || /[^\da-f]/iu.test(digits)) return null;
  const bytes = new Uint8Array(digits.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(digits.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

export function rtfPictures(rtf: string): (RtfPicture | null)[] {
  if (!rtf.startsWith("{\\rtf")) return [];
  const found: (RtfPicture | null)[] = [];
  const open: Group[] = [];
  const next = /[{}\\]/gu;
  for (let mark = next.exec(rtf); mark; mark = next.exec(rtf)) {
    const group = open.at(-1);
    if (mark[0] === "{") {
      open.push({ aside: group?.aside ?? false, picture: null });
    } else if (mark[0] === "}") {
      const { picture = null, aside = true } = open.pop() ?? {};
      if (picture && !aside) {
        const bytes = picture.type && !picture.cropped ? bytesOf(rtf.slice(picture.from, mark.index)) : null;
        found.push(bytes && { type: picture.type!, bytes });
      }
      // Ignore groups after the document, and never match an incomplete list to the HTML.
      if (open.length === 0) return found;
      // The bytes follow the last inner group of the picture.
      const outer = open.at(-1)?.picture;
      if (outer) outer.from = next.lastIndex;
    } else {
      CONTROL.lastIndex = mark.index;
      const control = CONTROL.exec(rtf);
      if (!control) break;
      next.lastIndex = CONTROL.lastIndex;
      const word = control[1];
      // Raw bytes may hold a brace.
      if (word === "bin") next.lastIndex += Math.max(0, Number(control[2] ?? 0));
      if (!group || word === undefined) continue;
      if (ASIDE.test(word)) group.aside = true;
      if (word === "pict") group.picture = { type: null, cropped: false, from: 0 };
      if (!group.picture) continue;
      if (word === "pngblip") group.picture.type = "image/png";
      if (word === "jpegblip") group.picture.type = "image/jpeg";
      if (word.startsWith("piccrop") && Number(control[2] ?? 0) !== 0) group.picture.cropped = true;
      group.picture.from = next.lastIndex;
    }
  }
  return [];
}
