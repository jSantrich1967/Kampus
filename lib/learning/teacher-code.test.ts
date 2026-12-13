import { describe, expect, it } from "vitest";
import {
  aggregateLearningReports, decodeLearningAssignment, decodeLearningReport, encodeLearningAssignment, encodeLearningReport,
  type LearningAssignment, type LearningReport,
} from "./teacher-code";

const main: LearningReport = {
  v: 1, id: "attempt-1", skillId: "historia-fuentes", subject: "Historia", skillTitle: "Contrastar fuentes",
  error: "Trata un testimonio como prueba definitiva.", before: false, after: null,
};
const ticket: LearningAssignment = {
  v: 1, id: "teacher-work", title: "Una prueba más", subject: "Historia", skillId: "historia-fuentes",
  skillTitle: "Contrastar fuentes", instructions: "Compara dos testimonios del mismo acontecimiento.",
  prompt: "¿Qué permite comprobar que dos fuentes son independientes?",
  choices: ["No se copiaron entre sí.", "Tienen la misma ortografía."], correctIndex: 0,
  explanation: "Una fuente independiente aporta evidencia que no depende de la otra.",
};

describe("portable, anonymous learning codes", () => {
  it("round-trips reports and teacher assignments without a subject list or identities", () => {
    expect(decodeLearningReport(encodeLearningReport(main))).toEqual(main);
    const art = { ...ticket, subject: "Taller de cerámica", skillTitle: "Contraste en esmaltes" };
    expect(decodeLearningAssignment(encodeLearningAssignment(art))).toEqual(art);
    expect(decodeLearningReport(JSON.stringify({ ...main, studentName: "Nombre de prueba" }))).toBeNull();
    expect(decodeLearningReport(encodeLearningAssignment(ticket))).toBeNull();
  });

  it("rejects missing evidence and ambiguous or out-of-range answer choices", () => {
    expect(encodeLearningReport({ ...main, before: null, after: null })).toBe("");
    expect(decodeLearningAssignment(JSON.stringify({ ...ticket, correctIndex: 3 }))).toBeNull();
    expect(decodeLearningAssignment(JSON.stringify({ ...ticket, choices: ["Sí", "  SÍ  "] }))).toBeNull();
    expect(decodeLearningAssignment("x".repeat(8000))).toBeNull();
  });

  it("compares before/after only on the same respondent's paired results, without fabricating causal claims", () => {
    const output = aggregateLearningReports([
      encodeLearningReport(main),
      encodeLearningReport({ ...main, after: true }),
      encodeLearningReport({ ...main, id: "attempt-2" }),
      encodeLearningReport({ ...main, id: "attempt-3", error: null, before: true, after: false }),
      encodeLearningReport({ ...main, id: "attempt-4", error: null, before: null, after: true }),
      "not a code",
    ].join("\n"));
    expect(output).toMatchObject({ count: 4, duplicates: 1, conflicts: 0, malformed: 1 });
    expect(output.groups).toHaveLength(1);
    expect(output.groups[0]).toMatchObject({
      reports: 4, diagnosticCount: 3, correctBefore: 1, followUpCount: 3, correctAfter: 2, pairedCount: 2,
      pairedBefore: 1, pairedAfter: 1, recovered: 1,
      misconceptions: [{ error: main.error, count: 2 }],
    });
  });

  it("keeps teacher activities separate and never replaces the observed first result with a conflicting copy", () => {
    const output = aggregateLearningReports([
      encodeLearningReport(main),
      encodeLearningReport({ ...main, after: false }),
      encodeLearningReport({ ...main, after: true }),
      encodeLearningReport({ ...main, error: null, before: null, after: true, assignmentId: ticket.id }),
      encodeLearningReport({ ...main, subject: "Sociología" }),
    ].join("\n"));
    expect(output).toMatchObject({ count: 3, duplicates: 2, conflicts: 1 });
    expect(output.groups).toHaveLength(3);
    expect(output.groups[0]).toMatchObject({ subject: "Historia", pairedCount: 1, pairedAfter: 0 });
    expect(output.groups[1]).toMatchObject({ assignmentId: ticket.id, followUpCount: 1, correctAfter: 1, pairedCount: 0 });
  });
});
