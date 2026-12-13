// @vitest-environment node
import { jsPDF } from "jspdf";
import { describe, expect, it } from "vitest";

import { POST } from "./route";

const p1 = "La primera pagina explica como cambia la luz cuando se propaga en el aire.";
const p2 = "La segunda pagina explica las diferencias entre la reflexion y la refraccion.";
const pdf = (pages: string[]) => {
  const doc = new jsPDF({ putOnlyUsedFonts: true });
  pages.forEach((p, i) => {
    if (i) doc.addPage();
    if (p) doc.text(p, 20, 30);
  });
  return doc.output("arraybuffer");
};
const raw = (body: BodyInit, extra?: Record<string, string>) =>
  new Request("http://localhost/api/learning/source", {
    method: "POST",
    headers: { "content-type": "application/pdf", "x-forwarded-for": "203.0.113.1", ...extra },
    body,
  });

describe("POST /api/learning/source", () => {
  it("extrae números de página reales y no permite almacenar la respuesta en caché", async () => {
    const response = await POST(raw(pdf([p1, p2])));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const result = await response.json();
    expect(result.total).toBe(2);
    expect(result.pages).toEqual([
      { page: 1, text: p1 },
      { page: 2, text: p2 },
    ]);
  });

  it("rechaza archivos no PDF, entradas vacías de texto y archivos grandes", async () => {
    expect((await POST(raw("not a PDF"))).status).toBe(415);
    expect((await POST(raw(pdf([""])))).status).toBe(422);
    expect((await POST(raw(pdf([p1]), { "content-length": "4000000" }))).status).toBe(413);
  });

  it("rechaza documentos más largos que el rango admitido", async () => {
    const response = await POST(raw(pdf(Array.from({ length: 21 }, () => p1))));
    expect(response.status).toBe(422);
    expect((await response.json()).error).toContain("20 páginas");
  });

  it("rechaza los envíos iniciados desde páginas ajenas", async () => {
    expect((await POST(raw(pdf([p1]), { "sec-fetch-site": "cross-site" }))).status).toBe(403);
  });
});
