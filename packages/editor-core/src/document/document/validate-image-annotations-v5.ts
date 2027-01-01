/**
 * The scale and the marks of a v5 picture (srv contract v5 §2.28, §2.29), read
 * as the server reads them. Places are ten-thousandths of the whole picture
 * from its top left, so a crop changes none of them. Nothing is repaired.
 */

import { isAllowedTrimmedText } from "./forbidden";
import { isPlainObject } from "../json";
import {
  IMAGE_SCALE_UNITS,
  MAX_IMAGE_ANNOTATIONS,
  MAX_IMAGE_ANNOTATION_TEXT_CODE_POINTS,
  MAX_IMAGE_DIMENSION_TEXT_CODE_POINTS,
  MAX_IMAGE_SCALE_WIDTH,
  isDocumentColor,
  type ImageAnnotation,
  type ImageBox,
  type ImagePoint,
  type ImageScale,
} from "./schema";
import { checkUnknownFields } from "./validate-sources";
import { isInteger } from "./validate-table-v4";
import type { ValidationError } from "./validate";

const PLACE_UNITS = 10_000;
const MIN_BOX_SIDE = 100;
const MAX_MARK_NUMBER = 99;
const SCALE_FIELDS = new Set(["width", "unit"]);
const POINT_FIELDS = new Set(["x", "y"]);
const BOX_FIELDS = new Set(["x", "y", "width", "height"]);
/** The fields of each kind, beside `kind` and `color`. */
const KIND_FIELDS = {
  arrow: ["from", "to"],
  number: ["at", "value"],
  text: ["at", "text"],
  dimension: ["from", "to", "text"],
  scaleBar: ["at", "length"],
  detail: ["source", "target"],
} as const;

export function validateImageScale(raw: unknown, path: string, errors: ValidationError[]): ImageScale | null {
  if (isPlainObject(raw)) {
    checkUnknownFields(raw, SCALE_FIELDS, path, errors);
    const unit = IMAGE_SCALE_UNITS.find((known) => known === raw.unit);
    if (unit && isInteger(raw.width, 1, MAX_IMAGE_SCALE_WIDTH)) return { width: raw.width, unit };
  }
  errors.push({ path, code: "IMAGE_SCALE_INVALID" });
  return null;
}

/** 1 to 40 marks in the order they are drawn; `scale` is the valid scale of the same picture, if it has one. */
export function validateImageAnnotations(
  raw: unknown,
  path: string,
  scale: ImageScale | null,
  errors: ValidationError[],
): ImageAnnotation[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_IMAGE_ANNOTATIONS) {
    errors.push({ path, code: "IMAGE_ANNOTATIONS_INVALID" });
    return null;
  }
  const marks = Array.from(raw, (item: unknown, i) => annotation(item, `${path}[${i}]`, scale, errors));
  return marks.every((mark) => mark !== null) ? (marks as ImageAnnotation[]) : null;
}

function annotation(raw: unknown, path: string, scale: ImageScale | null, errors: ValidationError[]): ImageAnnotation | null {
  const refuse = () => {
    errors.push({ path, code: "IMAGE_ANNOTATION_INVALID" });
    return null;
  };
  if (!isPlainObject(raw) || typeof raw.kind !== "string" || !Object.hasOwn(KIND_FIELDS, raw.kind)) return refuse();
  const kind = raw.kind as keyof typeof KIND_FIELDS;
  checkUnknownFields(raw, new Set(["kind", "color", ...KIND_FIELDS[kind]]), path, errors);
  const { color } = raw;
  if (!isDocumentColor(color)) return refuse();
  const point = (key: string) => readPoint(raw[key], `${path}.${key}`, errors);
  switch (kind) {
    case "arrow": {
      const from = point("from");
      const to = point("to");
      return from && to && !samePoint(from, to) ? { kind, color, from, to } : refuse();
    }
    case "number": {
      const at = point("at");
      return at && isInteger(raw.value, 1, MAX_MARK_NUMBER) ? { kind, color, at, value: raw.value } : refuse();
    }
    case "text": {
      const at = point("at");
      return at && isAllowedTrimmedText(raw.text, MAX_IMAGE_ANNOTATION_TEXT_CODE_POINTS)
        ? { kind, color, at, text: raw.text }
        : refuse();
    }
    case "dimension": {
      const from = point("from");
      const to = point("to");
      return from && to && !samePoint(from, to) && isAllowedTrimmedText(raw.text, MAX_IMAGE_DIMENSION_TEXT_CODE_POINTS)
        ? { kind, color, from, to, text: raw.text }
        : refuse();
    }
    case "scaleBar": {
      const at = point("at");
      return at && scale && isInteger(raw.length, 1, scale.width) ? { kind, color, at, length: raw.length } : refuse();
    }
    case "detail": {
      const source = readBox(raw.source, `${path}.source`, errors);
      const target = readBox(raw.target, `${path}.target`, errors);
      return source && target ? { kind, color, source, target } : refuse();
    }
  }
}

const samePoint = (a: ImagePoint, b: ImagePoint) => a.x === b.x && a.y === b.y;

function readPoint(raw: unknown, path: string, errors: ValidationError[]): ImagePoint | null {
  if (!isPlainObject(raw)) return null;
  checkUnknownFields(raw, POINT_FIELDS, path, errors);
  const { x, y } = raw;
  return isInteger(x, 0, PLACE_UNITS) && isInteger(y, 0, PLACE_UNITS) ? { x, y } : null;
}

/** A box lies inside the picture, each side at least a hundredth of it. */
function readBox(raw: unknown, path: string, errors: ValidationError[]): ImageBox | null {
  if (!isPlainObject(raw)) return null;
  checkUnknownFields(raw, BOX_FIELDS, path, errors);
  const { x, y, width, height } = raw;
  return isInteger(x, 0, PLACE_UNITS - MIN_BOX_SIDE) && isInteger(y, 0, PLACE_UNITS - MIN_BOX_SIDE) &&
    isInteger(width, MIN_BOX_SIDE, PLACE_UNITS - x) && isInteger(height, MIN_BOX_SIDE, PLACE_UNITS - y)
    ? { x, y, width, height }
    : null;
}
