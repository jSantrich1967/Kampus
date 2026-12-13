"use client";

import Link from "next/link";
import { ClipboardCheck, Lightbulb, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SourcePractice } from "@/components/learning/source-practice";
import type { LearningSkill } from "@/lib/learning/model";
import { useKampus } from "@/components/kampus/kampus-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isDemoBrowser } from "@/lib/demo/demo-session";
import {
  aggregateLearningReports,
  decodeLearningAssignment,
  encodeLearningAssignment,
  encodeLearningReport,
  MAX_LEARNING_REPORT_INPUT,
  type LearningAssignment,
  type LearningGroup,
  type LearningReport,
} from "@/lib/learning/teacher-code";

const STUDENT_PATH = "/study/aprendizaje";
const FIELD = "w-full rounded-xl border border-white/15 bg-slate-950/60 px-3 py-2.5 text-sm leading-6 text-slate-100 outline-none focus-visible:ring-2 focus-visible:ring-violet-500";
const MUTED = "text-sm leading-6 text-slate-400";

type TicketExample = Pick<LearningAssignment, "prompt" | "choices" | "correctIndex" | "explanation">;

const EXAMPLES: Record<string, TicketExample> = {
  "ciencias-controles": {
    prompt: "Dos semilleros reciben la misma luz y la misma agua. Solo uno recibe abono. ¿Qué factor cambió la investigadora?",
    choices: ["La cantidad de luz", "La presencia de abono", "La altura de las plantas"],
    correctIndex: 1,
    explanation: "La presencia de abono fue lo único que la investigadora varió. La altura sería una medida del resultado, no la variable manipulada.",
  },
  "historia-perspectiva": {
    prompt: "Una carta afirma que hubo protestas en todos los barrios. ¿Qué otra evidencia te ayudaría más a verificarlo?",
    choices: ["Registros independientes de varios barrios fechados ese día", "Otra transcripción de la misma carta", "Una descripción del paisaje en un barrio"],
    correctIndex: 0,
    explanation: "Los registros de varios barrios son independientes y permiten contrastar el alcance del testimonio. Repetir la misma carta no agrega evidencia.",
  },
  "lengua-evidencia": {
    prompt: "La tesis dice: «Nuestro barrio necesita más árboles para reducir el calor». ¿Qué dato respalda mejor esa idea?",
    choices: ["La mayoría de los árboles del barrio son altos", "En una medición local, las calles con árboles estaban 3 °C más frescas", "Los árboles pierden hojas durante algunas épocas"],
    correctIndex: 1,
    explanation: "La segunda opción conecta directamente la presencia de árboles con menor temperatura. Las otras son datos sobre árboles, pero no prueban esa relación.",
  },
};

const SAMPLE = [
  { subject: "Ciencias naturales", skillId: "ciencias-controles", skillTitle: "Una variable a la vez", error: "Confundir lo que se cambia con lo que se mide.", responses: [[false, true], [false, true], [true, true], [false, null]] },
  { subject: "Historia", skillId: "historia-perspectiva", skillTitle: "Contrastar fuentes", error: "Dar por confirmado un hecho porque una sola fuente lo afirma.", responses: [[false, true], [true, false], [true, true], [false, null]] },
  { subject: "Lengua y literatura", skillId: "lengua-evidencia", skillTitle: "Afirmación y evidencia", error: "Elegir un dato relacionado con el tema, pero que no respalda la idea.", responses: [[false, true], [false, false], [true, true], [true, null]] },
].flatMap(({ subject, skillId, skillTitle, error, responses }) =>
  responses.map(([before, after], i): LearningReport => ({
    v: 1, id: `ficticio-${i + 1}`, subject, skillId, skillTitle, before, after, error: before === false ? error : null,
  })),
).map(encodeLearningReport).join("\n");

type Draft = {
  subject: string;
  skillTitle: string;
  linkedSkillId: string;
  title: string;
  instructions: string;
  studentInstructions: string;
  prompt: string;
  options: [string, string, string, string];
  correctSlot: number;
  explanation: string;
};

const STUDENT_INSTRUCTIONS = "Responde por tu cuenta. Puedes compartir el resultado sin nombre con tu docente.";

const EMPTY_DRAFT: Draft = {
  subject: "", title: "", skillTitle: "", linkedSkillId: "", instructions: "", studentInstructions:STUDENT_INSTRUCTIONS, prompt: "", options: ["", "", "", ""], correctSlot: 0, explanation: "",
};

