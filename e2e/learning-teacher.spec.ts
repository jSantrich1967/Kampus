import { expect, test } from "@playwright/test";

test("teacher reviews a real question and assigns a portable practice code in another subject", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Recorrido de la demo" })).toBeVisible({ timeout: 40_000 });
  await page.goto("/teaching/aprendizaje");
  await page.getByRole("button", { name: "Ver ejemplo multiasignatura" }).click();
  await expect(page.getByText("Ejemplo con datos ficticios")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Una variable a la vez" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contrastar fuentes" })).toBeVisible();
  await page.getByRole("button", { name: "Preparar intervención: Historia, Contrastar fuentes" }).click();
  await expect(page.getByLabel("Plan de cinco minutos")).toHaveValue(/Minuto 1/);
  await page.getByLabel("Título de la actividad").fill("Verificar nuestra afirmación");
  await page.getByRole("button", { name: "Revisar actividad" }).click();
  await expect(page.getByRole("region", { name: "Vista previa de la pregunta de salida" })).toBeVisible();
  await expect(page.getByText("Registros independientes de varios barrios fechados ese día", { exact: false }).last()).toBeVisible();
  await page.getByRole("button", { name: "Generar código para asignar" }).click();
  const raw = await page.getByLabel("Código de la actividad").inputValue();
  expect(JSON.parse(raw).instructions).not.toContain("Minuto 1");
  expect(JSON.parse(raw)).toMatchObject({
    v: 1, skillId: "historia-perspectiva", subject: "Historia",
    title: "Verificar nuestra afirmación", correctIndex: 0,
  });
});


test("teacher prepares PDF-backed practice and checks the source before sharing", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Recorrido de la demo" })).toBeVisible({ timeout: 40_000 });
  await page.goto("/teaching/aprendizaje");
  await page.getByText("Preparar una actividad desde un PDF",{exact:true}).click();
  await page.getByRole("button",{name:"Probar con un PDF de ejemplo",exact:true}).click();
  await page.getByRole("button",{name:"Preparar una pregunta de salida del PDF",exact:true}).click({timeout:30_000});
  await expect(page.getByRole("textbox",{name:"Pregunta nueva, sin pistas",exact:true})).not.toHaveValue("");
  await expect(page.getByRole("textbox",{name:"Explicación para mostrar después del intento",exact:true})).toHaveValue(/página [12] del PDF/);
  await page.getByRole("button",{name:"Revisar actividad",exact:true}).click();
  await expect(page.getByRole("region",{name:"Vista previa de la pregunta de salida"})).toBeVisible();
  await page.getByRole("button",{name:"Generar código para asignar",exact:true}).click();
  expect(JSON.parse(await page.getByLabel("Código de la actividad",{exact:true}).inputValue())).toMatchObject({subject:"Biología",skillTitle:"Fotosíntesis"});
});
