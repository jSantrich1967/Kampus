import type { LearningQuestion, LearningSkill } from "@/lib/learning/model";

export const SOURCE_MAX_BYTES = 3 * 1024 * 1024;
export const SOURCE_MAX_PAGES = 20;
export const SOURCE_MAX_PAGE_CHARS = 12_000;

export type SourcePage = { page: number; text: string };

type Excerpt = { page: number; quote: string; terms: Token[] };
type Token = { value: string; index: number; end: number };

export function flatPdfText(value: string): string {
  return value.replace(/[\s\u00a0]+/gu, " ").trim();
}

const STOP = new Set([
  "acerca", "además", "algunos", "antes", "aquel", "aquella", "aquí", "cada", "como", "cómo",
  "cual", "cuál", "cuando", "cuándo", "dado", "desde", "dicha", "dicho", "donde", "ellos", "entre",
  "esta", "estas", "este", "estos", "forma", "función", "hacia", "hasta", "incluso", "luego", "manera",
  "mediante", "menos", "mientras", "mismo", "mucha", "mucho", "nuestra", "nuestro", "otras", "otros",
  "para", "parte", "pero", "poco", "podría", "porque", "puede", "pueden", "propia", "propio",
  "queda", "según", "señala", "será", "sobre", "solo", "también", "tanto", "tiene", "tienen",
  "toda", "todas", "todos", "tras", "través", "trata", "unas", "unos", "usted", "varias", "varios",
  "with", "which", "this", "that", "these", "those", "were", "are", "will", "shall", "then", "when",
  "they", "their", "there", "through", "because", "throughout", "before", "after", "under", "from",
  "such", "each", "some", "have", "often", "also", "could", "should", "about", "into",
].map(term => key(term)));

function key(value: string) {
  return flatPdfText(value).normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
}

function words(value: string): Token[] {
  return Array.from(value.matchAll(/[\p{L}][\p{L}\p{M}\d-]{2,}/gu), (m) => ({
    value: m[0],
    index: m.index,
    end: m.index + m[0].length,
  }));
}

function content(term: Token) {
  return term.value.length >= 4 && term.value.length <= 24 && !STOP.has(key(term.value));
}

function cleanLabel(value: string, max: number) {
  return flatPdfText(value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, " ")).slice(0, max);
}

