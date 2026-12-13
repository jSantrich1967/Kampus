import { expect, test } from "@playwright/test";
import { jsPDF } from "jspdf";

const notes = [
  [
    "En una red informatica, el enrutador dirige paquetes entre redes que tienen direcciones distintas.",
    "Una red informatica utiliza protocolos para acordar como se transmite la informacion digital.",
    "En una red informatica, un conmutador conecta equipos de un mismo segmento local.",
  ],
  [
    "Una red informatica asigna direcciones a los dispositivos para identificar el origen y el destino.",
    "En una red informatica, los paquetes transportan fragmentos de datos junto con informacion de control.",
    "La seguridad de una red informatica depende de configurar permisos y mantener los equipos actualizados.",
  ],
];

function pdfBuffer() {
  const pdf = new jsPDF({ putOnlyUsedFonts: true });
  notes.forEach((paragraphs, index) => {
    if (index) pdf.addPage();
    let height = 25;
    for (const paragraph of paragraphs) {
      const lines = pdf.splitTextToSize(paragraph, 165) as string[];
      pdf.text(lines, 20, height);
      height += 8 * lines.length + 5;
    }
  });
  return Buffer.from(pdf.output("arraybuffer"));
}

test("PDF in an arbitrary subject leads to a hint, real page citations, and a delayed clean question", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-13T16:00:00Z"));
  await page.goto("/demo");
  await page.getByRole("link", { name: "Abrir mi mapa de aprendizaje" }).click({ timeout: 40_000 });
  await expect(page.getByRole("heading", { name: "Mi mapa de aprendizaje" })).toBeVisible();
  await page.getByRole("button", { name: "Desde mis apuntes", exact: true }).click();
  await page.getByLabel("Materia del PDF").fill("Tecnología");
  await page.getByLabel("Tema que aparece en el PDF").fill("Red informática");
  await page.getByLabel("Archivo PDF").setInputFiles({ name: "Unidad de redes.pdf", mimeType: "application/pdf", buffer: pdfBuffer() });
  await page.getByRole("button", { name: "Preparar práctica del PDF" }).click();
  await expect(page.getByRole("region", { name: "Vista previa de la práctica" })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Desde la página").fill("2");
  await page.getByRole("button", { name: "Preparar práctica del PDF" }).click();
  await expect(page.getByText(/Fuente: Unidad de redes\.pdf, página 2/)).toBeVisible();
  await page.getByRole("button", { name: "Añadir práctica al mapa" }).click();
  await page.getByRole("button", { name: "Empezar diagnóstico: Red informática", exact: true }).click();

  const quote = page.locator("blockquote");
  const answer = page.getByRole("button", { name: "Comprobar respuesta", exact: true });
  let legend = await page.locator("legend").innerText();
  const diagnosis = legend;
  const resolveOption = async () => {
    const prompt = legend.match(/«(.*)»/)?.[1] ?? "";
    const options = await page.getByRole("radio").evaluateAll(
      fields => fields.map(field => (field.closest("label")?.textContent ?? "").trim()),
    );
    const actual = options.find(choice => notes[1].includes(prompt.replace("[…]", choice)));
    expect(actual).toBeTruthy();
    return { correct: actual!, wrong: options.find(choice => choice !== actual)! };
  };

  await expect(quote).toHaveCount(0);
  const firstOptions = await resolveOption();
  await page.getByRole("radio", { name: firstOptions.correct, exact: true }).check();
  await answer.click();
  await expect(page.getByRole("heading", { name: "Diagnóstico inicial" })).toBeVisible();
  await expect(page.getByText("Fuente: Unidad de redes.pdf · página 2 del PDF", { exact: true })).toBeVisible();
  expect(notes[1]).toContain(await quote.innerText());

  await page.getByRole("button", { name: "Pasar a la práctica" }).click();
  await expect(quote).toHaveCount(0);
  legend = await page.locator("legend").innerText();
  expect(legend).not.toBe(diagnosis);
  const practice = legend;
  const practiceOptions = await resolveOption();
  await page.getByRole("radio", { name: practiceOptions.wrong, exact: true }).check();
  await answer.click();
  await expect(page.getByText("Pista para volver a intentar", { exact: true })).toBeVisible();
  await expect(quote).toHaveCount(0);
  await page.getByRole("radio", { name: practiceOptions.correct, exact: true }).check();
  await answer.click();
  await expect(quote).toBeVisible();
  expect(notes[1]).toContain(await quote.innerText());
  await page.getByRole("button", { name: "Programar mi repaso" }).click();
  await expect(page.getByText("20 de diciembre de 2026", { exact: true })).toBeVisible();

  await page.clock.setFixedTime(new Date("2026-12-20T16:00:00Z"));
  await page.reload();
  await page.getByRole("button", { name: "Hacer repaso: Red informática", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Repaso sin pistas" })).toBeVisible();
  await expect(quote).toHaveCount(0);
  await expect(page.getByText("Pista para volver a intentar", { exact: true })).toHaveCount(0);
  legend = await page.locator("legend").innerText();
  expect(legend).not.toBe(diagnosis);
  expect(legend).not.toBe(practice);
  const review = await resolveOption();
  await page.getByRole("radio", { name: review.correct, exact: true }).check();
  await answer.click();
  await expect(page.getByRole("heading", { name: "Resultado del repaso" })).toBeVisible();
  await expect(quote).toBeVisible();
  expect(notes[1]).toContain(await quote.innerText());
});
