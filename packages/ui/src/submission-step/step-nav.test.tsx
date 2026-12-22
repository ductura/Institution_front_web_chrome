import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { StepNav } from "./index";

it.each([1, 2, 3, 4, 5] as const)("keeps step %i descriptive and compacts only the receipt", current => {
  const markup = renderToStaticMarkup(<StepNav current={current} />);
  expect(markup).toContain('aria-label="Koraci predaje"');
  expect(markup).not.toMatch(/<(a|button)\b|tabindex=/i);
  const items = markup.match(/<li\b[^>]*>.*?<\/li>/g) ?? [];
  expect(items.map(item => item.replace(/<.*?>/g, ""))).toEqual([
    "1 Tekst", "2 Izjava", "3 Prije predaje", "4 Predaja", "5 Potvrda",
  ]);
  expect(items.filter(item => item.includes('aria-current="step"'))).toEqual([items[current - 1]]);
  expect(markup.includes("data-receipt")).toBe(current === 5);
  expect(items.filter(item => item.includes("<span"))).toHaveLength(current === 5 ? 5 : 0);
  expect(items[4]?.replace(/<.*?>/g, "")).toBe("5 Potvrda");
});
