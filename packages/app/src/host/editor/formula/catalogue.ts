/** ED-FORMULA-PROZOR: what the formula dialog offers, by tab. Names are in the message files under the same ids. */
import { buildShape, type ShapeId, type ShapeOptions } from "./shapes.ts";

export type ShapeOffer = { readonly id: OfferId; readonly shape: ShapeId; readonly opts: ShapeOptions };
export type Sign = { readonly id: SignId; readonly sign: string; readonly tex: string };

const SHAPE_OFFERS = {
  basic: [
    ["fraction", "fraction", {}],
    ["power", "script", { sup: true, sub: false }],
    ["index", "script", { sup: false, sub: true }],
    ["root", "root", { degree: false }],
    ["brackets", "brackets", { kind: "round" }],
    ["absolute", "brackets", { kind: "bars" }],
    ["accent", "accent", { kind: "bar" }],
    ["func", "func", { fn: "sin" }],
    ["log", "log", {}],
    ["binomial", "binomial", {}],
    ["text", "text", {}],
  ],
  sums: [
    ["sum", "sum", { kind: "sum", limits: true }],
    ["product", "sum", { kind: "prod", limits: true }],
    ["integral", "integral", { kind: "int", limits: true }],
    ["indefinite", "integral", { kind: "int", limits: false }],
    ["limit", "limit", {}],
    ["derivative", "derivative", { partial: false, order: 1 }],
    ["partial", "derivative", { partial: true, order: 1 }],
  ],
  matrices: [
    ["matrix", "matrix", { env: "pmatrix", rows: 2, cols: 2 }],
    ["matrix3", "matrix", { env: "pmatrix", rows: 3, cols: 3 }],
    ["determinant", "matrix", { env: "vmatrix", rows: 2, cols: 2 }],
    ["system", "cases", { rows: 2, conditions: false }],
    ["piecewise", "cases", { rows: 2, conditions: true }],
    ["aligned", "aligned", { rows: 2, text: false }],
    ["calculation", "calculation", { rows: 2, numbers: true }],
  ],
  science: [
    ["chem", "substance", {}],
    ["reaction", "reaction", { arrow: "->", over: false }],
    ["equilibrium", "reaction", { arrow: "<=>", over: false }],
    ["quantity", "quantity", {}],
  ],
} as const satisfies Record<string, readonly (readonly [string, ShapeId, ShapeOptions])[]>;

export type ShapeTab = keyof typeof SHAPE_OFFERS;
export type OfferId = (typeof SHAPE_OFFERS)[ShapeTab][number][0];

export const TABS = ["basic", "sums", "matrices", "signs", "science", "ready"] as const;
export type FormulaTab = (typeof TABS)[number];

export const offersOf = (tab: ShapeTab): ShapeOffer[] => SHAPE_OFFERS[tab].map(([id, shape, opts]) => ({ id, shape, opts }));
export const isShapeTab = (tab: FormulaTab): tab is ShapeTab => tab in SHAPE_OFFERS;
/** The tab a part comes from, so that its formula opens where more of the same is. */
export const tabOfShape = (id: ShapeId | undefined): FormulaTab =>
  (Object.keys(SHAPE_OFFERS) as ShapeTab[]).find((tab) => SHAPE_OFFERS[tab].some(([, shape]) => shape === id)) ?? "basic";
export const offerTex = (offer: ShapeOffer): string => buildShape(offer.shape, offer.opts, {}).tex;

