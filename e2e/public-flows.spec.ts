import { expect, test, type Page } from "@playwright/test";

async function waitUntilReactIsReady(page: Page, selector: string) {
  await page.waitForFunction((target) => {
    const element = document.querySelector(target);
    if (!element) return false;
    return Object.getOwnPropertyNames(element).some((key) => key.startsWith("__react"));
  }, selector);
}

test("free signup and Pro instructions have distinct destinations", async ({ page }) => {
  await page.goto("/");
  const pro = page.locator("article").filter({ hasText: "$5" });
  await expect(pro).toBeVisible();
  await expect(pro).toContainText("Pago Móvil");
  const start = pro.getByRole("link", { name: "Ver cómo activar Pro" });
  await expect(start).toHaveAttribute("href", "#activar-pro");
  await start.click();
  await expect(page.getByRole("heading", { name: "Cómo activar Pro" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ya tengo cuenta" })).toHaveAttribute("href", "/login?next=%2Fpro");
  await expect(page.locator("article").filter({ hasText: "Gratis" }).getByRole("link", { name: "Crear cuenta gratis" }))
    .toHaveAttribute("href", "/register");
});

test("the privacy policy names processors, WhatsApp consent and contact", async ({ page }) => {
  await page.goto("/privacidad");
  await expect(page.getByRole("heading", { name: "Política de Privacidad" })).toBeVisible();
  await expect(page.getByText("Supabase")).toBeVisible();
  await expect(page.getByText("OpenAI").first()).toBeVisible();
  await expect(page.getByText(/avisos por WhatsApp son opcionales/i)).toBeVisible();
  await expect(page.getByRole("link", { name: "ventas@kampus.app" })).toBeVisible();
});

test("the guided demo opens Modo examen without a login wall", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: "Recorrido de la demo" })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("link", { name: "Probar el diagnóstico gratis" }).click();
  await expect(page).toHaveURL(/\/modo-examen\?subject=.+examDate=/);
  const date = new URL(page.url()).searchParams.get("examDate");
  expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByLabel("Fecha del examen")).toHaveValue(date!);
  await expect(page.getByRole("button", { name: /Empezar diagnóstico/ })).toBeEnabled();
});

test("the Pro page sends guests to login", async ({ page }) => {
  await page.goto("/pro");
  await expect(page).toHaveURL(/\/login/);
});

test("a wrong password stays on the login page", async ({ page }) => {
  await page.goto("/login");
  await waitUntilReactIsReady(page, "form");
  await page.getByPlaceholder("ejemplo@email.com").fill("playwright-no-account@example.com");
  await page.getByPlaceholder("••••••••").fill("not-a-real-password");
  await page.locator("form").getByRole("button", { name: "Entrar" }).click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText("Correo o contraseña incorrectos")).toBeVisible();
});

test("an empty login form does not leave the page", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByLabel("Correo")).toBeVisible();
});

test("a hostile next parameter does not leave the app", async ({ page }) => {
  await page.goto("/login?next=https://evil.example/phish");
  await expect(page).toHaveURL(/127\.0\.0\.1:3002\/login/);
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
});

test("the mobile menu opens and closes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings");
  await waitUntilReactIsReady(page, "header button");
  await page.getByRole("button", { name: "Abrir navegación" }).click();
  await expect(page.getByRole("link", { name: "Hoy" })).toBeVisible();
  await page.getByRole("button", { name: "Cerrar navegación" }).click();
  await expect(page.getByRole("button", { name: "Abrir navegación" })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow).toBe(false);
});

