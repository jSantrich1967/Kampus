import {expect,test,type Page} from "@playwright/test";
import {decodeLearningReport,encodeLearningAssignment} from "../lib/learning/teacher-code";

async function submit(page:Page,text:string) {
  await page.getByRole("radio",{name:text,exact:true}).check();
  await page.getByRole("button",{name:"Comprobar respuesta",exact:true}).click();
}

async function completePractice(page:Page,title:string,diagnosis:string,practice:string) {
  await page.getByRole("button",{name:"Empezar diagnóstico: "+title,exact:true}).click();
  await submit(page,diagnosis);
  await page.getByRole("button",{name:"Pasar a la práctica",exact:true}).click();
  await submit(page,practice);
  await page.getByRole("button",{name:"Programar mi repaso",exact:true}).click();
  await expect(page.getByText(/Vuelve el 20 de diciembre de 2026/)).toBeVisible();
  await page.getByRole("button",{name:"Volver a mi mapa",exact:true}).click();
}

test("learning map alternates due reviews in science and literature without giving away solutions",async({page},testInfo)=>{
  await page.clock.setFixedTime(new Date("2026-12-13T16:00:00Z"));
  await page.goto("/demo");
  await page.getByRole("link",{name:"Abrir mi mapa de aprendizaje",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Mi mapa de aprendizaje",exact:true})).toBeVisible();
  const filter=page.getByLabel("Filtrar por materia");
  await filter.selectOption("Ciencias naturales");
  await expect(page.getByRole("heading",{name:"Una variable a la vez",exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Afirmación y evidencia",exact:true})).toHaveCount(0);
  await filter.selectOption("");
  await completePractice(page,"Una variable a la vez","Distinta especie y distinta luz","Cantidad de sal, volumen de agua y agitación");
  await completePractice(page,"Afirmación y evidencia","La biblioteca tiene un patio","Las hojas impresas pasaron de 300 a 180 con el mismo número de estudiantes");
  await expect(page.getByRole("button",{name:"Empezar repaso mezclado",exact:true})).toHaveCount(0);
  await page.screenshot({path:testInfo.outputPath("mapa.png"),animations:"disabled",fullPage:true});

  await page.clock.setFixedTime(new Date("2026-12-20T16:00:00Z"));
  await page.reload();
  await page.getByRole("button",{name:"Empezar repaso mezclado",exact:true}).click();
  await expect(page.getByText("Repaso sin pistas",{exact:true})).toBeVisible();
  await expect(page.getByText(/Cambiar solo las alas/)).toHaveCount(0);
  await submit(page,"Mismo papel y condiciones de lanzamiento, cambiar solo la forma");
  await expect(page.getByText(/Cambiar solo las alas/)).toBeVisible();
  await page.getByText("Compartir resultado sin nombre",{exact:true}).click();
  expect(decodeLearningReport(await page.getByLabel("Código del resultado",{exact:true}).inputValue())).toMatchObject({
    subject:"Ciencias naturales",before:false,after:true,error:"No se puede separar luz de especie.",
  });
  await page.getByRole("button",{name:"Siguiente repaso",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Afirmación y evidencia",exact:true})).toBeVisible();
  await submit(page,"Una foto de una bicicleta");
  await expect(page.getByText("Todavía por reforzar",{exact:true})).toBeVisible();
});

test("teacher ticket opens in student mode and exports one comparable anonymous result",async({page})=>{
  await page.clock.setFixedTime(new Date("2026-12-13T16:00:00Z"));
  await page.goto("/demo");
  await page.getByRole("link",{name:"Abrir mi mapa de aprendizaje",exact:true}).click();
  await page.getByRole("button",{name:"Empezar diagnóstico: Una variable a la vez",exact:true}).click();
  await submit(page,"Distinta especie y distinta luz");
  await page.getByRole("button",{name:"Actividad del docente",exact:true}).click();
  await page.getByLabel("Código de actividad",{exact:true}).fill(encodeLearningAssignment({
    v:1,id:"actividad-e2e",skillId:"ciencias-controles",subject:"Ciencias naturales",skillTitle:"Una variable a la vez",
    title:"¿Qué variable cambia?",instructions:"Compara situaciones que sean iguales salvo el aislamiento.",
    prompt:"¿Qué factor cambias para probar el efecto del aislamiento?",choices:["Cambiar solo el aislamiento","Cambiar líquido y aislamiento"],
    correctIndex:0,explanation:"Cambia solo el factor de interés para interpretar la diferencia.",
  }));
  await page.getByRole("button",{name:"Abrir actividad",exact:true}).click();
  await submit(page,"Cambiar solo el aislamiento");
  await page.getByText("Compartir resultado sin nombre",{exact:true}).click();
  const result=await page.getByLabel("Código del resultado",{exact:true}).inputValue();
  expect(decodeLearningReport(result)).toMatchObject({assignmentId:"actividad-e2e",before:false,after:true});
  expect(JSON.parse(result)).not.toHaveProperty("name");
});
