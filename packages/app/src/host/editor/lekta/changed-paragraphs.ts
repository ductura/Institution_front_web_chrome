// ED-POB-18 (D-9): a Lekta check that reads one paragraph at a time runs only over the paragraphs that changed
// since its last run; the others keep their answers. The check itself stays Lekta's own, unchanged.

type Hit = { readonly paragraphIndex: number };

/**
 * `lint` with its answers kept per paragraph text. Only for a check whose findings in a paragraph depend on that
 * paragraph alone, listed in paragraph order. Only the texts of the last run are kept, so the cache never outgrows
 * the work.
 */
export function byChangedParagraph<H extends Hit>(lint: (paragraphs: string[]) => readonly H[]): (paragraphs: readonly string[]) => H[] {
  let kept = new Map<string, readonly H[]>();
  return (paragraphs) => {
    const next = new Map<string, readonly H[]>();
    const changed: string[] = [];
    for (const text of paragraphs) {
      if (next.has(text)) continue;
      const known = kept.get(text);
      if (!known) changed.push(text);
      next.set(text, known ?? []);
    }
    // The changed paragraphs go to the check together, so a first run costs what it did before.
    if (changed.length > 0) {
      const found = changed.map((): H[] => []);
      for (const hit of lint(changed)) found[hit.paragraphIndex]?.push(hit);
      changed.forEach((text, i) => next.set(text, found[i]!));
    }
    kept = next;
    return paragraphs.flatMap((text, paragraphIndex) => next.get(text)!.map((hit) => ({ ...hit, paragraphIndex })));
  };
}
