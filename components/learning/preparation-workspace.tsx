"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LEARNING_CATALOG } from "@/lib/learning/catalog";
import { LEARNING_PATH } from "@/lib/learning/progress";
import {
  preparationRequest, preparationResponse, skillsToReinforce,
  type PreparationQuestion, type PreparationSkill,
} from "@/lib/learning/preparation";

const field = "block min-h-11 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm";
const suggested = ["Inglés conversacional", "Programación en Python", "Contabilidad I", "Comprensión lectora"];
const examples = LEARNING_CATALOG.filter(skill => [
  "bases-porcentaje", "lengua-evidencia", "programacion-condiciones",
].includes(skill.id));

type Exercise = { subject: string; skills: PreparationSkill[]; generated: boolean };

function Question({ question, onAnswer }: { question: PreparationQuestion; onAnswer: (answer: number) => void }) {
  const id = useId();
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <form className="space-y-4" onSubmit={event => {
      event.preventDefault();
      if (selected !== null) onAnswer(selected);
    }}>
      <fieldset className="space-y-2">
        <legend className="mb-3 text-lg font-semibold">{question.prompt}</legend>
        {question.choices.map((choice, index) =>
          <label key={choice} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm has-[:checked]:border-violet-400">
            <input type="radio" name={id} checked={selected === index} onChange={() => setSelected(index)} />
            <span className="min-w-0 break-words">{choice}</span>
          </label>,
        )}
      </fieldset>
      <Button type="submit" disabled={selected === null}>Confirmar respuesta</Button>
    </form>
  );
}

function Reinforce({ skill, passed, onPassed }: {
  skill: PreparationSkill; passed: boolean; onPassed: () => void;
}) {
  const [stage, setStage] = useState<"practice" | "check" | "end">("practice");
  const [answer, setAnswer] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = () => requestAnimationFrame(() => heading.current?.focus());
  const current = stage === "check" || stage === "end" ? skill.check : skill.practice;
  const correct = answer === current.correctIndex;
  if (passed) return <p role="status" className="font-medium text-emerald-400">Comprobación acertada.</p>;

  return (
    <div className="space-y-3">
      <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">{skill.lesson}</p>
      <h3 ref={heading} tabIndex={-1} className="font-semibold">
        {stage === "practice" ? "Practica con el ejemplo" : stage === "check" ? "Comprueba con otra pregunta" : "Resultado de la comprobación"}
      </h3>
      {answer === null && <Question key={stage} question={current} onAnswer={value => {
        setAnswer(value);
        if (stage === "check") setStage("end");
      }} />}
      {answer !== null && <div className="space-y-3">
        <p role="status" className="rounded-xl bg-white/5 p-3 text-sm">
          <strong>{correct ? "Correcto. " : "Todavía por practicar. "}</strong>{current.explanation}
        </p>
        {stage === "practice" && <Button onClick={() => {
          setStage("check"); setAnswer(null); focusHeading();
        }}>Pasar a la comprobación</Button>}
        {stage === "end" && correct && <Button onClick={onPassed}>Marcar como practicado</Button>}
        {stage === "end" && !correct && <p className="text-sm text-slate-300">
          Puedes volver al mapa para seguir practicando. Este resultado no te impide continuar.
        </p>}
      </div>}
    </div>
  );
}

