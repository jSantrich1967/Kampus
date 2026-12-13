import { z } from "zod";

export const MAX_LEARNING_REPORT_LINES = 300;
export const MAX_LEARNING_REPORT_INPUT = 120_000;
export const MAX_LEARNING_ASSIGNMENT_LENGTH = 7_000;

const identifier = z.string().regex(/^[A-Za-z0-9:_-]{1,100}$/);
const label = z.string().trim().min(1).max(120);
const answerText = z.string().trim().min(1).max(240);

const reportSchema = z.object({
  v: z.literal(1),
  id: identifier,
  skillId: identifier,
  subject: label,
  skillTitle: label,
  error: z.string().trim().min(1).max(240).nullable(),
  before: z.boolean().nullable(),
  after: z.boolean().nullable(),
  assignmentId: identifier.optional(),
}).strict().refine((report) => report.before !== null || report.after !== null, {
  message: "El código no tiene resultados.",
});

const assignmentSchema = z.object({
  v: z.literal(1),
  id: identifier,
  title: label,
  subject: label,
  skillId: identifier,
  skillTitle: label,
  instructions: z.string().trim().min(1).max(1_500),
  prompt: z.string().trim().min(1).max(600),
  choices: z.array(answerText).min(2).max(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(1).max(600),
}).strict().superRefine((assignment, ctx) => {
  if (assignment.correctIndex >= assignment.choices.length) {
    ctx.addIssue({ code: "custom", path: ["correctIndex"], message: "Selecciona una respuesta válida." });
  }
  if (new Set(assignment.choices.map((choice) => choice.toLocaleLowerCase("es"))).size !== assignment.choices.length) {
    ctx.addIssue({ code: "custom", path: ["choices"], message: "Escribe opciones distintas." });
  }
});

export type LearningReport = z.infer<typeof reportSchema>;
export type LearningAssignment = z.infer<typeof assignmentSchema>;

function readCode(text: string, maxLength: number): unknown {
  if (typeof text !== "string" || text.length > maxLength) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function encodeLearningReport(value: LearningReport): string {
  const parsed = reportSchema.safeParse(value);
  return parsed.success ? JSON.stringify(parsed.data) : "";
}

export function decodeLearningReport(text: string): LearningReport | null {
  const parsed = reportSchema.safeParse(readCode(text, 3_000));
  return parsed.success ? parsed.data : null;
}

export function encodeLearningAssignment(value: LearningAssignment): string {
  const parsed = assignmentSchema.safeParse(value);
  if (!parsed.success) return "";
  const code = JSON.stringify(parsed.data);
  return code.length <= MAX_LEARNING_ASSIGNMENT_LENGTH ? code : "";
}

export function decodeLearningAssignment(text: string): LearningAssignment | null {
  const parsed = assignmentSchema.safeParse(readCode(text, MAX_LEARNING_ASSIGNMENT_LENGTH));
  return parsed.success ? parsed.data : null;
}

function subjectKey(subject: string): string {
  return subject.trim().toLocaleLowerCase("es").replace(/\s+/g, " ");
}

export function learningGroupKey(report: Pick<LearningReport, "subject" | "skillId" | "assignmentId">): string {
  return JSON.stringify([subjectKey(report.subject), report.skillId, report.assignmentId ?? null]);
}

export interface LearningGroup {
  key: string;
  skillId: string;
  subject: string;
  skillTitle: string;
  assignmentId?: string;
  reports: number;
  diagnosticCount: number;
  correctBefore: number;
  followUpCount: number;
  correctAfter: number;
  pairedCount: number;
  pairedBefore: number;
  pairedAfter: number;
  recovered: number;
  incorrectWithDetail: number;
  misconceptions: { error: string; count: number }[];
}

export function aggregateLearningReports(text: string) {
  const overLimit = text.length > MAX_LEARNING_REPORT_INPUT;
  const candidateLines = text.slice(0, MAX_LEARNING_REPORT_INPUT).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const lines = candidateLines.slice(0, MAX_LEARNING_REPORT_LINES);
  const ignored = candidateLines.length - lines.length;
  const unique = new Map<string, LearningReport>();
  let malformed = 0;
  let duplicates = 0;
  let conflicts = 0;

  for (const line of lines) {
    const report = decodeLearningReport(line);
    if (!report) {
      malformed++;
      continue;
    }
    const key = JSON.stringify([learningGroupKey(report), report.id]);
    const previous = unique.get(key);
    if (!previous) {
      unique.set(key, report);
      continue;
    }
    duplicates++;
    if (
      (previous.before !== null && report.before !== null && previous.before !== report.before) ||
      (previous.after !== null && report.after !== null && previous.after !== report.after) ||
      (previous.error !== null && report.error !== null && previous.error !== report.error)
    ) {
      // A creator only reports the first attempt; later conflicting copies must not overwrite it.
      conflicts++;
      continue;
    }
    unique.set(key, {
      ...previous,
      before: previous.before ?? report.before,
      after: previous.after ?? report.after,
      error: previous.error ?? report.error,
    });
  }

  const groups = new Map<string, {
    summary: LearningGroup;
    errors: Map<string, { error: string; count: number }>;
  }>();
  for (const report of unique.values()) {
    const key = learningGroupKey(report);
    let entry = groups.get(key);
    if (!entry) {
      entry = {
        summary: {
          key,
          skillId: report.skillId,
          subject: report.subject,
          skillTitle: report.skillTitle,
          assignmentId: report.assignmentId,
          reports: 0,
          diagnosticCount: 0,
          correctBefore: 0,
          followUpCount: 0,
          correctAfter: 0,
          pairedCount: 0,
          pairedBefore: 0,
          pairedAfter: 0,
          recovered: 0,
          incorrectWithDetail: 0,
          misconceptions: [],
        },
        errors: new Map(),
      };
      groups.set(key, entry);
    }
    const { summary, errors } = entry;
    summary.reports++;
    if (report.before !== null) summary.diagnosticCount++;
    if (report.before === true) summary.correctBefore++;
    if (report.after !== null) summary.followUpCount++;
    if (report.after === true) summary.correctAfter++;
    if (report.before !== null && report.after !== null) {
      summary.pairedCount++;
      if (report.before) summary.pairedBefore++;
      if (report.after) summary.pairedAfter++;
      if (!report.before && report.after) summary.recovered++;
    }
    if (report.before === false && report.error) {
      summary.incorrectWithDetail++;
      const normal = subjectKey(report.error);
      const existing = errors.get(normal);
      if (existing) existing.count++;
      else errors.set(normal, { error: report.error, count: 1 });
    }
  }

  const summaries = Array.from(groups.values()).map(({ summary, errors }) => ({
    ...summary,
    misconceptions: Array.from(errors.values()).sort((a, b) => b.count - a.count || a.error.localeCompare(b.error, "es")),
  }));
  summaries.sort((a, b) => a.subject.localeCompare(b.subject, "es") || a.skillTitle.localeCompare(b.skillTitle, "es") || Number(Boolean(a.assignmentId)) - Number(Boolean(b.assignmentId)) || (a.assignmentId ?? "").localeCompare(b.assignmentId ?? ""));
  return { groups: summaries, count: unique.size, duplicates, conflicts, malformed, ignored, overLimit };
}