const GREEK = [
  ["alpha", "α"], ["beta", "β"], ["gamma", "γ"], ["delta", "δ"], ["varepsilon", "ε"], ["zeta", "ζ"], ["eta", "η"], ["theta", "θ"],
  ["iota", "ι"], ["kappa", "κ"], ["lambda", "λ"], ["mu", "μ"], ["nu", "ν"], ["xi", "ξ"], ["pi", "π"], ["rho", "ρ"],
  ["sigma", "σ"], ["tau", "τ"], ["upsilon", "υ"], ["varphi", "φ"], ["chi", "χ"], ["psi", "ψ"], ["omega", "ω"],
  ["Gamma", "Γ"], ["Delta", "Δ"], ["Theta", "Θ"], ["Lambda", "Λ"], ["Xi", "Ξ"], ["Pi", "Π"], ["Sigma", "Σ"],
  ["Phi", "Φ"], ["Psi", "Ψ"], ["Omega", "Ω"],
] as const;
const SIGNS = [
  ["pm", "±"], ["cdot", "⋅"], ["times", "×"], ["div", "÷"], ["neq", "≠"], ["approx", "≈"], ["equiv", "≡"], ["sim", "∼"],
  ["leq", "≤"], ["geq", "≥"], ["ll", "≪"], ["gg", "≫"], ["propto", "∝"], ["infty", "∞"], ["partial", "∂"], ["nabla", "∇"],
  ["in", "∈"], ["notin", "∉"], ["subset", "⊂"], ["cup", "∪"], ["cap", "∩"], ["emptyset", "∅"], ["forall", "∀"], ["exists", "∃"],
  ["to", "→"], ["Rightarrow", "⇒"], ["Leftrightarrow", "⇔"], ["perp", "⊥"], ["parallel", "∥"], ["angle", "∠"], ["dots", "…"], ["%", "%"],
] as const;
export type SignId = (typeof GREEK)[number][0] | (typeof SIGNS)[number][0];

// A command needs a space after it, or it would swallow the next letter.
const asSign = ([id, sign]: readonly [SignId, string]): Sign => ({ id, sign, tex: id === "%" ? "\\%" : `\\${id} ` });
export const SIGN_GROUPS = ["greek", "signs"] as const;
export const signsOf = (group: (typeof SIGN_GROUPS)[number]): Sign[] => (group === "greek" ? GREEK : SIGNS).map(asSign);

/** Finished formulas; their sums and powers are written as shapes, so every part has its field. */
export const READY_FORMULAS = [
  ["mean", "\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} {x_{i}}"],
  ["deviation", "s = \\sqrt{\\frac{\\sum_{i=1}^{n} {(x_{i} - \\bar{x})^{2}}}{n - 1}}"],
  ["zscore", "z = \\frac{x - \\mu}{\\sigma}"],
  ["interval", "\\bar{x} \\pm z\\frac{s}{\\sqrt{n}}"],
  ["pearson", "r = \\frac{\\sum {(x_{i} - \\bar{x})(y_{i} - \\bar{y})}}{\\sqrt{\\sum {(x_{i} - \\bar{x})^{2}} \\sum {(y_{i} - \\bar{y})^{2}}}}"],
  ["chi", "\\chi^{2} = \\sum {\\frac{(O_{i} - E_{i})^{2}}{E_{i}}}"],
  ["ttest", "t = \\frac{\\bar{x}_{1} - \\bar{x}_{2}}{\\sqrt{\\frac{s_{1}^{2}}{n_{1}} + \\frac{s_{2}^{2}}{n_{2}}}}"],
  ["regression", "\\hat{y} = b_{0} + b_{1}x"],
  ["normal", "f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{(x - \\mu)^{2}}{2\\sigma^{2}}}"],
  ["bayes", "P(A \\mid B) = \\frac{P(B \\mid A) P(A)}{P(B)}"],
  ["quadratic", "x_{1,2} = \\frac{-b \\pm \\sqrt{b^{2} - 4ac}}{2a}"],
  ["pythagoras", "c^{2} = a^{2} + b^{2}"],
  ["interest", "K_{n} = K_{0}\\left( 1 + \\frac{p}{100} \\right)^{n}"],
  ["percent", "p = \\frac{x}{n} \\cdot 100\\,\\%"],
] as const;
export type ReadyId = (typeof READY_FORMULAS)[number][0];

export const COMMON_UNITS = ["m", "kg", "s", "m/s", "m/s^2", "N", "J", "W", "Pa", "K", "mol", "mol/L", "%"] as const;
