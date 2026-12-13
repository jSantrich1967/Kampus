import { z } from "zod";
import { diagnoseQuestionSchema, planResultSchema } from "../schemas/cram";
import { MAX_DAYS_TO_EXAM, calendarDaysLeft, fitsStudyWindow } from "./schedule";

const runSchema = z.object({
  subject: z.string().trim().min(2).max(120),
  examDate: z.string(),
  hoursPerDay: z.number().min(0.5).max(12),
  planDays: z.number().int().min(1).max(MAX_DAYS_TO_EXAM),
  topics: z.string().max(600),
  questions: z.array(diagnoseQuestionSchema).min(1).max(6),
  answers: z.array(z.number().int().min(0).max(3).nullable()).max(6),
  excluded: z.array(z.number().int().min(0).max(5)).max(6),
  plan: planResultSchema,
  checked: z.record(z.string().regex(/^\d{1,2}$/), z.boolean()),
});
export type CramRun = z.infer<typeof runSchema>;

function runKey(owner: string) {
  return "kampus.cramRun.v1:" + owner;
}

export function readCramRun(owner: string, today: string, storage?: Storage): CramRun | null {
  try {
    const result = runSchema.safeParse(JSON.parse((storage ?? window.sessionStorage).getItem(runKey(owner)) ?? "null"));
    if (!result.success) return null;
    const run = result.data;
    const remaining = calendarDaysLeft(today, run.examDate);
    if (remaining === null || remaining < 0 || remaining > MAX_DAYS_TO_EXAM ||
        run.answers.length !== run.questions.length ||
        !fitsStudyWindow(run.plan.blocks, run.planDays, run.hoursPerDay)) return null;
    return run;
  } catch {
    return null;
  }
}

export function writeCramRun(owner: string, run: CramRun | null, storage?: Storage) {
  try {
    const browserStorage = storage ?? window.sessionStorage;
    if (run) browserStorage.setItem(runKey(owner), JSON.stringify(run));
    else browserStorage.removeItem(runKey(owner));
  } catch {
    // Browser storage can be off. The current page can still show the plan.
  }
}
