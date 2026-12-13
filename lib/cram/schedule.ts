import type { PlanBlock } from "../schemas/cram";
import type { DiagnosisTopicScore } from "../study/diagnose-review";

const DAY_MS = 86_400_000;
export const MAX_DAYS_TO_EXAM = 30;
export const MAX_PLAN_BLOCKS = 24;

export function localISODate(now = new Date()) {
  return [String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")].join("-");
}

export function addCalendarDays(iso: string, days: number) {
  const utc = new Date(iso + "T00:00:00Z");
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function calendarDaysLeft(today: string, exam: string) {
  if (![today, exam].every((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))) return null;
  const a = new Date(today + "T00:00:00Z");
  const b = new Date(exam + "T00:00:00Z");
  if (!Number.isFinite(+a) || !Number.isFinite(+b) ||
      a.toISOString().slice(0, 10) !== today || b.toISOString().slice(0, 10) !== exam) return null;
  return (+b - +a) / DAY_MS;
}

export function fitsStudyWindow(blocks: PlanBlock[], days: number, hoursPerDay: number) {
  const maxMinutes = Math.floor(hoursPerDay * 60);
  const minutesByDay = new Map<number, number>();
  return blocks.length > 0 && blocks.every(({ day, minutes }) => {
    if (!Number.isInteger(day) || day < 1 || day > days || !Number.isInteger(minutes) || minutes < 5) return false;
    const total = (minutesByDay.get(day) ?? 0) + minutes;
    minutesByDay.set(day, total);
    return total <= maxMinutes;
  });
}

/** Regenerates from the actual counted answers without consuming another demo request. */
export function buildStudySchedule(
  subject: string,
  topics: string,
  scores: DiagnosisTopicScore[],
  days: number,
  hoursPerDay: number,
) {
  const minutes = Math.min(480, Math.floor(hoursPerDay * 60));
  const order = [...scores].sort((a, b) => a.correct / a.total - b.correct / b.total);
  const weak = order.filter(({ correct, total }) => correct < total);
  const focus = (weak.length ? weak : order).map(({ topic }) => topic);
  if (!focus.length) focus.push(...topics.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 6));
  if (!focus.length) focus.push(subject);
  const slots = Math.min(days, MAX_PLAN_BLOCKS);
  const blocks: PlanBlock[] = Array.from({ length: slots }, (_, idx) => {
    const last = idx === slots - 1;
    const day = slots < 2 ? 1 : 1 + Math.round(idx * (days - 1) / (slots - 1));
    const topic = focus[idx % focus.length].slice(0, 110);
    if (last) {
      return {
        day, minutes, kind: "mock",
        title: "Simulacro y repaso final",
        why: "Practica con un límite de tiempo y revisa los errores antes del examen.",
        actions: [
          ...(slots === 1 && weak.length ? ["Empieza por repasar: " + topic + "."] : []),
          "Responde preguntas de práctica sin consultar los apuntes.",
          "Corrige tus respuestas y anota qué repasar al final.",
        ],
      };
    }
    return {
      day, minutes, kind: weak.length ? "practice" : "review",
      title: (weak.length ? "Práctica: " : "Repaso: ") + topic,
      why: weak.length
        ? "Dale más práctica a los temas en los que las respuestas contadas indican dudas."
        : "Haz un repaso sin dar por demostrado el dominio de temas no evaluados.",
      actions: ["Explica el tema en voz alta con tus palabras.", "Resuelve ejemplos y revisa los errores."],
    };
  });
  return {
    headline: weak.length
      ? "Empieza por los temas que necesitan práctica y termina con un simulacro."
      : "Repasa los temas del examen y reserva el último bloque para un simulacro.",
    blocks,
  };
}
