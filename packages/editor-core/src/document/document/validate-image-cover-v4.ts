/**
 * The image (contract v4 §5.2) and the cover (§7) of document v4, for
 * `validateDocumentV4`. The caller checks the block's keys and id; these
 * check the fields. Nothing is repaired, and a valid value is copied from
 * known fields only.
 */

import { isPlainObject } from "../json";
import {
  CHART_KINDS,
  CHART_REGRESSIONS,
  IMAGE_GROUP_COLUMNS,
  IMAGE_USAGE_RIGHTS,
  MAX_FIGURE_TEXT_CODE_POINTS,
  MAX_IMAGE_ALT_CODE_POINTS,
  MAX_IMAGE_LICENSE_CODE_POINTS,
  MAX_TABLE_CELLS,
  isCrossReferenceTarget,
  isSourceId,
  type ChartKind,
  type ChartSource,
  type CoverV4,
  type ImageCrop,
  type ImageGroup,
  type ImageNode,
  type NodeId,
} from "./schema";
import { validateImageAnnotations, validateImageScale } from "./validate-image-annotations-v5";
import { checkUnknownFields } from "./validate-sources";
import { figureTexts, flag, isInteger, tidy, type Raw } from "./validate-table-v4";
import type { ValidationError } from "./validate";

export const IMAGE_FIELDS = new Set([
  "type",
  "id",
  "attachmentId",
  "attachmentSha256",
  "crop",
  "widthPercent",
  "align",
  "landscape",
  "title",
  "source",
]);
/** The image of document v5: v4, the alternative text, the text beside it and the table of a chart. */
export const IMAGE_FIELDS_V5 = new Set([...IMAGE_FIELDS, "alt", "wrap", "chartSource", "usageRight", "group", "license", "scale", "annotations"]);
const GROUP_FIELDS = new Set(["id", "columns", "title"]);
const CHART_SOURCE_FIELDS = new Set(["kind", "tableId", "tableSha256", "errorColumns", "regression"]);
export const COVER_FIELDS =new Set(["study", "place", "date"]);
const CROP_FIELDS = new Set(["left", "right", "top", "bottom"]);
const SHA256 = /^[0-9a-f]{64}$/;
const ALIGNMENTS = ["left", "center", "right"] as const;

export const MAX_CROP_PERCENT = 45;
export const MIN_IMAGE_WIDTH_PERCENT = 20;
export const MAX_COVER_STUDY_CODE_POINTS = 200;
export const MAX_COVER_PLACE_CODE_POINTS = 100;
export const MAX_COVER_DATE_CODE_POINTS = 50;

