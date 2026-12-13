import { z } from "zod";
import { addCalendarDays, calendarDaysLeft } from "@/lib/cram/schedule";
import { learningSkillSchema, type LearningSkill } from "./model";
import { decodeLearningAssignment, encodeLearningAssignment, type LearningAssignment } from "./teacher-code";

export const LEARNING_PATH = "/study/aprendizaje";
export const LEARNING_TEACHER_PATH = "/teaching/aprendizaje";
export const REVIEW_DELAY_DAYS = 7;
export const CUSTOM_SKILL_LIMIT = 24;

const day = z.string().refine(value => calendarDaysLeft(value, value) === 0);
const choice = z.number().int().min(0).max(4);
const id = z.string().regex(/^[a-z0-9:-]{1,100}$/i);
const runSchema = z.object({
  reportId: id, diagnosis: choice.nullable(), attempts: z.number().int().min(0).max(100),
  passedPractice: z.boolean(), due:day.nullable(), checked:choice.nullable(),
});

export type LearningRun = z.infer<typeof runSchema>;
export type TicketRun = { assignment: LearningAssignment; reportId: string; before: boolean | null; error: string | null; answer: number | null };
export type Workspace = { runs: Record<string, LearningRun>; skills: LearningSkill[]; tickets: TicketRun[] };

const persisted = z.object({
  runs: z.record(z.string().max(128), runSchema),
  skills: z.array(learningSkillSchema).max(CUSTOM_SKILL_LIMIT),
  tickets: z.array(z.object({code:z.string().max(10_000), reportId:id, before:z.boolean().nullable(), error:z.string().max(240).nullable(), answer:choice.nullable()})).max(30),
});

export const emptyWorkspace = (): Workspace => ({runs:{},skills:[],tickets:[]});
export const newRun = (reportId: string): LearningRun => ({
  reportId, diagnosis:null, attempts:0, passedPractice:false, due:null, checked:null,
});

export type Phase = "diagnosis" | "practice" | "waiting" | "review" | "checked";

export function phaseFor(run: LearningRun, today: string): Phase {
  if (run.checked !== null) return "checked";
  if (run.diagnosis === null) return "diagnosis";
  if (!run.due) return "practice";
  const days = calendarDaysLeft(today,run.due);
  return days !== null && days <= 0 ? "review" : "waiting";
}

export function applyAnswer(run: LearningRun, skill: LearningSkill, answer: number, today: string): LearningRun {
  if (!Number.isInteger(answer)) return run;
  const phase = phaseFor(run,today);
  if (phase !== "practice" && phase !== "diagnosis" && phase !== "review") return run;
  const question = skill[phase === "diagnosis" ? "diagnosis" : phase === "review" ? "review" : "practice"];
  if (answer < 0 || answer >= question.choices.length) return run;
  if (phase === "diagnosis") return {...run, diagnosis:answer};
  if (phase === "review") return {...run, checked:answer};
  if (run.passedPractice) return run;
  const correct = answer === skill.practice.correctIndex;
  return {...run, attempts:Math.min(run.attempts+1,100), passedPractice:correct};
}

export function lockForReview(run: LearningRun, today: string) {
  if (run.diagnosis === null || !run.passedPractice || run.due || calendarDaysLeft(today,today) !== 0) return run;
  return {...run, due:addCalendarDays(today,REVIEW_DELAY_DAYS)};
}

export function misconception(skill: LearningSkill, run: LearningRun) {
  if (run.diagnosis === null || run.diagnosis === skill.diagnosis.correctIndex) return null;
  if (skill.id.startsWith("apuntes-")) return "Le costó recuperar la idea principal del apunte.";
  return (skill.diagnosis.distractorFeedback?.[run.diagnosis] || "Necesita reforzar el concepto de partida.").slice(0,240);
}

export function selectDue(skills: readonly LearningSkill[], runs: Workspace["runs"], today: string) {
  const pool=skills.filter(skill => {
    const r = Object.hasOwn(runs, skill.id) ? runs[skill.id] : null;
    return r !== null && phaseFor(r,today) === "review";
  }).sort((a,b) => (runs[a.id].due ?? "").localeCompare(runs[b.id].due ?? ""));
  const mixed: LearningSkill[] = [];
  while(pool.length) {
    const next = pool.findIndex(s => s.subject !== mixed.at(-1)?.subject);
    mixed.push(pool.splice(next < 0 ? 0 : next,1)[0]);
  }
  return mixed;
}

const storageKey = (scope: string) => "kampus.learning.v1." + scope;

export function readWorkspace(scope: string, storage?: Pick<Storage,"getItem">): Workspace {
  try {
    const raw=(storage ?? window.localStorage).getItem(storageKey(scope));
    if(!raw || raw.length>1_000_000) return emptyWorkspace();
    const parsed=persisted.safeParse(JSON.parse(raw));
    if(!parsed.success) return emptyWorkspace();
    const {runs, skills, tickets}=parsed.data;
    return {runs,skills,tickets:tickets.flatMap(ticket=>{
      const assignment=decodeLearningAssignment(ticket.code);
      if(!assignment) return [];
      const {reportId,before,error,answer}=ticket;
      return [{assignment,reportId,before,error,answer:answer !== null && answer < assignment.choices.length ? answer : null}];
    })};
  } catch { return emptyWorkspace(); }
}

export function writeWorkspace(scope: string, value: Workspace, storage?: Pick<Storage,"setItem">): boolean {
  try {
    const tickets=value.tickets.map(({assignment,...ticket})=>({...ticket,code:encodeLearningAssignment(assignment)}));
    (storage ?? window.localStorage).setItem(storageKey(scope),JSON.stringify({...value,tickets}));
    return true;
  } catch { return false; }
}
