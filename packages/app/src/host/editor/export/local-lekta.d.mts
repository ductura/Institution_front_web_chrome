// Types of ./local-lekta.mjs for the host. Keep in step with Lekta's title-page.ts and template-loader.ts.
export type TitleRole =
  | "university" | "faculty" | "study" | "author" | "studentId" | "course" | "title" | "subtitle" | "worktype"
  | "mentor" | "comentor" | "placeyear";
export type TitlePageInput = {
  university?: string; faculty?: string; study?: string; author?: string; studentId?: string; course?: string;
  title?: string; subtitle?: string; workType?: string; mentor?: string; mentorLabel?: string; comentor?: string;
  comentorLabel?: string; place?: string; year?: string;
};
export type TitleLine = {
  role: TitleRole; text: string; group?: number;
  style?: { font?: string; sizePt?: number; bold?: boolean; italic?: boolean; uppercase?: boolean; align?: "left" | "center" | "right" };
};
export type TitlePageModel = { lines: TitleLine[]; missing: string[]; templateId?: string };
export type TitlePageTemplate = {
  id: string; unitId: string; level: string | null;
  marginsCm?: { top: number; right: number; bottom: number; left: number };
  /** Only after ensureTemplatesHeavy. */
  elements: { role: TitleRole; required: boolean; group: number; label?: string; fixedText?: string }[];
  provenance: { status: string; quote?: string };
};
/** The light index: everything but `elements` and `marginsCm`. */
export const TITLE_PAGE_TEMPLATES: readonly Pick<TitlePageTemplate, "id" | "unitId" | "level">[];
export function ensureTemplatesHeavy(): Promise<void>;
export function selectTemplate(unitId: string | null | undefined, level: string): {
  template: TitlePageTemplate | null; provenance: "official" | "derived" | "generic"; levelReused?: boolean;
};
export function buildTitlePage(input: TitlePageInput, template?: TitlePageTemplate): TitlePageModel;
export function writeZip(entries: { name: string; data: Uint8Array }[]): Promise<Uint8Array>;
export function readZip(bytes: Uint8Array): Promise<{ name: string; data: Uint8Array }[]>;