function hashText(value: string): number {
  let h = 2166136261;
  for (const unit of value) {
    h ^= unit.codePointAt(0) ?? 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function excerpts(pages: SourcePage[]): Excerpt[] {
  const seen = new Set<string>();
  const out: Excerpt[] = [];
  const segmenter = new Intl.Segmenter("es", { granularity: "sentence" });
  for (const page of pages) {
    const sentenceSegments = segmenter.segment(flatPdfText(page.text.slice(0, SOURCE_MAX_PAGE_CHARS)));
    for (const s of sentenceSegments) {
      const quote = s.segment.trim();
      if (quote.length < 50 || quote.length > 235 || !/[.!?]$/u.test(quote) || /[\u0000-\u0008\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(quote)) continue;
      const quoteKey = key(quote);
      if (seen.has(quoteKey)) continue;
      const tokens = words(quote);
      const terms = tokens.filter(content);
      if (tokens.length < 8 || terms.length < 3) continue;
      seen.add(quoteKey);
      out.push({ page: page.page, quote, terms });
      if (out.length >= 300) return out;
    }
  }
  return out;
}

function chooseHole(row: Excerpt, stage: number, focus: Set<string>, used: Set<string>): Token | null {
  const candidates = row.terms.filter(t => {
    if (used.has(key(t.value)) || focus.has(key(t.value))) return false;
    const visible = key(row.quote.slice(0, t.index) + " " + row.quote.slice(t.end));
    return !words(visible).some(other => key(other.value) === key(t.value));
  });
  if (!candidates.length) return null;
  return [...candidates].sort((a, b) => {
    const rank = (token: Token) => {
      const anchor = [0.24, 0.64, 0.42][stage];
      return -Math.abs(token.index / row.quote.length - anchor) * 10;
    };
    return rank(b) - rank(a);
  })[0];
}

function makeQuestion(row: Excerpt, hole: Token, alternatives: Token[], title: string, stage: number, skillId: string): LearningQuestion | null {
  const visible = row.quote.slice(0, hole.index) + "[…]" + row.quote.slice(hole.end);
  const visibleKeys = new Set(words(visible).map(word => key(word.value)));
  const correct = key(hole.value);
  const distractors = new Map<string, string>();
  for (const token of [...alternatives].sort((a, b) => Math.abs(a.value.length - hole.value.length) - Math.abs(b.value.length - hole.value.length))) {
    const candidate = key(token.value);
    if (
      candidate === correct || visibleKeys.has(candidate) ||
      candidate.includes(correct) || correct.includes(candidate) || distractors.has(candidate)
    ) continue;
    distractors.set(candidate, token.value);
    if (distractors.size === 3) break;
  }
  if (distractors.size < 3) return null;
  const choices = [...distractors.values()];
  const correctIndex = (hashText(skillId) + stage) % 4;
  choices.splice(correctIndex, 0, hole.value);
  const labels = [
    "¿Qué palabra completa este fragmento del apunte?",
    "Reconstruye esta otra idea tal como aparece en el PDF.",
    "Sin abrir el apunte, ¿qué palabra recupera el fragmento original?",
  ];
  return {
    id: `${skillId}-${stage + 1}`,
    prompt: `${labels[stage]} «${visible}»`,
    choices,
    correctIndex,
    explanation: `El apunte usa «${hole.value}» en esta oración. Puedes comprobarlo en el fragmento de la página ${row.page}.`,
    hint: `Lee la oración completa, sobre todo lo que viene ${hole.index < row.quote.length / 2 ? "después" : "antes"} del espacio. La palabra del apunte tiene ${Array.from(hole.value).length} caracteres.`,
    source: { title, page: row.page, quote: row.quote },
  };
}

export type SourceSkillResult =
  | { ok: true; skill: LearningSkill }
  | { ok: false; error: string };

export function buildSourceSkill(input: {
  pages: SourcePage[];
  filename: string;
  subject: string;
  title: string;
  startPage?: number;
  endPage?: number;
}): SourceSkillResult {
  const subject = cleanLabel(input.subject, 60);
  const title = cleanLabel(input.title, 65);
  const filename = cleanLabel(input.filename, 100) || "Apuntes en PDF";
  if (!subject || !title) return { ok: false, error: "Indica la materia y el tema para seguir." };

  const scope = input.pages.filter(p =>
    Number.isInteger(p.page) && p.page >= (input.startPage ?? 1) && p.page <= (input.endPage ?? SOURCE_MAX_PAGES));
  const bank = excerpts(scope);
  if (bank.length < 3) {
    return {
      ok: false,
      error: "No encuentro tres frases completas y distintas en estas páginas. Amplía el rango o prueba un PDF con texto seleccionable y oraciones completas.",
    };
  }

  const focus = new Set(words(title).filter(content).map(t => key(t.value)));
  const rank = (row: Excerpt) => row.terms.filter(term => focus.has(key(term.value))).length;
  const ranked = bank.filter(row => !focus.size || rank(row) > 0).sort((a, b) => rank(b) - rank(a));
  if (ranked.length === 0) {
    return {
      ok: false,
      error: "No encuentro las palabras del tema en estas páginas. Prueba con un término que aparezca en el PDF o cambia el rango.",
    };
  }
  if (ranked.length < 3) {
    return {
      ok: false,
      error: "Solo encontré uno o dos fragmentos con este tema. Amplía las páginas o usa otra palabra que aparezca en al menos tres oraciones.",
    };
  }
  // Focus on the named topic first, then use related excerpts from the same/closest pages.
  const anchor = ranked[0].page;
  const ordered = ranked.sort((a, b) => rank(b) - rank(a) || Math.abs(a.page - anchor) - Math.abs(b.page - anchor));
  const id = `apuntes-${hashText([filename, subject, title, ...ordered.slice(0, 8).map(e => e.quote)].join("\n")).toString(36)}`;
  const allTerms = bank.flatMap(row => row.terms);
  const questions: LearningQuestion[] = [];
  const selectedRows = new Set<Excerpt>();
  const used = new Set<string>();
  for (let stage = 0; stage < 3; stage++) {
    for (const row of ordered) {
      if (selectedRows.has(row)) continue;
      const hole = chooseHole(row, stage, focus, used);
      if (!hole) continue;
      const question = makeQuestion(row, hole, allTerms, filename, stage, id);
      if (!question) continue;
      questions.push(question);
      selectedRows.add(row);
      used.add(key(hole.value));
      break;
    }
  }
  if (questions.length !== 3) {
    return { ok: false, error: "El texto no contiene suficientes pasajes distintos para hacer tres preguntas verificables." };
  }
  return {
    ok: true,
    skill: {
      id,
      subject,
      title,
      objective: "Recordar y comprobar ideas expresadas en tus propios apuntes.",
      diagnosis: questions[0],
      practice: questions[1],
      review: questions[2],
      miniLesson: "Después de responder, vuelve a la página citada. Explica la idea en tus palabras y busca un ejemplo distinto al del apunte.",
    },
  };
}
