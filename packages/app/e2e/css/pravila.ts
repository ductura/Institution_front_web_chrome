// One property of one element has one owner: finds the elements for which two stylesheets give the same property
// different values with equal weight. Which of the two wins then depends only on the order the files were loaded in,
// so the look can differ between two visits. Runs inside the page, so it uses nothing from outside the function.
//
// It does not see rules of a state (:hover, :active, :focus), pseudo-elements, or two rules without a module class:
// the global files are always loaded in one order.

export type Tie = { readonly property: string; readonly element: string; readonly wins: string; readonly loses: string };

export function cssTies(): Tie[] {
  type Weight = [number, number, number];
  type Rule = { selector: string; weight: Weight; order: number; file: string; declarations: [property: string, value: string, important: boolean][] };

  /** Splits a selector list at its top-level commas. */
  const split = (list: string) => {
    const parts = [""];
    let depth = 0;
    let quote = "";
    for (let i = 0; i < list.length; i++) {
      const ch = list[i]!;
      if (ch === "\\") { parts[parts.length - 1] += ch + (list[++i] ?? ""); continue; }
      if (quote) { if (ch === quote) quote = ""; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "(" || ch === "[") depth++;
      else if (ch === ")" || ch === "]") depth--;
      else if (ch === "," && depth === 0) { parts.push(""); continue; }
      parts[parts.length - 1] += ch;
    }
    return parts.map((part) => part.trim()).filter(Boolean);
  };

  const compare = (a: Weight, b: Weight) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  const heaviest = (list: string) => split(list).map(weigh).sort(compare).pop() ?? [0, 0, 0];

  /** The specificity of one selector (Selectors 4 §17). */
  function weigh(selector: string): Weight {
    const weight: Weight = [0, 0, 0];
    const add = (other: Weight) => other.forEach((value, i) => { weight[i]! += value; });
    const name = /^(?:\\.|[\w-]|[^\x00-\x7f])+/;
    let rest = selector;
    const take = (pattern: RegExp) => {
      const found = pattern.exec(rest)?.[0] ?? "";
      rest = rest.slice(found.length);
      return found;
    };
    /** The text between the bracket at the start and its pair. */
    const inside = () => {
      let depth = 0;
      let quote = "";
      for (let i = 0; i < rest.length; i++) {
        const ch = rest[i]!;
        if (ch === "\\") { i++; continue; }
        if (quote) { if (ch === quote) quote = ""; continue; }
        if (ch === '"' || ch === "'") quote = ch;
        else if (ch === "(" || ch === "[") depth++;
        else if ((ch === ")" || ch === "]") && --depth === 0) {
          const text = rest.slice(1, i);
          rest = rest.slice(i + 1);
          return text;
        }
      }
      throw new Error(`Unclosed bracket: ${selector}`);
    };
    while (rest) {
      if (rest[0] === "[") { inside(); weight[1]++; continue; }
      if (rest.startsWith("::")) { take(/^::/); take(name); if (rest[0] === "(") inside(); weight[2]++; continue; }
      const kind = take(/^[#.:]/);
      const word = take(name);
      if (kind === "#") weight[0]++;
      else if (kind === ".") weight[1]++;
      else if (kind === ":") {
        const argument = rest[0] === "(" ? inside() : null;
        if (word === "where") continue;
        if (argument !== null && ["is", "not", "has"].includes(word)) { add(heaviest(argument)); continue; }
        weight[1]++;
        const of = argument === null ? null : / of (.+)$/.exec(argument);
        if (of) add(heaviest(of[1]!));
      } else if (word) weight[2]++;
      else rest = rest.slice(1);
    }
    return weight;
  }

  // The build names a module's class with the file's mark, "x6Mv6q_seg"; a rule without one is of a global file.
  const fileOf = (selector: string) =>
    [...new Set([...selector.matchAll(/\.([\w-]{6})_[\w-]+/g)].map((match) => match[1]!))].join("+") || "global";
  const GROUPS = ["margin", "padding", "font", "gap", "inset", "border", "border-radius", "border-color", "border-width",
    "border-style", "border-top", "border-bottom", "border-left", "border-right", "background", "outline", "overflow", "flex",
    "white-space", "text-decoration", "transition", "animation", "margin-inline", "margin-block", "padding-inline", "padding-block"];

  const rules: Rule[] = [];
  let order = 0;
  const read = (list: CSSRuleList) => {
    for (const rule of list) {
      if (rule instanceof CSSMediaRule) { if (matchMedia(rule.conditionText).matches) read(rule.cssRules); }
      else if (rule instanceof CSSSupportsRule) { if (CSS.supports(rule.conditionText)) read(rule.cssRules); }
      else if (rule instanceof CSSStyleRule) {
        order++;
        const { style } = rule;
        // A shorthand written with var() has empty longhands; its own text then stands for each of them.
        const whole = GROUPS.map((group) => style.getPropertyValue(group)).filter((value) => value.includes("var(")).join(" / ");
        const declarations = [...style].filter((property) => !property.startsWith("--"))
          .map((property): Rule["declarations"][number] =>
            [property, style.getPropertyValue(property) || whole, style.getPropertyPriority(property) !== ""]);
        if (declarations.length === 0) continue;
        for (const selector of split(rule.selectorText)) {
          if (/::|:(before|after|hover|active|focus|focus-visible|focus-within)\b/.test(selector)) continue;
          rules.push({ selector, weight: weigh(selector), order, file: fileOf(selector), declarations });
        }
      }
    }
  };
  for (const sheet of document.styleSheets) {
    if (!sheet.media.mediaText || matchMedia(sheet.media.mediaText).matches) read(sheet.cssRules);
  }

  const onElement = new Map<Element, Rule[]>();
  for (const rule of rules) {
    for (const element of document.querySelectorAll(rule.selector)) {
      const own = onElement.get(element);
      if (own) own.push(rule); else onElement.set(element, [rule]);
    }
  }

  /** The value with its var() filled in, so "0" and "var(--field-min, 0)" count as the same. */
  const filled = (value: string, computed: CSSStyleDeclaration) => {
    let text = value;
    for (let i = 0; i < 20 && text.includes("var("); i++) {
      text = text.replace(/var\(\s*(--[\w-]+)\s*(?:,((?:[^()]|\((?:[^()]|\([^()]*\))*\))*))?\)/g,
        (_, property: string, fallback?: string) => computed.getPropertyValue(property) || (fallback ?? "").trim());
    }
    return text.replace(/\s+/g, " ").replace(/\b0px\b/g, "0").trim();
  };

  const ties = new Map<string, Tie>();
  for (const [element, own] of onElement) {
    if (element.getClientRects().length === 0) continue;
    const claims = new Map<string, { rule: Rule; value: string; important: boolean }[]>();
    for (const rule of own) {
      for (const [property, value, important] of rule.declarations) {
        const list = claims.get(property);
        if (list) list.push({ rule, value, important }); else claims.set(property, [{ rule, value, important }]);
      }
    }
    for (const [property, list] of claims) {
      if (list.length < 2) continue;
      list.sort((a, b) => Number(a.important) - Number(b.important) || compare(a.rule.weight, b.rule.weight) || a.rule.order - b.rule.order);
      const winner = list.pop()!;
      for (const other of list) {
        if (other.important !== winner.important || compare(other.rule.weight, winner.rule.weight) !== 0) continue;
        if (other.rule.file === winner.rule.file || other.value === winner.value) continue;
        const computed = getComputedStyle(element);
        if (filled(other.value, computed) === filled(winner.value, computed)) continue;
        const tie: Tie = {
          property,
          element: `${element.tagName.toLowerCase()}.${element.getAttribute("class") ?? ""}`,
          wins: `${winner.rule.selector} { ${winner.value} }`,
          loses: `${other.rule.selector} { ${other.value} }`,
        };
        ties.set([property, tie.wins, tie.loses].join("|"), tie);
      }
    }
  }
  return [...ties.values()];
}