/** §5.2. The attachment is both fields or neither; a crop needs the attachment. */
export function validateImage(
  raw: Raw,
  path: string,
  id: NodeId | null,
  errors: ValidationError[],
): ImageNode | null {
  const before = errors.length;
  const hasId = Object.hasOwn(raw, "attachmentId");
  const hasSha = Object.hasOwn(raw, "attachmentSha256");
  const attachmentOk =
    hasId === hasSha &&
    (!hasId || (isSourceId(raw.attachmentId) && typeof raw.attachmentSha256 === "string" && SHA256.test(raw.attachmentSha256)));
  if (!attachmentOk) errors.push({ path: `${path}.attachmentId`, code: "IMAGE_ATTACHMENT_INVALID" });
  const crop = Object.hasOwn(raw, "crop") ? validateCrop(raw.crop, `${path}.crop`, hasId && hasSha, errors) : undefined;
  if (!isInteger(raw.widthPercent, MIN_IMAGE_WIDTH_PERCENT, 100)) {
    errors.push({ path: `${path}.widthPercent`, code: "IMAGE_LAYOUT_INVALID" });
  }
  if (!(ALIGNMENTS as readonly unknown[]).includes(raw.align)) {
    errors.push({ path: `${path}.align`, code: "IMAGE_LAYOUT_INVALID" });
  }
  const landscape = flag(raw, "landscape", path, errors);
  const texts = figureTexts(raw, path, errors);
  // These four reach here only from v5: the caller refuses the keys in v4.
  const alt = Object.hasOwn(raw, "alt")
    ? tidy(raw, "alt", path, MAX_IMAGE_ALT_CODE_POINTS, "IMAGE_ALT_INVALID", errors)
    : {};
  // A centred picture leaves no side for text, and one on a landscape page stands alone.
  const hasWrap = Object.hasOwn(raw, "wrap");
  if (hasWrap && (raw.wrap !== true || raw.align === "center" || raw.landscape === true)) {
    errors.push({ path: `${path}.wrap`, code: "IMAGE_WRAP_INVALID" });
  }
  const chartSource = Object.hasOwn(raw, "chartSource")
    ? validateChartSource(raw.chartSource, `${path}.chartSource`, errors)
    : null;
  const usageRight = IMAGE_USAGE_RIGHTS.find((right) => right === raw.usageRight);
  if (Object.hasOwn(raw, "usageRight") && !usageRight) {
    errors.push({ path: `${path}.usageRight`, code: "IMAGE_USAGE_RIGHT_INVALID" });
  }
  const group = Object.hasOwn(raw, "group") ? validateGroup(raw.group, `${path}.group`, errors) : null;
  const license = Object.hasOwn(raw, "license")
    ? tidy(raw, "license", path, MAX_IMAGE_LICENSE_CODE_POINTS, "IMAGE_LICENSE_INVALID", errors)
    : {};
  // Scale and marks belong to a file: without one they have nothing to lie on.
  let scale = null;
  if (Object.hasOwn(raw, "scale")) {
    if (!hasId) errors.push({ path: `${path}.scale`, code: "IMAGE_SCALE_INVALID" });
    else scale = validateImageScale(raw.scale, `${path}.scale`, errors);
  }
  let annotations = null;
  if (Object.hasOwn(raw, "annotations")) {
    if (!hasId) errors.push({ path: `${path}.annotations`, code: "IMAGE_ANNOTATIONS_INVALID" });
    else annotations = validateImageAnnotations(raw.annotations, `${path}.annotations`, scale, errors);
  }
  // Pictures that stand side by side leave no side for text.
  if (group && hasWrap) errors.push({ path: `${path}.wrap`, code: "IMAGE_WRAP_INVALID" });
  if (id === null || errors.length > before) return null;
  return {
    type: "image",
    id,
    widthPercent: raw.widthPercent as number,
    align: raw.align as ImageNode["align"],
    landscape,
    ...(hasId ? { attachmentId: raw.attachmentId as string, attachmentSha256: raw.attachmentSha256 as string } : {}),
    ...(crop ? { crop } : {}),
    ...texts,
    ...alt,
    ...(hasWrap ? { wrap: true as const } : {}),
    ...(chartSource ? { chartSource } : {}),
    ...(usageRight ? { usageRight } : {}),
    ...(group ? { group } : {}),
    ...license,
    ...(scale ? { scale } : {}),
    ...(annotations ? { annotations } : {}),
  };
}

/** Contract v5 §2.7.2: the group id, two or three columns and an optional title of the whole figure. */
function validateGroup(value: unknown, path: string, errors: ValidationError[]): ImageGroup | null {
  if (!isPlainObject(value)) {
    errors.push({ path, code: "IMAGE_GROUP_INVALID" });
    return null;
  }
  checkUnknownFields(value, GROUP_FIELDS, path, errors);
  const { id } = value;
  const columns = IMAGE_GROUP_COLUMNS.find((n) => n === value.columns);
  if (!isSourceId(id) || !columns) {
    errors.push({ path, code: "IMAGE_GROUP_INVALID" });
    return null;
  }
  const title = tidy(value, "title", path, MAX_FIGURE_TEXT_CODE_POINTS, "IMAGE_GROUP_INVALID", errors);
  return { id, columns, ...title };
}

