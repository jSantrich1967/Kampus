import { z } from "zod";

export interface LearningQuestion {
  id: string;
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  hint: string;
  distractorFeedback?: string[];
  source?: { title: string; page: number; quote: string };
}

export interface LearningSkill {
  id: string;
  subject: string;
  title: string;
  objective: string;
  diagnosis: LearningQuestion;
  practice: LearningQuestion;
  review: LearningQuestion;
  miniLesson: string;
}

const title = z.string().trim().min(1).max(160);
const key = z.string().regex(/^[\w:-]{1,128}$/u);
const question = z.object({
  id: key,
  prompt: z.string().trim().min(5).max(1600),
  choices: z.array(z.string().trim().min(1).max(500)).min(2).max(5),
  correctIndex: z.number().int().nonnegative().max(4),
  explanation: z.string().trim().min(5).max(1400),
  hint: z.string().trim().min(4).max(1000),
  distractorFeedback: z.array(z.string().max(1000)).max(5).optional(),
  source: z.object({title: title, page: z.number().int().min(1).max(10000), quote: z.string().trim().min(5).max(700)}).optional(),
}).superRefine((q, ctx) => {
  if (q.correctIndex >= q.choices.length || new Set(q.choices.map(c => c.toLowerCase())).size !== q.choices.length) {
    ctx.addIssue({ code: "custom", message: "Opciones inválidas o repetidas", path: ["choices"] });
  }
});

export const learningSkillSchema = z.object({
  id: key,
  subject: title,
  title,
  objective: z.string().trim().min(5).max(700),
  diagnosis: question,
  practice: question,
  review: question,
  miniLesson: z.string().trim().min(5).max(1400),
}).superRefine((skill, ctx) => {
  const forms = [skill.diagnosis, skill.practice, skill.review];
  if (new Set(forms.map(a => a.id)).size !== 3
      || new Set(forms.map(a => a.prompt.toLowerCase().replace(/\s+/g, " "))).size !== 3) {
    ctx.addIssue({ code:"custom", message:"El diagnóstico, la práctica y el repaso deben ser distintos." });
  }
});