function intervention(group: LearningGroup): string {
  const common = group.misconceptions[0];
  return [
    common
      ? `Minuto 1: muestra un ejemplo del error «${common.error}» sin identificar a nadie.`
      : `Minuto 1: plantea un ejemplo breve sobre «${group.skillTitle}» antes de explicar la regla.`,
    "Minutos 2 a 4: compara un ejemplo correcto con uno incorrecto y pide al grupo que diga qué cambia y por qué.",
    "Minuto 5: deja una pregunta nueva del mismo tema y pide que la resuelvan sin pistas.",
  ].join("\n");
}

function draftFromGroup(group: LearningGroup): Draft {
  const example = EXAMPLES[group.skillId];
  return {
    subject: group.subject,
    skillTitle: group.skillTitle,
    linkedSkillId: group.skillId,
    title: `Salida: ${group.skillTitle}`.slice(0, 120),
    instructions: intervention(group),
    studentInstructions: STUDENT_INSTRUCTIONS,
    prompt: example?.prompt ?? "",
    options: [example?.choices[0] ?? "", example?.choices[1] ?? "", example?.choices[2] ?? "", example?.choices[3] ?? ""],
    correctSlot: example?.correctIndex ?? 0,
    explanation: example?.explanation ?? "",
  };
}

function randomId(): string {
  return globalThis.crypto.randomUUID();
}

function makeAssignment(draft: Draft): LearningAssignment | null {
  const chosen = draft.options.map((option, slot) => ({ option: option.trim(), slot })).filter(({ option }) => Boolean(option));
  const selected = chosen.findIndex(({ slot }) => slot === draft.correctSlot);
  if (selected < 0) return null;
  const id = randomId();
  const assignment: LearningAssignment = {
    v: 1, id, title: draft.title, subject: draft.subject, skillId: draft.linkedSkillId || `ticket-${id}`,
    skillTitle: draft.skillTitle, instructions: draft.studentInstructions, prompt: draft.prompt,
    choices: chosen.map(({ option }) => option), correctIndex: selected, explanation: draft.explanation,
  };
  return decodeLearningAssignment(encodeLearningAssignment(assignment));
}

