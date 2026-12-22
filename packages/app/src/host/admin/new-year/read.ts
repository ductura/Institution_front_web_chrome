import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import { failed, invalidInput, type Read } from "../../institution/reads";
import { settleWrite } from "../../shared/actions/write-outcome";
import { isAcademicYear, type PreviewCourse } from "./model";

const PREVIEW = "institution.admin-year-opening-preview.post";
const OPEN = "institution.admin-year-openings.post";

export type Preview = { readonly courses: readonly PreviewCourse[]; readonly sourceYear: string };

/** What opening the year would do, per course of the year before; one attempt, never a retry. An answer for another year is unavailable. */
export async function readPreview(year: string, options: ApiOptions = {}): Promise<Read<Preview>> {
  if (!isAcademicYear(year)) return { kind: "unavailable" };
  let result: ApiResult<typeof PREVIEW>;
  try {
    result = await createApi(options)(PREVIEW, { params: undefined, query: undefined, body: { academicYear: year } });
  } catch {
    return { kind: "unavailable" };
  }
  if (!result.ok) return { kind: failed(result.status) };
  if (result.body.academicYear !== year) return { kind: "unavailable" };
  return { kind: "ok", value: { sourceYear: result.body.sourceYear, courses: result.body.courses.map(({ action, ...rest }) => ({ ...rest, outcome: action })) } };
}

export type OpenOutcome =
  | { kind: "opened"; opened: number }
  | { kind: "forbidden" | "conflict" | "invalid" | "signedOut" | "unavailable" };

/**
 * Carries the chosen courses over. Nothing is "opened" unless the server answers 200 for the same year and
 * for exactly the courses asked for; any other answer is shown as what it is (403, 409, 422).
 */
export async function openYear(year: string, sourceCourseIds: readonly string[], options: ApiOptions = {}): Promise<OpenOutcome> {
  if (!isAcademicYear(year) || sourceCourseIds.length === 0) return { kind: "invalid" };
  const asked = new Set(sourceCourseIds.map((id) => id.toLowerCase()));
  const outcome = await settleWrite(
    () => createApi(options)(OPEN, { params: undefined, query: undefined, body: { academicYear: year, sourceCourseIds: [...sourceCourseIds] } }),
    {
      expected: ({ body }) => {
        const got = body.courses.map((c) => c.sourceCourseId.toLowerCase());
        return body.academicYear === year && got.length === asked.size && new Set(got).size === asked.size && got.every((id) => asked.has(id));
      },
    },
  );
  if (outcome.kind === "done") return { kind: "opened", opened: outcome.result.body.courses.length };
  if (outcome.kind === "unconfirmed") return { kind: "unavailable" };
  switch (outcome.status) {
    case 401: return { kind: "signedOut" };
    case 403: return { kind: "forbidden" };
    case 409: return { kind: "conflict" };
    default: return { kind: outcome.status === 404 || invalidInput(outcome.status) ? "invalid" : "unavailable" };
  }
}

