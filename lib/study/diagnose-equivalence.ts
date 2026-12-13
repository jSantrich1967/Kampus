// Conservative exact comparison for polynomial and numeric options. Unknown
// formulas/prose are only equal literally; we never guess mathematical equivalence.
type Fraction = [bigint, bigint];

function fraction(a: bigint, b = BigInt(1)): Fraction {
  if (b === BigInt(0)) throw new Error("zero denominator");
  if (b < BigInt(0)) return fraction(-a, -b);
  let x = a < BigInt(0) ? -a : a;
  let y = b;
  while (y) [x, y] = [y, x % y];
  return [a / x, b / x];
}

function unwrap(s: string) {
  return s.trim().replace(/^\$\$([\s\S]+)\$\$$|^\$([\s\S]+)\$$|^\\\(([\s\S]+)\\\)$|^\\\[([\s\S]+)\\\]$/, (...m) => m.slice(1, 5).find(Boolean) ?? "");
}

function normalize(s: string) {
  return unwrap(s).replace(/[−–]/g, "-").replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) =>
    "^" + [...m].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)).join(""),
  ).replace(/\\(?:left|right|,|!)/g, "").trim();
}

function exactPolynomial(input: string): string | null {
  const s = normalize(input);
  // Parse sums of rational monomials; any unsupported or oversized input is left alone.
  const clean = s.replace(/\^(?:\{(\d{1,2})\})/g, "^$1").replace(/[·×]|\\(?:cdot|times)/g, "*")
    .replace(/\\(?:dfrac|tfrac|frac)\{([0-9.]*[a-zA-Z]?(?:\^\d{1,2})?)\}\{(\d{1,9})\}/g, "$1/$2")
    .replace(/\((\d*[a-zA-Z](?:\^\d{1,2})?)\)\/(\d{1,9})/g, "$1/$2")
    .replace(/\s+/g, "");
  if (!clean || clean.length > 100 || !/^[0-9A-Za-z+\-*/.^]+$/.test(clean)) return null;
  const terms = clean.match(/[+-]?[^+-]+/g);
  if (!terms || terms.join("") !== clean || terms.length > 12) return null;
  const coeff = new Map<string, Fraction>();
  let variable: string | undefined;
  try {
    for (const term of terms) {
      const m = term.match(/^([+-]?)(?:(\d{1,9}(?:\.\d{1,9})?)(?:\*)?)?([A-Za-z])?(?:\^(\d{1,2}))?(?:\/(\d{1,9}))?$/);
      if (!m || (!m[2] && !m[3]) || (m[4] && !m[3]) || (term.includes("*") && !m[3])) return null;
      const [, sign, number = "1", symbol, power, denominator = "1"] = m;
      if (symbol && symbol !== "C") {
        if (variable && variable !== symbol) return null;
        variable = symbol;
      }
      const [whole, decimals = ""] = number.split(".");
      const key = symbol && power !== "0" ? symbol + "^" + String(Number(power ?? 1)) : "";
      const [a, b] = fraction((sign === "-" ? -BigInt(1) : BigInt(1)) * BigInt(whole + decimals), BigInt(10) ** BigInt(decimals.length) * BigInt(denominator));
      const [x, y] = coeff.get(key) ?? [BigInt(0), BigInt(1)];
      coeff.set(key, fraction(x * b + a * y, y * b));
    }
  } catch {
    return null;
  }
  return [...coeff].filter(([, [n]]) => n !== BigInt(0)).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, [a, b]]) => key + ":" + a + "/" + b).join(";");
}

export function equivalentDiagnosisOptions(first: string, second: string): boolean {
  const a = normalize(first).replace(/\s+/g, " ");
  const b = normalize(second).replace(/\s+/g, " ");
  if (!a || !b) return false;
  if (a === b) return true;
  const aKey = exactPolynomial(a);
  return aKey !== null && aKey === exactPolynomial(b);
}

export function hasDuplicateDiagnosisOptions(options: string[]) {
  return options.some((option, i) => options.slice(0, i).some((previous) =>
    equivalentDiagnosisOptions(previous, option),
  ));
}

export function matchesDiagnosisKey(options: string[], answerIndex: number, selected: number | null | undefined) {
  if (selected == null || options[selected] == null || options[answerIndex] == null) return false;
  return selected === answerIndex || equivalentDiagnosisOptions(options[selected], options[answerIndex]);
}