/** Contract v5 §2.7: three fields, and `errorColumns` and `regression` where the kind takes them. Whether the document still holds the table is not checked. */
function validateChartSource(raw: unknown, path: string, errors: ValidationError[]): ChartSource | null {
  if (!isPlainObject(raw)) {
    errors.push({ path, code: "IMAGE_CHART_SOURCE_INVALID" });
    return null;
  }
  checkUnknownFields(raw, CHART_SOURCE_FIELDS, path, errors);
  const { kind, tableId, tableSha256 } = raw;
  if (
    !(CHART_KINDS as readonly unknown[]).includes(kind) || !isCrossReferenceTarget(tableId) ||
    typeof tableSha256 !== "string" || !SHA256.test(tableSha256)
  ) {
    errors.push({ path, code: "IMAGE_CHART_SOURCE_INVALID" });
    return null;
  }
  const extra: Pick<ChartSource, "errorColumns" | "regression"> = {};
  if (Object.hasOwn(raw, "errorColumns")) {
    const columns = raw.errorColumns;
    if (kind === "pie" || !isColumnList(columns)) {
      errors.push({ path, code: "IMAGE_CHART_SOURCE_INVALID" });
      return null;
    }
    extra.errorColumns = [...columns];
  }
  if (Object.hasOwn(raw, "regression")) {
    const regression = CHART_REGRESSIONS.find((known) => known === raw.regression);
    if (kind !== "scatter" || !regression) {
      errors.push({ path, code: "IMAGE_CHART_SOURCE_INVALID" });
      return null;
    }
    extra.regression = regression;
  }
  return { kind: kind as ChartKind, tableId, tableSha256, ...extra };
}

/** Distinct column indexes of a table, at least one. */
function isColumnList(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= MAX_TABLE_CELLS &&
    value.every((column) => isInteger(column, 0, MAX_TABLE_CELLS - 1)) &&
    new Set(value).size === value.length
  );
}

function validateCrop(
  raw: unknown,
  path: string,
  hasAttachment: boolean,
  errors: ValidationError[],
): ImageCrop | undefined {
  if (!isPlainObject(raw) || !hasAttachment) {
    errors.push({ path, code: "IMAGE_CROP_INVALID" });
    return undefined;
  }
  checkUnknownFields(raw, CROP_FIELDS, path, errors);
  const sides = ["left", "right", "top", "bottom"] as const;
  const keys = Object.keys(raw);
  const ok =
    keys.length === sides.length &&
    sides.every((side) => isInteger(raw[side], 0, MAX_CROP_PERCENT)) &&
    sides.some((side) => raw[side] !== 0);
  if (!ok) {
    errors.push({ path, code: "IMAGE_CROP_INVALID" });
    return undefined;
  }
  return { top: raw.top as number, left: raw.left as number, right: raw.right as number, bottom: raw.bottom as number };
}

/** §7. At least one field; each tidy text within its limit. */
export function validateCover(raw: unknown, path: string, errors: ValidationError[]): CoverV4 | undefined {
  if (!isPlainObject(raw) || Object.keys(raw).length === 0) {
    errors.push({ path, code: "COVER_INVALID" });
    return undefined;
  }
  checkUnknownFields(raw, COVER_FIELDS, path, errors);
  const before = errors.length;
  const cover = {
    ...tidy(raw, "study", path, MAX_COVER_STUDY_CODE_POINTS, "COVER_FIELD_INVALID", errors),
    ...tidy(raw, "place", path, MAX_COVER_PLACE_CODE_POINTS, "COVER_FIELD_INVALID", errors),
    ...tidy(raw, "date", path, MAX_COVER_DATE_CODE_POINTS, "COVER_FIELD_INVALID", errors),
  };
  return errors.length > before ? undefined : cover;
}
