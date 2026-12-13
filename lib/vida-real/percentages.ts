import { z } from "zod";
import { addCalendarDays, calendarDaysLeft } from "@/lib/cram/schedule";

export const LIFE_PILOT_ID = "porcentajes-v1";
export const LIFE_PILOT_PATH = "/study/vida-real";
export const LIFE_PILOT_TEACHER_PATH = "/teaching/vida-real";

const money = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const usd = (cents: number) => "US$ " + money.format(cents / 100);
const adjust = (cents: number, rate: number) => Math.round((cents * (100 + rate)) / 100);

type Problem = {
  id: "base" | "total" | "original";
  label: string;
  question: string;
  options: { value: number; feedback: string }[];
  correct: number;
  hint: string;
  rates: (readonly [number, ...number[]]);
  practice: (rate: number) => { prompt: string; answer: number; explain: string; bars: { label: string; value: number }[] };
  transfer: { prompt: string; answer: number; explain: string };
};

export const QUESTIONS = [
  {
    id: "base",
    label: "Porcentajes sobre bases distintas",
    question: "Una tienda sube de precio una mochila de US$ 100 en 20%. Luego le aplica 20% de descuento al precio nuevo. ¿Cuánto cuesta al final?",
    options: [
      { value: 10000, feedback: "Los dos porcentajes no se cancelan. El aumento se calcula sobre US$ 100 y el descuento, sobre US$ 120." },
      { value: 9600, feedback: "Exacto. Restaste el 20% de US$ 120, que son US$ 24. El precio final es US$ 96." },
      { value: 8000, feedback: "Ese es el precio si solo aplicas el descuento al valor inicial. Primero tiene que ocurrir la subida." },
      { value: 12000, feedback: "Ese es el precio después de subir. Falta el descuento sobre ese nuevo valor." },
    ],
    correct: 1,
    hint: "Calcula primero el precio con aumento. Luego aplica el descuento sobre ese precio, no sobre el inicial.",
    rates: [15, 10, 20, 25, 30],
    practice(rate) {
      const start = 20000;
      const middle = adjust(start, rate);
      const answer = adjust(middle, -rate);
      return {
        prompt: "Una bicicleta cuesta " + usd(start) + ". Sube " + rate + "% y luego baja " + rate + "% sobre el valor nuevo. ¿Cuánto pagas al final?",
        answer,
        explain: usd(start) + " pasa a " + usd(middle) + ". Le restas " + usd(middle - answer) + ", que es el " + rate + "% del precio nuevo. Queda en " + usd(answer) + ".",
        bars: [{ label: "Precio inicial", value: start }, { label: "Después de subir", value: middle }, { label: "Precio final", value: answer }],
      };
    },
    transfer: {
      prompt: "Una entrada cuesta US$ 250. Primero baja 10% y después sube 10% sobre el precio rebajado. ¿Cuál es el precio final?",
      answer: 24750,
      explain: "US$ 250 baja a US$ 225. El 10% de US$ 225 es US$ 22,50; al sumarlo, queda en US$ 247,50.",
    },
  },
  {
    id: "total",
    label: "Descuento frente al total que pagas",
    question: "Una mesa cuesta US$ 200 y tiene 15% de descuento. ¿Qué monto pagas?",
    options: [
      { value: 3000, feedback: "US$ 30 es lo que ahorras, no lo que pagas. Resta ese ahorro del precio inicial." },
      { value: 18500, feedback: "15% no significa restar US$ 15. Calcula 15 de cada 100 del valor inicial." },
      { value: 17000, feedback: "Exacto. El 15% de US$ 200 es US$ 30. Pagas US$ 200 menos US$ 30." },
      { value: 23000, feedback: "Calculaste bien el monto de US$ 30, pero un descuento se resta, no se suma." },
    ],
    correct: 2,
    hint: "El porcentaje te dice cuánto ahorras. El monto a pagar es el precio menos ese ahorro.",
    rates: [25, 10, 15, 20, 30],
    practice(rate) {
      const start = 8000;
      const answer = adjust(start, -rate);
      return {
        prompt: "Unos audífonos cuestan " + usd(start) + " y reciben " + rate + "% de descuento. ¿Cuánto queda por pagar?",
        answer,
        explain: "Ahorras " + usd(start - answer) + " y pagas " + usd(start) + " − " + usd(start - answer) + " = " + usd(answer) + ".",
        bars: [{ label: "Precio inicial", value: start }, { label: "Descuento", value: start - answer }, { label: "Total a pagar", value: answer }],
      };
    },
    transfer: {
      prompt: "Una calculadora marcada en US$ 180 baja 30% durante una feria. ¿Cuánto pagas por ella?",
      answer: 12600,
      explain: "El 30% de US$ 180 es US$ 54. Al restarlo queda US$ 126.",
    },
  },
  {
    id: "original",
    label: "Recuperar el precio original",
    question: "Pagaste US$ 72 por un par de zapatos tras un descuento del 20%. ¿Cuál era su precio antes de la rebaja?",
    options: [
      { value: 8640, feedback: "Sumaste el 20% a US$ 72, pero la rebaja se calculó sobre el precio original, no sobre lo que pagaste." },
      { value: 9200, feedback: "El 20% no equivale a US$ 20. Lo que pagaste representa 80 de cada 100 del precio original." },
      { value: 5760, feedback: "Volviste a descontar el 20%. Para deshacer la rebaja, necesitas averiguar qué precio tenía US$ 72 como su 80%." },
      { value: 9000, feedback: "Exacto. Pagaste el 80% del precio original. US$ 72 ÷ 0,80 = US$ 90." },
    ],
    correct: 3,
    hint: "Si rebajan 20%, pagas 80% del original. Divide el monto pagado por la parte que quedó, escrita como decimal.",
    rates: [20, 10, 25, 40],
    practice(rate) {
      const paid = 14400;
      const answer = Math.round(paid * 100 / (100 - rate));
      return {
        prompt: "Compras una silla en " + usd(paid) + " después de una rebaja de " + rate + "%. ¿Cuál era su precio de lista?",
        answer,
        explain: usd(paid) + " representa el " + (100 - rate) + "%. Para volver al 100%, divide por " + ((100 - rate) / 100).toLocaleString("es-VE") + ": el precio era " + usd(answer) + ".",
        bars: [{ label: "Precio original", value: answer }, { label: "Lo que pagaste", value: paid }, { label: "Rebaja en dólares", value: answer - paid }],
      };
    },
    transfer: {
      prompt: "Un curso cuesta US$ 68 con una rebaja del 15%. ¿Cuánto costaba antes?",
      answer: 8000,
      explain: "US$ 68 son el 85% del precio. Dividir US$ 68 entre 0,85 da US$ 80.",
    },
  },
] satisfies Problem[];