function Attempt({ exercise, onReset }: { exercise: Exercise; onReset: () => void }) {
  const [answers, setAnswers] = useState<number[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const skill = exercise.skills[answers.length];
  const gaps = skillsToReinforce(exercise.skills, answers);
  const allPracticed = gaps.length > 0 && completed.length === gaps.length;
  return (
    <Card className="space-y-4">
      <CardHeader>
        <CardTitle>{exercise.subject}</CardTitle>
        <CardDescription>{exercise.generated ? "Preparado con IA. Es una orientación, no una nota ni una certificación." : "Ejemplo para probar el recorrido sin generar contenido."}</CardDescription>
      </CardHeader>
      {skill ? <>
        <h2 ref={heading} tabIndex={-1} className="font-semibold">Diagnóstico {answers.length + 1} de {exercise.skills.length}</h2>
        <Question key={answers.length} question={skill.diagnosis} onAnswer={value => {
          setAnswers(previous => [...previous, value]);
          requestAnimationFrame(() => heading.current?.focus());
        }} />
      </> : <>
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold">
          {gaps.length ? allPracticed ? "Ya practicaste los temas recomendados" : "Esto te conviene reforzar" : "Puedes seguir estudiando"}
        </h2>
        <p className="text-sm text-slate-300">
          {gaps.length ? "Practica únicamente donde tuviste dudas. También puedes ir directo al mapa."
            : "Acertaste las preguntas de este diagnóstico. No hace falta pasar por el refuerzo."}
        </p>
        {gaps.map(item => <section key={item.title} className="space-y-3 rounded-xl border border-white/15 p-3">
          <Button variant="secondary" aria-expanded={open === item.title}
            onClick={() => setOpen(open === item.title ? null : item.title)}>
            {completed.includes(item.title) ? "Practicado: " : "Reforzar: "}{item.title}
          </Button>
          <div hidden={open !== item.title}>
            <Reinforce skill={item} passed={completed.includes(item.title)}
              onPassed={() => setCompleted(previous => [...previous, item.title])} />
          </div>
        </section>)}
      </>}
      <div className="flex flex-wrap gap-2">
        <Link href={LEARNING_PATH} className={buttonClasses({ variant: "secondary" })}>Continuar al mapa</Link>
        <Button variant="ghost" onClick={onReset}>Elegir otro tema</Button>
      </div>
    </Card>
  );
}

export function PreparationWorkspace() {
  const [subject, setSubject] = useState("");
  const [goal, setGoal] = useState("");
  const [level, setLevel] = useState("desde cero");
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const parsed = preparationRequest.safeParse({ subject, goal, level });
    if (!parsed.success) { setError("Escribe el tema que quieres estudiar."); return; }
    setError(""); setBusy(true);
    try {
      const response = await fetch("/api/learning/preparation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
        signal: AbortSignal.timeout(60_000),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(typeof data?.error === "string" ? data.error : "No pude generar el diagnóstico. Vuelve a intentar.");
        return;
      }
      const result = preparationResponse.safeParse(data);
      if (!result.success) { setError("No pude leer las preguntas. Vuelve a intentar con un tema más concreto."); return; }
      setExercise({ subject: parsed.data.subject, skills: result.data.skills, generated: true });
    } catch {
      setError("No pude conectar con el generador. Puedes probar un ejemplo o volver a intentar.");
    } finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader eyebrow="Kampus · Propedéutico" title="Prepárate para estudiar"
        description="Escribe cualquier tema, académico o práctico. Haz un diagnóstico corto y refuerza solo las bases que te falten." />
      {exercise ? <Attempt exercise={exercise} onReset={() => setExercise(null)} /> : <Card>
        <CardHeader>
          <CardTitle>¿Qué quieres aprender?</CardTitle>
          <CardDescription>Es opcional. No tienes que aprobarlo para entrar a estudiar.</CardDescription>
        </CardHeader>
        <form className="space-y-4" onSubmit={generate}>
          <fieldset disabled={busy} className="space-y-4">
            <label className="block space-y-1 text-sm font-medium">Materia o tema
              <input className={field} required minLength={2} maxLength={120} value={subject}
                placeholder="Ej.: Excel para presupuestos" onChange={event => setSubject(event.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2" aria-label="Ideas de temas">
              {suggested.map(item => <Button key={item} type="button" variant="secondary" size="sm"
                onClick={() => setSubject(item)}>{item}</Button>)}
            </div>
            <label className="block space-y-1 text-sm font-medium">¿Qué quieres saber hacer? (opcional)
              <input className={field} maxLength={300} value={goal} onChange={event => setGoal(event.target.value)} />
            </label>
            <label className="block space-y-1 text-sm font-medium">Tu nivel actual
              <select className={field} value={level} onChange={event => setLevel(event.target.value)}>
                <option value="desde cero">Empiezo desde cero</option>
                <option value="básico">Tengo algunas bases</option>
                <option value="intermedio">Ya tengo experiencia</option>
              </select>
            </label>
            <Button type="submit">Generar diagnóstico</Button>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Link href={LEARNING_PATH} className={buttonClasses({ variant: "secondary" })}>Ir directo al mapa</Link>
            <Link href={`${LEARNING_PATH}?vista=apuntes`} className={buttonClasses({ variant: "ghost" })}>Usar mis apuntes</Link>
          </div>
          {busy && <p role="status" className="text-sm">Preparando tus preguntas…</p>}
          {error && <p role="alert" className="rounded-xl border border-amber-400/40 p-3 text-sm">{error}</p>}
          <p className="text-xs text-slate-400">Solo se envían a la IA el tema, el nivel y el objetivo que escribas. No incluyas datos personales. Este diagnóstico no guarda ni envía calificaciones.</p>
        </form>
        <section className="mt-5 border-t border-white/10 pt-4" aria-label="Ejemplos sin IA">
          <h2 className="mb-2 text-sm font-semibold">Probar un ejemplo sin IA</h2>
          <div className="flex flex-wrap gap-2">{examples.map(item =>
            <Button key={item.id} variant="secondary" size="sm" disabled={busy} onClick={() => {
              setError("");
              setExercise({ subject: item.subject, generated: false, skills: [{
                title: item.title, lesson: item.miniLesson, diagnosis: item.diagnosis,
                practice: item.practice, check: item.review,
              }] });
            }}>{item.subject}</Button>,
          )}</div>
        </section>
      </Card>}
    </div>
  );
}
