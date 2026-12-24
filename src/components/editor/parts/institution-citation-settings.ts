import { createApi, type ApiOptions } from "@/client/api";
import { parseCitationStyle, type CitationStyle } from "@/domain/citation/style";
import fpzgConfig from "../../../../config/faculties/fpzg/citation.json";

const fpzgStyle = parseCitationStyle(fpzgConfig);

export type InstitutionCitationSettings =
  | { kind: "settings"; styleId: string; profileId: string | null; formattingStyle: CitationStyle | null }
  | { kind: "unavailable" };

const UNAVAILABLE: InstitutionCitationSettings = { kind: "unavailable" };

/**
 * The institution's citation style and Lekta profile. A failed read, or an answer without a style, is
 * "unavailable" and never FPZG: the server itself sends the default as an inherited value, so a style named
 * here would be a guess shown as the institution's choice.
 */
export async function readInstitutionCitationSettings(options: ApiOptions = {}): Promise<InstitutionCitationSettings> {
  try {
    const response = await createApi(options)("settings.values.get", {
      params: undefined, query: { level: "institution" }, body: undefined,
    });
    if (!response.ok || response.body.level !== "institution" || response.body.course !== null) return UNAVAILABLE;
    const { values, inherited } = response.body;
    const setting = (key: string) => {
      const explicit = values.find((row) => row.key === key)?.value;
      const fallback = inherited.find((row) => row.key === key)?.value;
      return typeof explicit === "string" && explicit ? explicit
        : typeof fallback === "string" && fallback ? fallback : null;
    };
    const styleId = setting("citation.style");
    if (styleId === null) return UNAVAILABLE;
    return {
      kind: "settings", styleId, profileId: setting("lekta.profile"),
      formattingStyle: styleId === "fpzg" ? fpzgStyle : null,
    };
  } catch {
    return UNAVAILABLE;
  }
}
