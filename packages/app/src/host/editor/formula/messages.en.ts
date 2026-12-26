import type { FormulaDialogText } from "./messages.hr.ts";

const place = (key: string) => key.split("x").map(Number) as [number, number];

export const formulaDialogEn: FormulaDialogText = {
  title: "Formula",
  inlineTitle: "Inline formula",
  chemTitle: "Chemical formula",
  previewLabel: "Formula preview",
  previewEmpty: "Choose a shape or a ready formula. This is how it will look in your work.",
  tabsLabel: "What to add",
  tabs: {
    basic: "Basics", sums: "Sums and integrals", matrices: "Matrices and systems",
    signs: "Letters and signs", science: "Chemistry and units", ready: "Ready",
  },
  signGroups: { greek: "Greek letters", signs: "Signs" },
  intoField: (label) => `Goes into the field: ${label}`,
  intoFormula: "Goes into the formula",
  templateNames: {
    fraction: "fraction", power: "power", index: "index", root: "root", brackets: "brackets", absolute: "absolute value",
    accent: "mark above", func: "function", log: "logarithm", binomial: "binomial", text: "plain text",
    sum: "sum", product: "product", integral: "integral", indefinite: "indefinite integral", limit: "limit",
    derivative: "derivative", partial: "partial derivative",
    matrix: "2×2 matrix", matrix3: "3×3 matrix", determinant: "determinant", system: "system of equations",
    piecewise: "piecewise function", aligned: "aligned equations", calculation: "step-by-step calculation",
    chem: "chemical formula", reaction: "reaction", equilibrium: "equilibrium reaction", quantity: "number and unit",
  },
  shapeNames: {
    fraction: "Fraction", derivative: "Derivative", root: "Root", script: "Power and index", brackets: "Brackets", accent: "Mark above",
    func: "Function", log: "Logarithm", limit: "Limit", binomial: "Binomial", text: "Plain text", sum: "Sum or product",
    integral: "Integral", matrix: "Matrix", cases: "System", aligned: "Aligned equations", calculation: "Step-by-step calculation", reaction: "Reaction",
    substance: "Chemical formula", quantity: "Number and unit",
  },
  signNames: {
    alpha: "alpha", beta: "beta", gamma: "gamma", delta: "delta", varepsilon: "epsilon", zeta: "zeta", eta: "eta", theta: "theta",
    iota: "iota", kappa: "kappa", lambda: "lambda", mu: "mu", nu: "nu", xi: "xi", pi: "pi", rho: "rho", sigma: "sigma", tau: "tau",
    upsilon: "upsilon", varphi: "phi", chi: "chi", psi: "psi", omega: "omega",
    Gamma: "capital gamma", Delta: "capital delta", Theta: "capital theta", Lambda: "capital lambda", Xi: "capital xi", Pi: "capital pi",
    Sigma: "capital sigma", Phi: "capital phi", Psi: "capital psi", Omega: "capital omega",
    pm: "plus or minus", cdot: "times (dot)", times: "times (cross)", div: "divided by", neq: "not equal", approx: "approximately equal",
    equiv: "identical", sim: "similar", leq: "less than or equal", geq: "greater than or equal", ll: "much less", gg: "much greater",
    propto: "proportional", infty: "infinity", partial: "partial", nabla: "nabla", in: "is an element", notin: "is not an element",
    subset: "subset", cup: "union", cap: "intersection", emptyset: "empty set", forall: "for all", exists: "there exists",
    to: "tends to", Rightarrow: "implies", Leftrightarrow: "if and only if", perp: "perpendicular", parallel: "parallel", angle: "angle",
    dots: "three dots", "%": "percent",
  },
  readyNames: {
    mean: "Arithmetic mean", deviation: "Standard deviation", zscore: "z-score", interval: "Confidence interval",
    pearson: "Pearson coefficient", chi: "Chi-squared", ttest: "t-test", regression: "Linear regression",
    normal: "Normal distribution", bayes: "Bayes' formula", quadratic: "Quadratic equation", pythagoras: "Pythagorean theorem",
    interest: "Compound interest", percent: "Percentage",
  },
  fields: {
    fraction: { num: { label: "Numerator", example: "a+b" }, den: { label: "Denominator", example: "2" } },
    derivative: { fn: { label: "Function", example: "f" }, var: { label: "With respect to", example: "x" } },
    root: { deg: { label: "Degree", example: "3" }, body: { label: "Under the root", example: "x+1" } },
    script: { base: { label: "Base", example: "x" }, sub: { label: "Index (below)", example: "i" }, sup: { label: "Power (above)", example: "2" } },
    brackets: { body: { label: "Inside the brackets", example: "a+b" } },
    accent: { body: { label: "Letter", example: "x" } },
    func: { arg: { label: "Argument", example: "x" } },
    log: { base: { label: "Base", example: "10" }, arg: { label: "Argument", example: "x" } },
    limit: { var: { label: "Variable", example: "x" }, to: { label: "Tends to", example: "0" }, body: { label: "Expression", example: "f(x)" } },
    binomial: { top: { label: "Top", example: "n" }, bottom: { label: "Bottom", example: "k" } },
    text: { body: { label: "Text", example: "if" } },
    sum: { from: { label: "From", example: "i=1" }, to: { label: "To", example: "n" }, body: { label: "Expression", example: "x_i" } },
    integral: { from: { label: "From", example: "0" }, to: { label: "To", example: "1" }, body: { label: "Expression", example: "x^2" }, var: { label: "With respect to", example: "x" } },
    reaction: { from: { label: "Before the arrow", example: "2H2 + O2" }, over: { label: "Above the arrow", example: "t" }, to: { label: "After the arrow", example: "2H2O" } },
    substance: { body: { label: "Substance", example: "H2SO4" } },
    quantity: { number: { label: "Number", example: "9.81" }, unit: { label: "Unit", example: "m/s^2" } },
  },
  countedField: (shape, key) => {
    if (shape === "matrix") { const [r, c] = place(key); return { label: `Row ${r}, column ${c}` }; }
    const row = Number(key.slice(1));
    if (shape === "cases") return key.startsWith("c") ? { label: `Condition ${row}`, example: "x > 0" } : { label: `Expression ${row}`, example: "x+y=1" };
    if (shape === "aligned") {
      if (key.startsWith("t")) return { label: `Text after row ${row}`, example: "which gives" };
      return key.startsWith("l") ? { label: `Row ${row}, left`, example: "x" } : { label: `Row ${row}, right`, example: "2y+1" };
    }
    return key === "left" ? { label: "What you calculate", example: "F" } : { label: `Step ${row}`, example: row === 1 ? "m a" : "12" };
  },
  controls: {
    kind: "Type", degree: "With a degree", sup: "Power", sub: "Index", partial: "Partial", order: "Order",
    limits: "With limits", rows: "Rows", cols: "Columns", steps: "Steps", conditions: "With conditions", numbers: "Step numbers", text: "Text between rows",
    arrow: "Arrow", over: "Condition above the arrow", fewer: (what) => `${what}: fewer`, more: (what) => `${what}: more`,
  },
  choices: {
    round: "( ) round", square: "[ ] square", curly: "{ } curly", bars: "| | bars", norm: "‖ ‖ double bars",
    bar: "bar (mean)", vec: "arrow (vector)", hat: "hat (estimate)", tilde: "tilde", dot: "dot", ddot: "two dots", overline: "long bar",
    sum: "sum", prod: "product", int: "single", iint: "double", iiint: "triple", oint: "closed",
    pmatrix: "( ) round", bmatrix: "[ ] square", vmatrix: "| | determinant", Bmatrix: "{ } curly", matrix: "no brackets",
    "->": "→ one way", "<=>": "⇌ equilibrium", "<-": "← reversed",
    sin: "sin", cos: "cos", tan: "tan", cot: "cot", arcsin: "arcsin", arccos: "arccos", arctan: "arctan", ln: "ln", exp: "exp",
  },
  units: "Common units",
  balanced: "Both sides hold the same atoms and charge. This is a help with checking, not a grade.",
  unbalanced: (differences) => `The sides differ: ${differences.join("; ")}. This is a help with checking, not a grade.`,
  difference: (what, left, right) => `${what || "charge"} left ${left}, right ${right}`,
  parts: "Parts of the formula",
  continueAfter: "Continue after this part",
  nextBlank: "Next blank",
  blanks: (count) => `${count} ${count === 1 ? "blank" : "blanks"} left`,
  undo: "Undo",
  clear: "Clear",
  source: "Write or correct the text yourself",
  field: "Formula text (LaTeX)",
  placeholder: "e.g. \\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i",
  counter: (length, max) => `${length} of ${max} characters`,
  placeLabel: "Place in your work",
  placeBlock: "On its own line",
  placeInline: "Within a sentence",
  blockOnly: "A step-by-step calculation can only stand on its own line.",
  broken: "Check the formula syntax. Your input is still here.",
  tooLong: (length, max) => `The formula has ${length} characters. The limit is ${max}.`,
  refused: "Could not save the formula. Check your input and try again.",
  confirm: "Confirm",
  cancel: "Cancel",
  close: "Close",
  wordWaiting: "The Word file uses the last submitted version.",
};
