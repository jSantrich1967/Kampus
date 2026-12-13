"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CalendarDays, CheckCircle2, CircleHelp, Copy, Lightbulb, Sparkles, Target } from "lucide-react";

import { useKampus } from "@/components/kampus/kampus-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { isDemoBrowser } from "@/lib/demo/demo-session";
import { calendarDaysLeft, localISODate } from "@/lib/cram/schedule";
import {
  advanceLifeRun, lifeReport, LIFE_PILOT_TEACHER_PATH, newLifeRun, parseCents, QUESTIONS,
  readLifeRun, saveLifeRun, usd, type LifeAction, type LifeRun,
} from "@/lib/vida-real/percentages";

const dateFormat = new Intl.DateTimeFormat("es-VE", { dateStyle: "long", timeZone: "UTC" });

const STAGES = [
  { id: "diagnostic", text: "Detecta el error", Icon: Target },
  { id: "practice", text: "Pruébalo en la vida real", Icon: Sparkles },
  { id: "retention", text: "Comprueba a la semana", Icon: CalendarDays },
] as const;

function RunSteps({ stage }: { stage?: LifeRun["stage"] }) {
  const step = stage === "diagnostic" ? 0 : stage === "practice" ? 1 : stage === "wait" || stage === "retention" ? 2 : stage === "done" ? 3 : -1;
  return (
    <ol aria-label="Etapas del reto" className="grid gap-2 sm:grid-cols-3">
      {STAGES.map(({ id, text, Icon }, i) => (
        <li
          key={id}
          aria-current={i === step ? "step" : undefined}
          className={cn("flex items-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold",
            i === step ? "border-violet-400/35 bg-violet-500/10 text-violet-200" : "border-white/10 bg-white/5 text-slate-300")}
        >
          {i < step ? <CheckCircle2 className="size-4 shrink-0 text-emerald-300" aria-hidden /> :
            <Icon className="size-4 shrink-0" aria-hidden />}
          <span>{i + 1}. {text}</span>
          {i < step ? <span className="sr-only">Completado</span> : null}
        </li>
      ))}
    </ol>
  );
}

function ResultCode({ run }: { run: LifeRun }) {
  const [copied, setCopied] = useState(false);
  return (
    <details className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <summary className="cursor-pointer text-sm font-semibold">Compartir resultado sin nombre</summary>
      <p className="my-3 text-sm text-slate-400">
        Este código contiene solo tus respuestas iniciales por opción y el resultado del repaso, si ya lo hiciste.
        Tú decides si se lo pasas a tu docente. Kampus no se lo envía.
      </p>
      <label className="sr-only" htmlFor="life-report-code">Código del resultado</label>
      <textarea id="life-report-code" readOnly value={lifeReport(run)} rows={2}
        className="w-full rounded-xl border border-white/10 bg-slate-950/60 p-3 font-mono text-xs text-slate-100"
        onFocus={(event) => event.currentTarget.select()} />
      <Button className="mt-2" size="sm" variant="secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(lifeReport(run)); setCopied(true); } catch {
          document.getElementById("life-report-code")?.focus();
        }
      }}><Copy className="size-4" aria-hidden /> Copiar resultado</Button>
      {copied ? <span role="status" className="ml-3 text-sm text-emerald-300">Código copiado.</span> : null}
    </details>
  );
}

