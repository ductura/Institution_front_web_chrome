// Runs in the page: lists the CSS ties between two CSS modules. A tie is two
// rules of equal weight from different modules that set one property of one
// element to different values; the order of the built chunks, which any new
// stylesheet can change, then decides how the screen looks.
export type Tie = { readonly property: string; readonly wins: string; readonly loses: string };

export function cssTies(): Tie[] {
  type Weight = [number, number, number];
  type Rule = { order: number; selector: string; base: string; pseudo: string; weight: Weight; module: string; style: CSSStyleDeclaration; container: CSSContainerRule[] };
  const MODULE_CLASS = /\.([\w-]{6,8}?)_([_A-Za-z][\w-]*)/g;
  const PSEUDO = /(::[\w-]+(\([^)]*\))?|:(before|after))(?=(:[\w-]+)?$)/;
  const STATE = /:(hover|active|focus-visible|focus-within|focus)(?![\w-])/g;
  const plain = (selector: string) => selector.replace(MODULE_CLASS, ".$2");

  // The product is written left to right, so padding-block-start and padding-top are one property.
  const SIDE: Record<string, string> = { "block-start": "top", "block-end": "bottom", "inline-start": "left", "inline-end": "right" };
  const physical = (property: string) => property
    .replace(/^(padding|margin|inset|border)-((?:block|inline)-(?:start|end))/, (_, box: string, side: string) => (box === "inset" ? "" : `${box}-`) + SIDE[side])
    .replace(/^(min-|max-)?(inline|block)-size$/, (_, limit: string | undefined, axis: string) => (limit ?? "") + (axis === "inline" ? "width" : "height"));

  /** Splits a selector list at the commas outside brackets. */
  const split = (list: string) => {
    const out = [""];
    let depth = 0;
    for (const c of list) {
      if (c === "(" || c === "[") depth++;
      if (c === ")" || c === "]") depth--;
      if (c === "," && depth === 0) out.push("");
      else out[out.length - 1] += c;
    }
    return out.map((s) => s.trim());
  };
  const heavier = (a: Weight, b: Weight) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  const weigh = (selector: string): Weight => {
    const w: Weight = [0, 0, 0];
    let rest = selector.replace(/"[^"]*"/g, '""');
    // Functional pseudo-classes, innermost first: :is/:not/:has weigh as their heaviest argument, :where nothing.
    for (let m; (m = /:([\w-]+)\(([^()]*)\)/.exec(rest)); ) {
      const inner = /^(is|not|has)$/.test(m[1]!) ? split(m[2]!).map(weigh).sort(heavier).pop()! : m[1] === "where" ? [0, 0, 0] : [0, 1, 0];
      w[0] += inner[0]!; w[1] += inner[1]!; w[2] += inner[2]!;
      rest = rest.replace(m[0], "");
    }
    const count = (re: RegExp) => { let n = 0; rest = rest.replace(re, () => { n++; return " "; }); return n; };
    w[1] += count(/\[[^\]]*\]/g);
    w[2] += count(/::[\w-]+|:(before|after)(?![\w-])/g);
    w[0] += count(/#[\w-]+/g);
    w[1] += count(/\.[\w-]+/g) + count(/:[\w-]+/g);
    w[2] += count(/[A-Za-z][\w-]*/g);
    return w;
  };

  const here = new Set([...document.querySelectorAll("[class]")].flatMap((el) => [...el.classList]));
  const rules: Rule[] = [];
  let order = 0;
  const walk = (list: CSSRuleList, container: CSSContainerRule[]) => {
    for (const rule of list) {
      if (rule instanceof CSSStyleRule) {
        order++;
        if (!rule.style.length || !/_[_A-Za-z]/.test(rule.selectorText)) continue;
        for (const selector of split(rule.selectorText)) {
          const classes = [...selector.matchAll(MODULE_CLASS)];
          if (!classes.length || (!/:(is|not|where|has)\(/.test(selector) && !classes.every((c) => here.has(c[0].slice(1))))) continue;
          const pseudo = PSEUDO.exec(selector)?.[0] ?? "";
          const base = pseudo ? selector.replace(pseudo, "") : selector;
          rules.push({ order, selector, base: base === "" || /[\s>+~]$/.test(base) ? `${base}*` : base, pseudo, weight: weigh(selector), module: classes.at(-1)![1]!, style: rule.style, container });
        }
      } else if (rule instanceof CSSMediaRule) { if (matchMedia(rule.conditionText).matches) walk(rule.cssRules, container); }
      else if (rule instanceof CSSContainerRule) walk(rule.cssRules, [...container, rule]);
      else if (rule instanceof CSSSupportsRule) { if (CSS.supports(rule.conditionText)) walk(rule.cssRules, container); }
      else if (rule instanceof CSSLayerBlockRule) throw new Error("css-ties does not know cascade layers yet");
    }
  };
  for (const sheet of document.styleSheets) walk(sheet.cssRules, []);

  const ties = new Map<string, Tie>();
  // Twice: at rest, and with every hover, focus and press rule on.
  for (const state of [":not(*)", ":is(*)"]) {
    const byElement = new Map<Element, Rule[]>();
    for (const rule of rules) for (const el of document.querySelectorAll(rule.base.replace(STATE, state))) {
      const list = byElement.get(el);
      if (list) list.push(rule); else byElement.set(el, [rule]);
    }
    const seen = new Set<string>();
    for (const list of byElement.values()) {
      if (list.length < 2 || list.every((r) => r.module === list[0]!.module)) continue;
      const key = list.map((r) => `${r.order}${r.selector}`).join();
      if (seen.has(key)) continue;
      seen.add(key);
      const top = new Map<string, Rule[]>();
      for (const rule of list) for (const property of rule.style) {
        const slot = `${rule.pseudo}|${physical(property)}|${rule.style.getPropertyPriority(property)}`;
        const now = top.get(slot);
        const c = now ? heavier(rule.weight, now[0]!.weight) : 1;
        if (c > 0) top.set(slot, [rule]); else if (c === 0) now!.push(rule);
      }
      for (const [slot, equal] of top) {
        const [, property, priority] = slot.split("|") as [string, string, string];
        if (!priority && top.has(`${slot}important`)) continue;
        const win = equal.reduce((a, b) => (b.order > a.order ? b : a));
        const value = (r: Rule) => [...r.style].filter((name) => physical(name) === property).map((name) => r.style.getPropertyValue(name)).pop() || r.style.cssText;
        // Inside one module the order is fixed, so only its last rule can win or lose.
        const last = new Map(equal.toSorted((a, b) => a.order - b.order).map((rule) => [rule.module, rule]));
        for (const lose of last.values()) {
          if (lose.module === win.module || value(lose) === value(win)) continue;
          // A container query's rule counts as if its condition held.
          const tie = { property, wins: plain(win.selector), loses: plain(lose.selector) };
          ties.set(JSON.stringify(tie), tie);
        }
      }
    }
  }
  return [...ties.values()];
}