function TeacherWorkspace() {
  const [input, setInput] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [sample, setSample] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [draftOpen, setDraftOpen] = useState(false);
  const [preview, setPreview] = useState<LearningAssignment | null>(null);
  const [code, setCode] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [formError, setFormError] = useState("");
  const computed = useMemo(() => aggregateLearningReports(submitted), [submitted]);
  const formTitle = useRef<HTMLHeadingElement>(null);
  const previewTitle = useRef<HTMLHeadingElement>(null);
  const [focusRequest, setFocusRequest] = useState<{ section: "form" | "preview" } | null>(null);

  useEffect(() => {
    if (!focusRequest) return;
    const element = focusRequest.section === "form" ? formTitle.current : previewTitle.current;
    element?.focus();
  }, [focusRequest]);

  const changeDraft = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((previous) => ({
      ...previous,
      [key]: value,
      ...(key === "skillTitle" || key === "subject" ? { linkedSkillId: "" } : {}),
    }));
    setPreview(null);
    setCode("");
    setCopyStatus("");
    setFormError("");
  };

  function prepare(group?: LearningGroup) {
    setDraft(group ? draftFromGroup(group) : { ...EMPTY_DRAFT });
    setDraftOpen(true);
    setFocusRequest({ section: "form" });
    setPreview(null);
    setCode("");
    setCopyStatus("");
    setFormError("");
  }

  function loadSource(skill: LearningSkill) {
    const q=skill.practice;
    const citation=q.source ? ` Fuente: ${q.source.title.slice(0,90)}, página ${q.source.page} del PDF.` : "";
    setDraft({
      subject:skill.subject,skillTitle:skill.title,linkedSkillId:skill.id,
      title:`Salida: ${skill.title}`,
      instructions:"Lee el fragmento junto al grupo, comprueba qué idea se entendió y pide que respondan con el PDF cerrado.",
      studentInstructions:"Responde de memoria. Después, comprueba la idea en la página indicada.",
      prompt:q.prompt,options:[q.choices[0]??"",q.choices[1]??"",q.choices[2]??"",q.choices[3]??""],
      correctSlot:q.correctIndex,explanation:q.explanation.slice(0,600-citation.length)+citation,
    });
    setDraftOpen(true);setFocusRequest({section:"form"});
    setPreview(null);setCode("");setCopyStatus("");setFormError("");
    return true;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader eyebrow="Aprendizaje · Docentes" title="Intervenciones de aprendizaje"
        description="Detecta una confusión del grupo, prepara una explicación corta y revisa si una pregunta nueva se resuelve mejor."
        actions={<Link href={STUDENT_PATH} className={buttonClasses({ variant: "secondary" })}>Ver mapa del estudiante</Link>} />

      <Card className="p-5 sm:p-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><TrendingUp className="size-5" aria-hidden /> 1. Escucha al grupo</CardTitle>
          <CardDescription>Los estudiantes deciden si comparten un resultado sin nombre. Pega un código por línea. Se analizan en este navegador y no se envían a un servidor.</CardDescription>
        </CardHeader>
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); setSubmitted(input); setSample(false); }}>
          <label htmlFor="learning-group-codes" className="block text-sm font-medium">Códigos de aprendizaje</label>
          <textarea id="learning-group-codes" className={FIELD} value={input} rows={4} maxLength={MAX_LEARNING_REPORT_INPUT}
            placeholder="Pega los resultados que te compartieron…" onChange={(event) => setInput(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!input.trim()}>Analizar resultados</Button>
            <Button type="button" variant="secondary" onClick={() => { setInput(""); setSubmitted(SAMPLE); setSample(true); }}>Ver ejemplo multiasignatura</Button>
            <Button type="button" variant="ghost" onClick={() => prepare()}>Crear actividad sin resultados</Button>
            {submitted && <Button type="button" variant="ghost" onClick={() => { setInput(""); setSubmitted(""); setSample(false); }}>Limpiar resultados</Button>}
          </div>
        </form>
      </Card>

      {submitted && <section className="space-y-4" aria-label="Resultados de aprendizaje del grupo">
        <div className="flex flex-wrap items-center gap-3" role="status">
          {sample && <Badge tone="accent">Ejemplo con datos ficticios</Badge>}
          <span>{computed.count} {computed.count === 1 ? "resultado válido" : "resultados válidos"}</span>
          {computed.duplicates > 0 && <span className={MUTED}>{computed.duplicates} {computed.duplicates === 1 ? "código repetido combinado" : "códigos repetidos combinados"}.</span>}
          {computed.conflicts > 0 && <span className={MUTED}>{computed.conflicts} {computed.conflicts === 1 ? "copia contradictoria ignorada" : "copias contradictorias ignoradas"}.</span>}
          {computed.malformed > 0 && <span className={MUTED}>{computed.malformed} {computed.malformed === 1 ? "línea no reconocida" : "líneas no reconocidas"}.</span>}
          {(computed.ignored > 0 || computed.overLimit) && <span className={MUTED}>Se alcanzó el límite. Divide los resultados en varios lotes.</span>}
        </div>
        {computed.groups.length === 0 && <p className={MUTED}>Comprueba que cada código esté completo, en una sola línea.</p>}
        {computed.groups.map((group) => {
          const top = group.misconceptions[0];
          return (
            <Card key={group.key} className="p-5 sm:p-6">
              <CardHeader>
                <p className={MUTED}>{group.subject}{group.assignmentId ? " · Pregunta de salida" : " · Práctica y repaso"}</p>
                <CardTitle className="text-lg">{group.skillTitle}</CardTitle>
              </CardHeader>
              <dl className="grid gap-3 rounded-xl border border-white/10 p-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div><dt className="text-slate-400">Aciertos en diagnóstico</dt><dd className="font-semibold">{group.diagnosticCount ? `${group.correctBefore}/${group.diagnosticCount}` : "Sin diagnóstico"}</dd></div>
                <div><dt className="text-slate-400">Aciertos en la comprobación</dt><dd className="font-semibold">{group.followUpCount ? `${group.correctAfter}/${group.followUpCount}` : "Sin resultado"}</dd></div>
                <div><dt className="text-slate-400">Mismas personas: antes → después</dt><dd className="font-semibold">{group.pairedCount ? `${group.pairedBefore}/${group.pairedCount} → ${group.pairedAfter}/${group.pairedCount}` : "Aún no hay pares comparables"}</dd></div>
                <div><dt className="text-slate-400">Se equivocaron y luego acertaron</dt><dd className="font-semibold">{group.pairedCount ? `${group.recovered} de ${group.pairedCount} con ambos resultados` : "—"}</dd></div>
              </dl>
              {group.pairedCount > 0 && <p className="mt-2 text-xs text-slate-400">Solo se comparan códigos con ambos intentos. La diferencia no demuestra por sí sola que la actividad causó el cambio.</p>}
              {top && <div className="mt-3 rounded-xl border border-violet-500/25 bg-violet-500/10 p-3 text-sm">
                <p><strong>Confusión más frecuente:</strong> {top.error} <span>({top.count} de {group.diagnosticCount} diagnósticos).</span></p>
                {group.misconceptions.length > 1 && <details className="mt-2">
                  <summary className="cursor-pointer font-medium">Ver otras confusiones</summary>
                  <ul className="mt-2 list-inside list-disc space-y-1">
                    {group.misconceptions.slice(1, 6).map(({ error, count }) => <li key={error}>{error} ({count})</li>)}
                  </ul>
                </details>}
              </div>}
              <Button type="button" variant="secondary" className="mt-4" onClick={() => prepare(group)}
                aria-label={`Preparar intervención: ${group.subject}, ${group.skillTitle}`}>Preparar intervención</Button>
            </Card>
          );
        })}
      </section>}

      <details className="space-y-3 rounded-xl border border-white/15 p-4">
        <summary className="cursor-pointer font-semibold">Preparar una actividad desde un PDF</summary>
        <SourcePractice purpose="teacher" onAddSkill={loadSource}/>
      </details>

      {draftOpen && <Card className="p-5 sm:p-7" id="preparar-actividad">
        <CardHeader>
          <h2 ref={formTitle} tabIndex={-1} className="flex scroll-mt-24 items-center gap-2 text-lg font-semibold"><Lightbulb className="size-5 shrink-0" aria-hidden /> 2. Prepara una explicación y una pregunta de salida</h2>
          <CardDescription>Adapta la propuesta a tu clase. No se asigna nada hasta que revises el ejercicio y compartas el código.</CardDescription>
        </CardHeader>
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          const next = makeAssignment(draft);
          if (!next) {
            setPreview(null);
            setFormError("Revisa que la respuesta correcta esté marcada y que haya al menos dos opciones diferentes.");
            return;
          }
          setPreview(next);
          setFocusRequest({ section: "preview" });
          setFormError("");
          setCode("");
          setCopyStatus("");
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">Materia
              <input className={FIELD} value={draft.subject} required maxLength={120} onChange={(event) => changeDraft("subject", event.target.value)} placeholder="Cualquier área o materia" />
            </label>
            <label className="space-y-1 text-sm">Habilidad
              <input className={FIELD} value={draft.skillTitle} required maxLength={120} onChange={(event) => changeDraft("skillTitle", event.target.value)} />
            </label>
          </div>
          {draft.linkedSkillId && <p className={MUTED}>La pregunta de salida queda vinculada a la habilidad del diagnóstico.</p>}
          <label className="block space-y-1 text-sm">Título de la actividad
            <input className={FIELD} value={draft.title} required maxLength={120} onChange={(event) => changeDraft("title", event.target.value)} />
          </label>
          <label className="block space-y-1 text-sm">Plan de cinco minutos
            <textarea className={FIELD} value={draft.instructions} required rows={4} maxLength={1_500}
              onChange={(event) => changeDraft("instructions", event.target.value)} placeholder="Ejemplo inicial, contraste breve y pregunta de salida." />
          </label>
          <label className="block space-y-1 text-sm">Indicaciones para el estudiante
            <textarea className={FIELD} value={draft.studentInstructions} required rows={2} maxLength={1_500}
              onChange={(event) => changeDraft("studentInstructions", event.target.value)} />
          </label>
          <label className="block space-y-1 text-sm">Pregunta nueva, sin pistas
            <textarea className={FIELD} value={draft.prompt} required rows={2} maxLength={600} onChange={(event) => changeDraft("prompt", event.target.value)} />
          </label>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Escribe al menos dos opciones y marca la correcta</legend>
            {draft.options.map((option, slot) => {
              const letter = ["A", "B", "C", "D"][slot];
              return (
                <div className="flex items-center gap-3" key={letter}>
                  <label className="flex min-w-24 items-center gap-2 text-xs sm:text-sm">
                    <input className="accent-violet-600" type="radio" name="learning-correct-answer" checked={draft.correctSlot === slot}
                      onChange={() => changeDraft("correctSlot", slot)} /> {letter} correcta
                  </label>
                  <input className={FIELD} aria-label={`Opción ${letter}`} required={slot < 2} placeholder={slot < 2 ? `Opción ${letter}` : `Opción ${letter} (opcional)`}
                    maxLength={240} value={option} onChange={(event) => {
                      const options = [...draft.options] as Draft["options"];
                      options[slot] = event.target.value;
                      changeDraft("options", options);
                    }} />
                </div>
              );
            })}
          </fieldset>
          <label className="block space-y-1 text-sm">Explicación para mostrar después del intento
            <textarea className={FIELD} value={draft.explanation} required rows={2} maxLength={600} onChange={(event) => changeDraft("explanation", event.target.value)} />
          </label>
          {formError && <p role="alert" className={MUTED}>{formError}</p>}
          <Button type="submit">Revisar actividad</Button>
        </form>
      </Card>}

      {preview && <Card className="p-5 sm:p-7">
        <CardHeader>
          <h2 ref={previewTitle} tabIndex={-1} className="flex scroll-mt-24 items-center gap-2 text-lg font-semibold"><ClipboardCheck className="size-5 shrink-0" aria-hidden /> 3. Revisa y genera el código</h2>
          <CardDescription>Actividades portátiles para practicar. El código contiene la solución: no se puede usar como examen protegido ni para calificar.</CardDescription>
        </CardHeader>
        <section className="space-y-3" aria-label="Vista previa de la pregunta de salida">
          <div>
            <p className={MUTED}>{preview.subject} · {preview.skillTitle}</p>
            <h3 className="font-semibold">{preview.title}</h3>
          </div>
          <div className="rounded-xl border border-white/15 p-3">
            <p className="text-xs font-semibold">Tu plan de clase · no se comparte en el código</p>
            <p className="whitespace-pre-line break-words text-sm">{draft.instructions}</p>
          </div>
          <p className="whitespace-pre-line break-words text-sm"><strong>Estudiante:</strong> {preview.instructions}</p>
          <p className="break-words text-sm font-semibold">{preview.prompt}</p>
          <ol className="list-inside list-[upper-alpha] space-y-1 break-words text-sm">
            {preview.choices.map((option, index) => <li key={option}>{option}{index === preview.correctIndex && <strong> (correcta)</strong>}</li>)}
          </ol>
          <p className="break-words text-sm"><strong>Explicación posterior:</strong> {preview.explanation}</p>
          {!code && <Button type="button" onClick={() => {
            setCode(encodeLearningAssignment(preview));
            setCopyStatus("");
          }}>Generar código para asignar</Button>}
          {code && (
            <div className="space-y-2">
              <p className={MUTED}>Envía el código al grupo. Cada estudiante lo pega en «Actividad del docente». No se notificó ni se envió nada desde aquí.</p>
              <label htmlFor="learning-ticket-code" className="block text-sm font-medium">Código de la actividad</label>
              <textarea id="learning-ticket-code" className={FIELD} value={code} readOnly rows={4} onFocus={(event) => event.currentTarget.select()} />
              <Button type="button" variant="secondary" onClick={async () => {
                try { await navigator.clipboard.writeText(code); setCopyStatus("Código copiado."); }
                catch { setCopyStatus("Selecciona el texto y copia el código manualmente."); }
              }}>Copiar código</Button>
              <p className={MUTED} role="status">{copyStatus}</p>
            </div>
          )}
        </section>
      </Card>}
    </div>
  );
}

export function TeacherActionPanel() {
  const { profile, hydrated, authReady, authUserId } = useKampus();
  if (!hydrated || !authReady) return <p className={MUTED}>Cargando el panel…</p>;
  const demo = !authUserId && isDemoBrowser();
  if (!demo && profile.role !== "teacher" && profile.role !== "institution") return (
    <div className="space-y-4">
      <PageHeader eyebrow="Docentes" title="Intervenciones de aprendizaje" description="Abre este panel con un perfil docente o institucional." />
      <Link href={STUDENT_PATH} className={buttonClasses({ variant: "secondary" })}>Ir a mi aprendizaje</Link>
    </div>
  );
  return <TeacherWorkspace key={authUserId ?? "demo"} />;
}
