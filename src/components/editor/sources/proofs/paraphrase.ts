import { normalizeQuote, SCAN_TEXT_MIN } from "./quote-match";

export type ParaphraseResult = "short" | "unavailable" | "close" | "inconclusive";

// Look for seven words in order, allowing one intervening word on either
// side. Never combine distant fragments or count repeated filler as evidence.
const WORDS = 7;
const VARIETY = 5;

function words(text: string): string[] {
  return normalizeQuote(text.normalize("NFC")).match(/\p{L}+/gu) ?? [];
}

function* phrases(tokens: string[]) {
  for (let start = 0; start + WORDS <= tokens.length; start++) {
    const span = tokens.slice(start, start + WORDS + 1);
    yield span.slice(0, WORDS);
    if (span.length > WORDS) {
      for (let gap = 1; gap < WORDS; gap++) {
        yield span.filter((_, index) => index !== gap);
      }
    }
  }
}

/** Only an advisory about wording. No score, excerpts or judgement of meaning. */
export function checkParaphrase(sentence: string, page: string): ParaphraseResult {
  const candidates = new Set<string>();
  for (const phrase of phrases(words(sentence))) {
    if (new Set(phrase).size >= VARIETY) candidates.add(phrase.join(" "));
  }
  if (!candidates.size) return "short";
  const source = words(page);
  if (source.length < WORDS || source.join(" ").length < SCAN_TEXT_MIN) return "unavailable";
  for (const phrase of phrases(source)) {
    if (candidates.has(phrase.join(" "))) return "close";
  }
  return "inconclusive";
}
