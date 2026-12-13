import { describe, expect, it } from "vitest";

import { learningSkillSchema } from "@/lib/learning/model";
import { buildSourceSkill, flatPdfText, type SourcePage } from "@/lib/learning/source-practice";

const history: SourcePage[] = [
  {
    page: 1,
    text: `El comercio colonial intercambiaba mercancías entre territorios,
          aunque estaba sujeto a restricciones impuestas por diferentes autoridades.
          La expansión del comercio colonial benefició a comerciantes locales y concentró recursos fiscales.
          Las regulaciones del comercio colonial determinaron rutas marítimas y controlaron los puertos.`,
  },
  {
    page: 2,
    text: `En el comercio colonial, los impuestos aduaneros financiaban parte de la administración de los territorios.
          La apertura del comercio colonial alteró las relaciones económicas entre varias regiones americanas.
          Los permisos del comercio colonial daban prioridad a determinados intermediarios y transportistas.`,
  },
];

describe("práctica con fuentes verificables", () => {
  it("supera el esquema compartido y cada pregunta usa una cita literal de su página", () => {
    const result = buildSourceSkill({
      pages: history, filename: "Mi clase.pdf", subject: "Historia", title: "Comercio colonial", startPage: 2,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { skill } = result;
    expect(skill.id).toMatch(/^apuntes-/);
    expect(learningSkillSchema.safeParse(skill).success).toBe(true);
    const forms = [skill.diagnosis, skill.practice, skill.review];
    expect(new Set(forms.map(q => q.source?.quote)).size).toBe(3);
    expect(new Set(forms.map(q => q.choices[q.correctIndex].toLowerCase())).size).toBe(3);
    for (const q of forms) {
      expect(q.source?.page).toBe(2);
      expect(q.source?.title).toBe("Mi clase.pdf");
      expect(flatPdfText(history[1].text)).toContain(q.source?.quote);
      expect(q.prompt).not.toContain(q.source?.quote);
      expect(q.prompt.replace("[…]", q.choices[q.correctIndex])).toContain(q.source?.quote);
      expect(q.choices).toHaveLength(4);
    }
  });

  it("devuelve error para escaneos sin texto suficiente y temas ajenos a la fuente", () => {
    expect(buildSourceSkill({ pages: [{ page: 1, text: "Pág. 1" }], filename: "Foto.pdf", subject: "Historia", title: "Comercio" })).toMatchObject({
      ok: false, error: expect.stringContaining("tres frases"),
    });
    expect(buildSourceSkill({ pages: history, filename: "Mi clase.pdf", subject: "Física", title: "Magnetismo" })).toMatchObject({
      ok: false, error: expect.stringContaining("No encuentro las palabras del tema"),
    });
  });

  it("no atribuye palabras del resto del documento al rango elegido", () => {
    expect(buildSourceSkill({
      pages: history,
      filename: "Mi clase.pdf",
      subject: "Historia",
      title: "Impuestos aduaneros",
      startPage: 1,
      endPage: 1,
    })).toMatchObject({ ok: false });
  });
});
