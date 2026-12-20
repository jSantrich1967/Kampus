import { z } from "zod";

export const PREPARATION_PATH = "/study/aprendizaje/propedeutico";

export const preparationRequest = z.object({
  subject: z.string().trim().min(2).max(120),
  goal: z.string().trim().max(300).default(""),
  level: z.enum(["desde cero", "básico", "intermedio"]).default("desde cero"),
});

const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

const question = z.object({
  prompt: z.string().trim().min(8).max(650),
  choices: z.array(z.string().trim().min(1).max(250)).length(3),
  correctIndex: z.number().int().min(0).max(2),
  explanation: z.string().trim().min(5).max(500),
}).refine(q => new Set(q.choices.map(normalize)).size === q.choices.length);

export const preparationResponse = z.object({
  skills: z.array(z.object({
    title: z.string().trim().min(2).max(100),
    lesson: z.string().trim().min(12).max(850),
    diagnosis: question,
    practice: question,
    check: question,
  })).length(3),
}).refine(({ skills }) => {
  const questions = skills.flatMap(s => [s.diagnosis, s.practice, s.check]);
  return new Set(skills.map(s => normalize(s.title))).size === skills.length
    && new Set(questions.map(q => normalize(q.prompt))).size === questions.length;
});

export type PreparationSkill = z.infer<typeof preparationResponse>["skills"][number];
export type PreparationQuestion = PreparationSkill["diagnosis"];

export function skillsToReinforce(skills: PreparationSkill[], answers: number[]) {
  return skills.filter((skill, index) => answers[index] !== skill.diagnosis.correctIndex);
}