test("a demo exam keeps its date, time budget and plan when returning from the Tutor", async ({ page }) => {
  await page.route("**/api/cram/diagnose", (route) => route.fulfill({ json: { questions: [
    { topic: "Integrales", question: "¿Cuál es \\(\\int 3x^2 \\, dx\\)?",
      options: ["\\(x^3+C\\)", "6x+C", "\\(\\frac{3x^3}{3}+C\\)", "3x+C"], answerIndex: 0 },
    { topic: "Sustitución", question: "¿Cuánto es 2 + 2?", options: ["4", "9", "6", "2"], answerIndex: 0 },
  ] } }));
  await page.route("**/api/cram/plan", async (route) => {
    const data = route.request().postDataJSON();
    expect(data).toMatchObject({ subject: "Cálculo", daysLeft: 5, hoursPerDay: 2 });
    expect(data.diagnostic).toContainEqual({ topic: "Integrales", correct: 1, total: 1 });
    const block = { day: 5, title: "Bloque", why: "Repasa", actions: ["Practica"], kind: "review" };
    await route.fulfill({ json: { plan: { headline: "Prueba sobre el límite", blocks: [
      { ...block, minutes: 120 }, { ...block, minutes: 30 },
    ] } } });
  });
  await page.goto("/demo");
  const entry = page.getByRole("link", { name: "Probar el diagnóstico gratis" });
  await expect(entry).toBeVisible({ timeout: 30_000 });
  const href = await entry.getAttribute("href");
  const examDate = new URL(href!, page.url()).searchParams.get("examDate")!;
  await entry.click();
  await expect(page.getByLabel("Fecha del examen")).toHaveValue(examDate);
  await expect(page.getByLabel("Materia")).toHaveValue("Cálculo");
  await page.getByRole("button", { name: /Empezar diagnóstico/ }).click();
  await expect(page.locator(".katex-mathml math").first()).toBeAttached();
  await page.getByRole("button", { name: /3x elevado a 3 sobre 3/ }).click();
  await expect(page.getByText("Respuesta correcta.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Siguiente" }).click();
  await page.getByRole("button", { name: "9", exact: true }).click();
  await page.getByRole("button", { name: "Ver mi plan" }).click();
  await expect(page.getByText("Diagnóstico: 1/2")).toBeVisible();
  await expect(page.getByText("Práctica: Sustitución").first()).toBeVisible();
  await expect(page.getByText("Día 5 · 120 min", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Día 5 · 30 min", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "No contar esta pregunta" }).click();
  await expect(page.getByText("Diagnóstico: 1/1")).toBeVisible();
  await expect(page.getByText("Plan ajustado a las preguntas que cuentan.", { exact: false })).toBeVisible();
  await expect(page.getByText("Práctica: Sustitución")).toHaveCount(0);
  await page.getByRole("button", { name: "Marcar bloque 1 como hecho" }).click();
  await page.getByRole("link", { name: "Reforzar con el Tutor IA" }).click();
  await expect(page.getByText("Prueba gratis del Tutor IA en la demo.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Volver a mi plan" }).click();
  await expect(page.getByRole("heading", { name: "Tu plan" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Marcar bloque 1 como pendiente" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Diagnóstico: 1/1")).toBeVisible();
  await expect(page.getByRole("button", { name: "Marcar bloque 1 como pendiente" })).toBeVisible();
});

test("light and dark appearance follow the student across pages and reloads", async ({ page }, testInfo) => {
  await page.goto("/");
  const root = page.locator("html");
  const light = page.getByRole("button", { name: "Vista clara", exact: true });
  const dark = page.getByRole("button", { name: "Vista oscura", exact: true });
  await expect(root).toHaveAttribute("data-kampus-theme", "dark");
  await expect(dark).toHaveAttribute("aria-pressed", "true");
  const heading = page.getByRole("heading", { name: /Deja de adivinar/ });
  await expect(heading).toBeVisible();
  const colorWhileDark = await heading.evaluate((element) => getComputedStyle(element).color);

  await light.focus();
  await light.press("Enter");
  await expect(root).toHaveAttribute("data-kampus-theme", "light");
  await expect(root).toHaveCSS("color-scheme", "light");
  await expect(light).toHaveAttribute("aria-pressed", "true");
  await expect(heading).not.toHaveCSS("color", colorWhileDark);
  await expect(page.getByRole("link", { name: "Probar sin registrarme" })).toHaveCSS("color", "rgb(255, 255, 255)");
  await page.screenshot({ animations: "disabled", path: testInfo.outputPath("light-home.png") });

  await page.reload();
  await expect(light).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Probar sin registrarme" }).click();
  await expect(page).toHaveURL(/\/today/);
  await expect(light).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Tu misión de hoy" })).toBeVisible();
  await expect(page.locator("main#contenido")).toHaveCSS("color", "rgb(32, 43, 69)");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  expect(overflow).toBe(false);

  await page.getByRole("link", { name: "Probar el diagnóstico gratis" }).click();
  await expect(page.getByLabel("Fecha del examen")).toHaveCSS("color-scheme", "light");
  await page.screenshot({ animations: "disabled", path: testInfo.outputPath("light-exam.png") });
  await dark.click();
  await expect(dark).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Fecha del examen")).toHaveCSS("color-scheme", "dark");
  await page.screenshot({ animations: "disabled", path: testInfo.outputPath("dark-exam.png") });
  await page.goto("/login");
  await expect(dark).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Entrar", exact: true })).toBeVisible();
});

test("a saved light appearance is applied even before the app hydrates", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kampus.appearance.v1", "light"));
  await page.route("**/_next/static/**", (route) =>
    route.request().resourceType() === "script" ? route.abort() : route.continue(),
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-kampus-theme", "light");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
});

test("Vida real preserves a targeted diagnosis and measures a new problem after one week", async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date("2026-12-13T16:00:00Z"));
  await page.goto("/demo");
  await page.getByRole("link", { name: "Probar el reto de porcentajes" }).click({ timeout: 40_000 });
  await expect(page.getByRole("heading", { name: "Porcentajes y descuentos" })).toBeVisible();
  await page.getByRole("button", { name: "Empezar el diagnóstico" }).click();
  await page.getByRole("button", { name: "US$ 100,00", exact: true }).click();
  await expect(page.getByText(/Los dos porcentajes no se cancelan/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Los dos porcentajes no se cancelan/)).toBeVisible();
  await page.getByRole("button", { name: "Siguiente pregunta" }).click();
  await page.getByRole("button", { name: "US$ 170,00", exact: true }).click();
  await page.getByRole("button", { name: "Siguiente pregunta" }).click();
  await page.getByRole("button", { name: "US$ 90,00", exact: true }).click();
  await page.getByRole("button", { name: "Pasar a los retos" }).click();
  await page.getByRole("button", { name: "20%", exact: true }).click();
  await page.getByLabel("Tu respuesta en dólares").fill("200");
  await page.getByRole("button", { name: "Comprobar respuesta" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Todavía no coincide" })).toBeVisible();
  await expect(page.getByText(/Calcula primero el precio con aumento/)).toBeVisible();
  await page.screenshot({ animations: "disabled", path: testInfo.outputPath("reteaching.png") });
  await page.getByLabel("Tu respuesta en dólares").fill("192,00");
  await page.getByRole("button", { name: "Comprobar respuesta" }).click();
  await page.getByRole("button", { name: "Siguiente reto" }).click();
  await page.getByLabel("Tu respuesta en dólares").fill("60");
  await page.getByRole("button", { name: "Comprobar respuesta" }).click();
  await page.getByRole("button", { name: "Siguiente reto" }).click();
  await page.getByLabel("Tu respuesta en dólares").fill("180");
  await page.getByRole("button", { name: "Comprobar respuesta" }).click();
  await page.getByRole("button", { name: "Programar mi repaso" }).click();
  await expect(page.getByText(/20 de diciembre de 2026/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Empezar el repaso" })).toHaveCount(0);
  await page.getByText("Compartir resultado sin nombre", { exact: true }).click();
  const before = await page.getByLabel("Código del resultado").inputValue();
  expect(JSON.parse(before)).toMatchObject({ baseline: [0, 2, 3], checked: null });
  await page.goBack();
  await page.clock.setFixedTime(new Date("2026-12-20T16:00:00Z"));
  await page.reload();
  await page.getByRole("link", { name: "Hacer mi repaso de porcentajes" }).click();
  await page.getByRole("button", { name: "Empezar el repaso" }).click();
  await expect(page.getByText(/Una entrada cuesta US\$ 250/)).toBeVisible();
  for (const answer of ["247,50", "120", "80"]) {
    await page.getByLabel("Tu respuesta en dólares").fill(answer);
    await page.getByRole("button", { name: "Guardar respuesta" }).click();
  }
  await expect(page.getByText(/Diagnóstico: 2\/3. Repaso sin pistas: 2\/3/)).toBeVisible();
  await page.getByText("Compartir resultado sin nombre", { exact: true }).click();
  const after = await page.getByLabel("Código del resultado").inputValue();
  expect(JSON.parse(after)).toMatchObject({ baseline: [0, 2, 3], checked: [true, false, true] });
  await page.getByRole("link", { name: "Ver la demo del panel docente" }).click();
  await page.getByRole("button", { name: "Ver un ejemplo" }).click();
  await expect(page.getByText("Ejemplo con datos ficticios")).toBeVisible();
  await page.getByLabel("Códigos de resultados").fill(before + "\n" + after);
  await page.getByRole("button", { name: "Ver resultados del grupo" }).click();
  await expect(page.getByText("1 resultado válido")).toBeVisible();
  await expect(page.getByText(/Se combinó 1 código repetido/)).toBeVisible();
  await expect(page.getByText(/Opción a conversar: US\$ 100,00/)).toBeVisible();
  await page.screenshot({ animations: "disabled", path: testInfo.outputPath("teacher.png") });
});