const size = QUESTIONS.length;
const stages = ["diagnostic", "practice", "wait", "retention", "done"] as const;

const runSchema = z.object({
  id: z.string().uuid(),
  stage: z.enum(stages),
  diagnostic: z.array(z.number().int().min(0).max(3)).max(size),
  practice: z.array(z.number().int()).max(size),
  retention: z.array(z.boolean()).max(size),
  feedback: z.boolean(),
  due: z.iso.date().nullable(),
}).refine((s) =>
  s.practice.every((rate, i) => QUESTIONS[i]?.rates.some((r) => r === rate)) &&
  (s.stage === "diagnostic" ? s.practice.length === 0 && s.retention.length === 0 && !s.due &&
    (s.feedback ? s.diagnostic.length > 0 : s.diagnostic.length < size) :
    s.diagnostic.length === size &&
    (s.stage === "practice" ? s.retention.length === 0 && !s.due && (s.feedback ? s.practice.length > 0 : s.practice.length < size) :
      s.practice.length === size && !!s.due && !s.feedback &&
      (s.stage === "wait" ? s.retention.length === 0 :
        s.stage === "retention" ? s.retention.length < size : s.retention.length === size))),
);

export type LifeRun = z.infer<typeof runSchema>;
export type LifeAction =
  | { type: "answer"; option: number }
  | { type: "practice"; rate: number; cents: number }
  | { type: "continue"; today?: string }
  | { type: "start-retention"; today: string }
  | { type: "retain"; cents: number };

export function newLifeRun(id: string): LifeRun {
  return { id, stage: "diagnostic", diagnostic: [], practice: [], retention: [], feedback: false, due: null };
}