function PracticeCard({ index, recordedRate, act }: {
  index: number; recordedRate?: number; act: (action: LifeAction) => void;
}) {
  const q = QUESTIONS[index];
  const [rate, setRate] = useState(recordedRate ?? q.rates[0]);
  const [answer, setAnswer] = useState("");
  const [warning, setWarning] = useState("");
  const [showHint, setShowHint] = useState(false);
  const completed = recordedRate !== undefined;
  const problem = q.practice(recordedRate ?? rate);
  const largest = Math.max(...problem.bars.map((bar) => bar.value));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cents = parseCents(answer);
    if (cents === null) { setWarning("Escribe un monto, por ejemplo 125,50."); return; }
    if (cents !== problem.answer) {
      setWarning("Todavía no coincide. Usa la pista y prueba de nuevo.");
      setShowHint(true);
      return;
    }
    setWarning("");
    act({ type: "practice", rate, cents });
  }

  return (
    <Card className="p-6 sm:p-8">
      <CardHeader>
        <div className="flex flex-wrap gap-2"><Badge tone="accent">Reto {index + 1} de {QUESTIONS.length}</Badge><Badge tone="neutral">Cambia el porcentaje</Badge></div>
        <CardTitle className="text-xl">{q.label}</CardTitle>
        <CardDescription>{problem.prompt}</CardDescription>
      </CardHeader>
      {!completed && (
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold">Escoge un porcentaje</legend>
            <div className="flex flex-wrap gap-2">
              {[...q.rates].sort((a, b) => a - b).map((r) => (
                <button key={r} type="button" aria-pressed={rate === r}
                  className={cn("min-h-11 min-w-14 rounded-xl border px-3 text-sm font-semibold",
                    rate === r ? "border-violet-400/50 bg-violet-500/15 text-violet-200" : "border-white/10 bg-white/5 text-slate-200")}
                  onClick={() => { setRate(r); setAnswer(""); setWarning(""); }}>{r}%</button>
              ))}
            </div>
          </fieldset>
          <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
            <div className="w-full sm:w-52">
              <label htmlFor="vida-practice-answer" className="mb-1 block text-sm font-medium">Tu respuesta en dólares</label>
              <input id="vida-practice-answer" inputMode="decimal" autoComplete="off" value={answer} maxLength={10}
                placeholder="Ej. 125,50" onChange={(e) => { setAnswer(e.target.value); setWarning(""); }}
                className="min-h-11 w-full rounded-xl border border-white/15 bg-slate-950/60 px-3 text-slate-100" />
            </div>
            <Button type="submit" className="min-h-11">Comprobar respuesta</Button>
            <Button type="button" variant="secondary" className="min-h-11" onClick={() => setShowHint((v) => !v)} aria-expanded={showHint}>
              <Lightbulb className="size-4" aria-hidden /> {showHint ? "Ocultar pista" : "Ver pista"}
            </Button>
          </form>
          {warning && <p role="alert" className="text-sm text-amber-200">{warning}</p>}
          {showHint && <p className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-sm">{q.hint}</p>}
        </div>
      )}
      {completed && (
        <div className="space-y-4">
          <div role="status" className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-sm">
            <p className="font-semibold text-emerald-300">¡Correcto!</p>
            <p className="mt-1 text-slate-200">{problem.explain}</p>
          </div>
          <dl className="max-w-lg space-y-3">
            {problem.bars.map((bar) => (
              <div key={bar.label}>
                <div className="mb-1 flex justify-between gap-3 text-xs">
                  <dt>{bar.label}</dt><dd className="font-semibold">{usd(bar.value)}</dd>
                </div>
                <div className="h-2 rounded-full bg-slate-400/25" aria-hidden>
                  <div className="h-2 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                    style={{width: 100 * bar.value / largest + "%"}} />
                </div>
              </div>
            ))}
          </dl>
          <Button onClick={() => act({ type: "continue", today: localISODate() })}>
            {index + 1 === QUESTIONS.length ? "Programar mi repaso" : "Siguiente reto"}<ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      )}
    </Card>
  );
}

function RepasoDeMuestra() {
  const [value, setValue] = useState("");
  const [result, setResult] = useState<boolean | null>(null);
  return (
    <details className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <summary className="cursor-pointer text-sm font-semibold">Ver una muestra del repaso ahora</summary>
      <p className="my-2 text-sm text-slate-400">Solo en la demo. Este ejercicio no cuenta y no adelanta el repaso de la semana.</p>
      <p className="mb-3 text-sm">Un abono cuesta US$ 120. Si descuentan 10% por pago temprano, ¿cuánto pagas?</p>
      <form className="flex flex-wrap gap-2" onSubmit={(e) => {
        e.preventDefault();
        const cents = parseCents(value);
        if (cents !== null) setResult(cents === 10800);
      }}>
        <label htmlFor="vida-practice-sample" className="sr-only">Respuesta de muestra en dólares</label>
        <input id="vida-practice-sample" inputMode="decimal" maxLength={10} required placeholder="Monto en dólares"
          value={value} onChange={(e) => { setValue(e.target.value); setResult(null); }}
          className="min-h-11 rounded-xl border border-white/15 bg-slate-950/60 px-3 text-slate-100" />
        <Button variant="secondary" type="submit">Ver solución de muestra</Button>
      </form>
      {result !== null && <p role="status" className="mt-2 text-sm">{result ? "Correcto. " : "El resultado es US$ 108. "}El descuento es US$ 12 y se resta de US$ 120.</p>}
    </details>
  );
}

