import { describe, expect, it } from "vitest";

import { LEARNING_CATALOG } from "./catalog";
import { preparationRequest, preparationResponse, skillsToReinforce } from "./preparation";

const skills = LEARNING_CATALOG.slice(0, 3).map(item => ({
  title: item.title, lesson: item.miniLesson,
  diagnosis: item.diagnosis, practice: item.practice, check: item.review,
}));

describe("propedéutico", () => {
  it("accepts academic and practical topics without a preset", () => {
    for (const subject of ["Contabilidad I", "Excel para presupuestos", "Fotografía de producto"]) {
      expect(preparationRequest.parse({ subject }).subject).toBe(subject);
    }
    expect(preparationRequest.safeParse({ subject: "  " }).success).toBe(false);
    expect(preparationRequest.safeParse({ subject: "Inglés", goal: "a".repeat(301) }).success).toBe(false);
  });

  it("validates the three skills and rejects duplicate questions and invalid answers", () => {
    expect(preparationResponse.safeParse({ skills }).success).toBe(true);
    expect(preparationResponse.safeParse({ skills: skills.slice(0, 1) }).success).toBe(false);
    const [first, ...rest] = skills;
    expect(preparationResponse.safeParse({ skills: [{ ...first, check: first.practice }, ...rest] }).success).toBe(false);
    expect(preparationResponse.safeParse({
      skills: [{ ...first, diagnosis: { ...first.diagnosis, correctIndex: 3 } }, ...rest],
    }).success).toBe(false);
  });

  it("suggests only the skills where the diagnostic was missed", () => {
    const key = skills.map(skill => skill.diagnosis.correctIndex);
    expect(skillsToReinforce(skills, key)).toEqual([]);
    expect(skillsToReinforce(skills, [key[0], (key[1] + 1) % 3, key[2]])).toEqual([skills[1]]);
  });
});
