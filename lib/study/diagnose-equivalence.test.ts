import { describe, expect, it } from "vitest";
import { equivalentDiagnosisOptions, hasDuplicateDiagnosisOptions } from "./diagnose-equivalence";
import { reviewDiagnosis, scoreDiagnosisTopics } from "./diagnose-review";
import { mathChoiceLabel, splitMathSegments } from "./math-segments";

describe("diagnosis answer integrity", () => {
  it("recognizes the exact audited equivalence", () => {
    const alternative = "\\( \\frac{3x^3}{3} + C \\)";
    const options = ["$x^3+C$", "6x+C", alternative, "3x+C"];
    expect(equivalentDiagnosisOptions(options[0], options[2])).toBe(true);
    expect(equivalentDiagnosisOptions("x³ + C", "(3x^3)/3 + C")).toBe(true);
    expect(equivalentDiagnosisOptions("2x + 4", "4 + 2x")).toBe(true);
    expect(equivalentDiagnosisOptions("x³ + C", "x² + C")).toBe(false);
    expect(equivalentDiagnosisOptions("x", "1/x")).toBe(false);
    expect(equivalentDiagnosisOptions("Sí, siempre", "No, nunca")).toBe(false);
    expect(hasDuplicateDiagnosisOptions(options)).toBe(true);
    expect(reviewDiagnosis([{ topic: "Integrales", options, answerIndex: 0 }], [2])[0]?.matched).toBe(true);
  });

  it("does not send an excluded question in the topic scores", () => {
    const items = reviewDiagnosis([
      { topic: "Integrales", options: ["x", "2x"], answerIndex: 0 },
      { topic: "Sustitución", options: ["2", "4"], answerIndex: 0 },
    ], [1, 0]);
    expect(scoreDiagnosisTopics(items, new Set([0]))).toEqual([{ topic: "Sustitución", correct: 1, total: 1 }]);
  });

  it("keeps prose outside the full LaTeX expression and names the mathematical option", () => {
    expect(splitMathSegments("Calcula \\(\\int 3x^2 \\, dx\\).")).toEqual([
      { kind: "text", value: "Calcula " },
      { kind: "math", value: "\\int 3x^2 \\, dx" },
      { kind: "text", value: "." },
    ]);
    expect(splitMathSegments("\\[x^3\\]")).toEqual([{ kind: "math", value: "x^3" }]);
    expect(mathChoiceLabel("\\(x^3 + C\\)")).toBe("x elevado a 3 + C");
  });
});