function StudentRun({ owner, demo }: { owner: string; demo: boolean }) {
  const [run, setRun] = useState(() => readLifeRun(owner));
  const [storageWarning, setStorageWarning] = useState(false);
  const [today, setToday] = useState(localISODate);
  const [retentionAnswer, setRetentionAnswer] = useState("");
  const [retentionError, setRetentionError] = useState("");

  useEffect(() => {
    const sync = () => setToday(localISODate());
    window.addEventListener("focus", sync);
    const timer = window.setInterval(sync, 60_000);
    return () => { window.removeEventListener("focus", sync); window.clearInterval(timer); };
  }, []);

  function persist(next: LifeRun) {
    setRun(next);
    setStorageWarning(!saveLifeRun(owner, next));
  }

  function act(action: LifeAction) {
    if (!run) return;
    const next = advanceLifeRun(run, action);
    if (next !== run) persist(next);
  }

  function answerRetention(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cents = parseCents(retentionAnswer);
    if (cents === null) { setRetentionError("Escribe un monto, por ejemplo 125,50."); return; }
    setRetentionError("");
    setRetentionAnswer("");
    act({ type: "retain", cents });
  }

  const baseCorrect = run?.diagnostic.filter((a, i) => a === QUESTIONS[i].correct).length ?? 0;
  const days = run?.due ? calendarDaysLeft(today, run.due) : null;
  const isDue = days !== null && days <= 0;
  const progressIndex = (length: number) => length - (run?.feedback ? 1 : 0);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader eyebrow="Kampus en la vida real · Piloto" title="Porcentajes y descuentos"
        description="Descubre dónde te confundes, ponlo a prueba con compras cotidianas y comprueba si lo recuerdas una semana después." />
      <RunSteps stage={run?.stage} />
      {storageWarning && <p role="alert" className="text-sm text-amber-200">No pude guardar el avance en este navegador. Puedes seguir aquí, pero no cierres esta página si quieres conservarlo.</p>}

      {!run ? (
        <Card className="overflow-hidden border-violet-400/25 bg-gradient-to-br from-violet-500/10 to-sky-500/5 p-7 sm:p-9">
          <CardHeader>
            <Badge tone="accent" className="w-fit">Matemática · 3 preguntas y 3 retos</Badge>
            <CardTitle className="max-w-lg text-2xl tracking-tight sm:text-3xl">Si sube 20% y luego baja 20%, ¿queda igual?</CardTitle>
            <CardDescription className="max-w-xl">Practica con precios de ejemplo. Si una respuesta no cuadra, verás una pista pensada para ese error.</CardDescription>
          </CardHeader>
          <Button onClick={() => persist(newLifeRun(crypto.randomUUID()))}>
            Empezar el diagnóstico <ArrowRight className="size-4" aria-hidden />
          </Button>
          <p className="mt-4 text-xs text-slate-400">No es una nota. El avance solo se guarda en este navegador.</p>
        </Card>
      ) : null}

      {run?.stage === "diagnostic" && (() => {
        const i = progressIndex(run.diagnostic.length);
        const q = QUESTIONS[i];
        const pick = run.diagnostic[i];
        return <Card className="p-6 sm:p-8" key={q.id}>
          <CardHeader>
            <Badge tone="accent" className="w-fit">Pregunta {i + 1} de {QUESTIONS.length}</Badge>
            <CardTitle className="text-xl">{q.question}</CardTitle>
            <CardDescription>Elige una opción. Es solo para saber por dónde empezar.</CardDescription>
          </CardHeader>
          <div className="grid gap-2 sm:grid-cols-2" aria-label="Opciones de respuesta">
            {q.options.map(({ value }, index) => <button key={value} type="button"
              aria-pressed={pick === index} disabled={run.feedback}
              onClick={() => act({ type: "answer", option: index })}
              className={cn("min-h-12 rounded-xl border px-4 py-2 text-left font-medium",
                pick === index ? "border-violet-400/45 bg-violet-500/15" :
                  "border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-60")}>{usd(value)}</button>)}
          </div>
          {run.feedback && <div className="mt-4 space-y-3">
            <div role="status" className="rounded-xl border border-violet-400/25 bg-violet-500/10 p-4 text-sm">
              <p className="font-semibold">{pick === q.correct ? "Bien razonado" : "El error está aquí"}</p>
              <p className="mt-1">{q.options[pick].feedback}</p>
            </div>
            <Button onClick={() => act({ type: "continue" })}>
              {i + 1 === QUESTIONS.length ? "Pasar a los retos" : "Siguiente pregunta"}<ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>}
        </Card>;
      })()}

      {run?.stage === "practice" && (() => {
        const i = progressIndex(run.practice.length);
        return <PracticeCard key={i} index={i} recordedRate={run.feedback ? run.practice[i] : undefined} act={act} />;
      })()}

      {run?.stage === "wait" && run.due && (
        <>
          <Card className="border-emerald-400/20 bg-emerald-500/5 p-6 sm:p-8">
            <CardHeader>
              <CardTitle className="text-2xl">{isDue ? "Ya toca comprobar qué recuerdas" : "Tus retos ya están completos"}</CardTitle>
              <CardDescription>
                Acertaste {baseCorrect} de {QUESTIONS.length} en el diagnóstico y completaste los tres retos.
                {isDue ? " Resuelve tres problemas nuevos sin pistas." : " El " + dateFormat.format(new Date(run.due + "T12:00:00Z")) + " podrás resolver tres problemas nuevos sin pistas."}
              </CardDescription>
            </CardHeader>
            {isDue
              ? <Button onClick={() => act({ type: "start-retention", today })}>Empezar el repaso <ArrowRight className="size-4" aria-hidden /></Button>
              : <Link href="/repasos" className={buttonClasses({ variant: "secondary" })}>Ir a mis repasos</Link>}
          </Card>
          <ResultCode run={run} />
          {demo && !isDue ? <RepasoDeMuestra /> : null}
        </>
      )}

      {run?.stage === "retention" && (
        <Card className="p-6 sm:p-8">
          <CardHeader>
            <Badge tone="accent" className="w-fit">Repaso: problema {run.retention.length + 1} de {QUESTIONS.length}</Badge>
            <CardTitle className="text-xl">{QUESTIONS[run.retention.length].transfer.prompt}</CardTitle>
            <CardDescription>Sin pistas por ahora. Verás las explicaciones cuando termines los tres.</CardDescription>
          </CardHeader>
          <form className="flex flex-wrap items-end gap-3" onSubmit={answerRetention}>
            <div className="w-full sm:w-52">
              <label htmlFor="vida-retention-answer" className="mb-1 block text-sm font-medium">Tu respuesta en dólares</label>
              <input id="vida-retention-answer" inputMode="decimal" autoComplete="off" maxLength={10}
                value={retentionAnswer} onChange={(e) => setRetentionAnswer(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-white/15 bg-slate-950/60 px-3 text-slate-100" />
            </div>
            <Button className="min-h-11" type="submit">Guardar respuesta</Button>
          </form>
          {retentionError && <p role="alert" className="mt-2 text-sm text-amber-200">{retentionError}</p>}
        </Card>
      )}

      {run?.stage === "done" && (
        <>
          <Card className="p-6 sm:p-8">
            <CardHeader>
              <CardTitle className="text-2xl">Completaste el repaso</CardTitle>
              <CardDescription>Diagnóstico: {baseCorrect}/{QUESTIONS.length}. Repaso sin pistas: {run.retention.filter(Boolean).length}/{QUESTIONS.length}. Son problemas distintos, no una nota.</CardDescription>
            </CardHeader>
            <ul className="space-y-2">
              {QUESTIONS.map((q, i) => <li key={q.id} className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
                <p className="font-semibold">{q.label}: {run.retention[i] ? "correcto" : "para repasar"}</p>
                <p className="mt-1 text-slate-300">{q.transfer.explain}</p>
              </li>)}
            </ul>
          </Card>
          <ResultCode run={run} />
        </>
      )}

      {demo ? <Link className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-300 underline underline-offset-4" href={LIFE_PILOT_TEACHER_PATH}>
        <CircleHelp className="size-4" aria-hidden /> Ver la demo del panel docente
      </Link> : null}
    </div>
  );
}

export function VidaRealStudent() {
  const { profile, authReady, hydrated, authUserId } = useKampus();
  if (!hydrated || !authReady) return <p className="text-sm text-slate-400">Cargando el reto…</p>;
  const demo = !authUserId && isDemoBrowser();
  if (profile.role !== "student" && profile.role !== "learner") {
    return <Link href={LIFE_PILOT_TEACHER_PATH} className={buttonClasses()}>Abrir panel docente del piloto</Link>;
  }
  const owner = authUserId ? "student:" + authUserId : demo ? "demo" : "guest";
  return <StudentRun key={owner} owner={owner} demo={demo} />;
}