/** Only fixed, original problems are accepted; answers are checked in cents. */
export function advanceLifeRun(run: LifeRun, action: LifeAction): LifeRun {
  if (run.stage === "diagnostic") {
    if (run.feedback && action.type === "continue") {
      return { ...run, feedback: false, stage: run.diagnostic.length === size ? "practice" : "diagnostic" };
    }
    if (!run.feedback && action.type === "answer" && Number.isInteger(action.option) && QUESTIONS[run.diagnostic.length]?.options[action.option]) {
      return { ...run, diagnostic: [...run.diagnostic, action.option], feedback: true };
    }
  }
  if (run.stage === "practice") {
    if (run.feedback && action.type === "continue") {
      if (run.practice.length < size) return { ...run, feedback: false };
      if (action.today && calendarDaysLeft(action.today, action.today) === 0) {
        return { ...run, feedback: false, stage: "wait", due: addCalendarDays(action.today, 7) };
      }
    }
    if (!run.feedback && action.type === "practice") {
      const item = QUESTIONS[run.practice.length];
      if (item?.rates.some((r) => r === action.rate) && item.practice(action.rate).answer === action.cents) {
        return { ...run, feedback: true, practice: [...run.practice, action.rate] };
      }
    }
  }
  if (run.stage === "wait" && run.due && action.type === "start-retention") {
    const days = calendarDaysLeft(action.today, run.due);
    if (days !== null && days <= 0) return { ...run, stage: "retention" };
  }
  if (run.stage === "retention" && action.type === "retain" && Number.isSafeInteger(action.cents) && action.cents >= 0) {
    const item = QUESTIONS[run.retention.length];
    if (!item) return run;
    const retention = [...run.retention, action.cents === item.transfer.answer];
    return { ...run, retention, stage: retention.length === size ? "done" : "retention" };
  }
  return run;
}

export function readLifeRun(owner: string, storage?: Storage): LifeRun | null {
  try {
    const raw = (storage ?? window.localStorage).getItem("kampus.vida-real.v1:" + owner);
    const parsed = runSchema.safeParse(JSON.parse(raw ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export function saveLifeRun(owner: string, run: LifeRun, storage?: Storage): boolean {
  try {
    (storage ?? window.localStorage).setItem("kampus.vida-real.v1:" + owner, JSON.stringify(run));
    return true;
  } catch { return false; }
}

/** Accept a decimal comma or dot, not ambiguous thousands separators. */
export function parseCents(text: string): number | null {
  const form = text.trim().match(/^(\d{1,5})(?:[.,](\d{1,2}))?$/);
  if (!form) return null;
  return Number(form[1]) * 100 + Number((form[2] ?? "").padEnd(2, "0"));
}

const reportSchema = z.object({
  pilot: z.literal(LIFE_PILOT_ID),
  run: z.string().uuid(),
  baseline: z.array(z.number().int().min(0).max(3)).length(size),
  checked: z.array(z.boolean()).length(size).nullable(),
}).strict();
type Report = z.infer<typeof reportSchema>;

export function lifeReport(run: LifeRun): string {
  return JSON.stringify({ pilot: LIFE_PILOT_ID, run: run.id, baseline: run.diagnostic,
    checked: run.stage === "done" ? run.retention : null } satisfies Report);
}

export function aggregateLifeReports(text: string) {
  const rows = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const reports = new Map<string, Report>();
  let invalid = 0;
  let duplicates = 0;
  for (const line of rows) {
    try {
      if (line.length > 750) throw new Error("too long");
      const parsed = reportSchema.parse(JSON.parse(line));
      const prev = reports.get(parsed.run);
      if (prev) {
        if (prev.baseline.some((answer, i) => answer !== parsed.baseline[i])) {
          invalid++;
          continue;
        }
        duplicates++;
      }
      if (!prev || (prev.checked === null && parsed.checked)) reports.set(parsed.run, parsed);
    } catch { invalid++; }
  }
  const metrics = QUESTIONS.map((q, i) => {
    const counts = q.options.map(() => 0);
    let followUps = 0;
    let followUpCorrect = 0;
    let corrected = 0;
    for (const r of reports.values()) {
      counts[r.baseline[i]]++;
      if (r.checked) {
        followUps++;
        if (r.checked[i]) {
          followUpCorrect++;
          if (r.baseline[i] !== q.correct) corrected++;
        }
      }
    }
    return { q, counts, followUps, followUpCorrect, corrected };
  });
  return { total: reports.size, invalid, duplicates, metrics };
}
