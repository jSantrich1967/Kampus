"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { AlarmClock, CheckCircle2, ChevronRight, ClipboardCheck, FlaskConical, Loader2, Sparkles, Swords } from "lucide-react";

import { useKampus } from "@/components/kampus/kampus-provider";
import { ProRequiredCard } from "@/components/billing/pro-required-card";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DiagnoseQuestion, PlanBlock } from "@/lib/schemas/cram";
import { isDemoBrowser, markDemoBrowser } from "@/lib/demo/demo-session";
import { MathText } from "@/components/study/math-text";
import { reviewDiagnosis, scoreDiagnosis, scoreDiagnosisTopics } from "@/lib/study/diagnose-review";
import { matchesDiagnosisKey } from "@/lib/study/diagnose-equivalence";
import { mathChoiceLabel } from "@/lib/study/math-segments";
import { readCramRun, writeCramRun, type CramRun } from "@/lib/cram/plan-session";
import {
  addCalendarDays, buildStudySchedule, calendarDaysLeft, fitsStudyWindow, localISODate, MAX_DAYS_TO_EXAM,
} from "@/lib/cram/schedule";
import { honestPlanText } from "@/lib/study/plan-honesty";
import { preferredProfileSubject } from "@/lib/study/preferred-subject";
import { cn } from "@/lib/cn";

type Step = "setup" | "diagnostic" | "plan";

type Plan = { headline: string; blocks: PlanBlock[] };

const KIND_STYLE: Record<PlanBlock["kind"], { label: string; className: string }> = {
  study: { label: "Estudiar", className: "bg-sky-500/15 text-sky-300" },
  practice: { label: "Practicar", className: "bg-amber-500/15 text-amber-300" },
  mock: { label: "Simulacro", className: "bg-violet-500/15 text-violet-300" },
  review: { label: "Repaso", className: "bg-emerald-500/15 text-emerald-300" },
};

export function CramMode() {
  const { profile, hydrated, authUserId, authReady } = useKampus();
  const search = useSearchParams();
  const requestedSubject = (search.get("subject") ?? "").trim().slice(0, 120);
  const requestedDate = search.get("examDate") ?? "";
  const loggedIn = Boolean(authUserId);

  const [step, setStep] = useState<Step>("setup");
  const [subject, setSubject] = useState(requestedSubject);
  const manualSubjectRef = useRef(Boolean(requestedSubject));
  const [topics, setTopics] = useState("");
  const [today, setToday] = useState("");
  const [examDate, setExamDate] = useState(requestedDate);
  const [hoursPerDay, setHoursPerDay] = useState(2);
  const [savedPlanDays, setSavedPlanDays] = useState<number | null>(null);

  const [diagLoading, setDiagLoading] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<DiagnoseQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Array<number | null>>([]);
  const [picked, setPicked] = useState<number | null>(null);

  const [plan, setPlan] = useState<Plan | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [proGate, setProGate] = useState<null | "taste" | "plan">(null);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [excludedItems, setExcludedItems] = useState<number[]>([]);
  const [adjusted, setAdjusted] = useState(false);

  const [demo, setDemo] = useState(false);
  const owner = authUserId ? "account:" + authUserId : demo ? "demo" : null;
  const [loadedOwner, setLoadedOwner] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    setToday(localISODate());
    if (!isDemoBrowser()) return;
    // The diagnosis endpoint needs the cookie, not just the browser marker.
    markDemoBrowser();
    setDemo(true);
  }, []);

  useEffect(() => {
    if (!authReady || !today || loadedOwner === owner) return;
    const saved = owner ? readCramRun(owner, today) : null;
    const restore = saved &&
      (!requestedSubject || requestedSubject.toLowerCase() === saved.subject.toLowerCase()) &&
      (!requestedDate || requestedDate === saved.examDate) ? saved : null;
    manualSubjectRef.current = Boolean(restore || requestedSubject);
    setSubject(restore?.subject ?? requestedSubject);
    setTopics(restore?.topics ?? "");
    setExamDate(restore?.examDate ?? requestedDate);
    setHoursPerDay(restore?.hoursPerDay ?? 2);
    setQuestions(restore?.questions ?? []);
    setAnswers(restore?.answers ?? []);
    setExcludedItems(restore?.excluded ?? []);
    setPlan(restore?.plan ?? null);
    setSavedPlanDays(restore?.planDays ?? null);
    setChecked(restore?.checked ?? {});
    setStep(restore ? "plan" : "setup");
    setProGate(null);
    setDiagError(null);
    setPlanError(null);
    setAdjusted(false);
    setLoadedOwner(owner);
  }, [authReady, loadedOwner, owner, requestedDate, requestedSubject, today]);

  useEffect(() => {
    if (!hydrated || loadedOwner === undefined || manualSubjectRef.current) return;
    const preferred = preferredProfileSubject(profile);
    if (preferred && subject !== preferred) setSubject(preferred);
  }, [hydrated, loadedOwner, profile, subject]);

  const daysLeft = calendarDaysLeft(today, examDate);
  const validDate = daysLeft !== null && daysLeft >= 0 && daysLeft <= MAX_DAYS_TO_EXAM;
  const planningDays = savedPlanDays ?? Math.max(1, daysLeft ?? 1);
  const diagnosisReview = useMemo(() => reviewDiagnosis(questions, answers), [questions, answers]);
  const excludedSet = useMemo(() => new Set(excludedItems), [excludedItems]);
  const diagScore = useMemo(() => scoreDiagnosis(diagnosisReview, excludedSet), [diagnosisReview, excludedSet]);
  const topicScores = useMemo(() => scoreDiagnosisTopics(diagnosisReview, excludedSet), [diagnosisReview, excludedSet]);

  function saveRun(nextPlan: Plan, nextChecked: Record<number, boolean>, excluded: number[], planDays = planningDays) {
    if (!owner) return;
    const run: CramRun = {
      subject: subject.trim(), examDate, hoursPerDay, planDays, topics: topics.trim(),
      questions, answers, excluded, plan: nextPlan, checked: nextChecked,
    };
    writeCramRun(owner, run);
  }

  function toggleCheck(i: number) {
    if (!plan) return;
    const next = { ...checked, [i]: !checked[i] };
    setChecked(next);
    saveRun(plan, next, excludedItems);
  }

  function toggleExclusion(index: number) {
    if (!plan) return;
    const next = excludedSet.has(index) ? excludedItems.filter((i) => i !== index) : [...excludedItems, index];
    const scores = scoreDiagnosisTopics(diagnosisReview, new Set(next));
    const rebuilt = buildStudySchedule(subject, topics, scores, planningDays, hoursPerDay);
    // Only preserve progress when the complete activity stayed identical.
    const completed = new Set(plan.blocks.filter((_, i) => checked[i]).map((b) => JSON.stringify(b)));
    const nextChecked = Object.fromEntries(rebuilt.blocks.flatMap((b, i) => completed.has(JSON.stringify(b)) ? [[i, true]] : []));
    setExcludedItems(next);
    setPlan(rebuilt);
    setChecked(nextChecked);
    setAdjusted(true);
    saveRun(rebuilt, nextChecked, next);
  }

  async function startDiagnostic() {
    if (diagLoading || !owner || !validDate || subject.trim().length < 2) return;
    setDiagLoading(true);
    setDiagError(null);
    try {
      const res = await fetch("/api/cram/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: subject.trim(), topics: topics.trim() }),
        // Si la IA tarda demasiado, cortamos y mostramos error con reintento
        // en vez de quedarnos en «Preparando diagnóstico…» para siempre.
        signal: AbortSignal.timeout(90_000),
      });
      const data = (await res.json().catch(() => ({}))) as {
        questions?: DiagnoseQuestion[];
        error?: string;
        code?: string;
      };
      if (!res.ok && (data.code === "TASTE_EXHAUSTED" || data.code === "PRO_REQUIRED")) {
        setProGate("taste");
        return;
      }
      if (!res.ok || !data.questions?.length) throw new Error(data.error || "No se pudo generar el diagnóstico.");
      setQuestions(data.questions);
      setExcludedItems([]);
      setAnswers(data.questions.map(() => null));
      setQIndex(0);
      setPicked(null);
      setStep("diagnostic");
    } catch (e) {
      setDiagError(
        e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")
          ? "La IA tardó demasiado en preparar el diagnóstico. Inténtalo de nuevo."
          : e instanceof Error
            ? e.message
            : "No se pudo generar el diagnóstico.",
      );
    } finally {
      setDiagLoading(false);
    }
  }

  function answerCurrent(idx: number) {
    if (picked !== null) return;
    setPicked(idx);
    setAnswers((as) => {
      const next = [...as];
      next[qIndex] = idx;
      return next;
    });
  }

  function nextQuestion() {
    if (qIndex + 1 >= questions.length) {
      buildPlan();
    } else {
      setQIndex((i) => i + 1);
      setPicked(null);
    }
  }

  async function buildPlan() {
    setPlanLoading(true);
    setPlanError(null);
    // Persistir el diagnóstico para que el plan y el Tutor lo reutilicen sin
    // repetirlo (fire-and-forget: si falla, el plan se arma igual con los
    // datos en memoria).
    if (loggedIn) {
      try {
        void fetch("/api/cram/diagnose/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject: subject.trim(), topics: topicScores }),
        });
      } catch {
        /* el guardado es un extra, no bloquea el plan */
      }
    }
    try {
      const res = await fetch("/api/cram/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject.trim(),
          daysLeft: planningDays,
          hoursPerDay,
          topics: topics.trim(),
          diagnostic: topicScores,
        }),
        signal: AbortSignal.timeout(90_000),
      });
      const data = (await res.json().catch(() => ({}))) as { plan?: Plan; error?: string; code?: string };
      if (!res.ok && data.code === "PRO_REQUIRED") {
        // Ya vio su diagnóstico: el plan de estudio es el momento de Pro.
        setProGate("plan");
        return;
      }
      if (!res.ok || !data.plan) throw new Error(data.error || "No se pudo armar el plan.");
      const next = fitsStudyWindow(data.plan.blocks, planningDays, hoursPerDay)
        ? data.plan : buildStudySchedule(subject, topics, topicScores, planningDays, hoursPerDay);
      setPlan(next);
      setChecked({});
      setSavedPlanDays(planningDays);
      setAdjusted(false);
      saveRun(next, {}, excludedItems);
      setStep("plan");
    } catch (e) {
      setPlanError(
        e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")
          ? "La IA tardó demasiado en armar tu plan. Inténtalo de nuevo."
          : e instanceof Error
            ? e.message
            : "No se pudo armar el plan.",
      );
      // Stay on diagnostic results even if the plan fails.
      setStep("plan");
    } finally {
      setPlanLoading(false);
    }
  }

  function restart() {
    if (owner) writeCramRun(owner, null);
    setStep("setup");
    setSavedPlanDays(null);
    setChecked({});
    setExcludedItems([]);
    setAdjusted(false);
    setQuestions([]);
    setPlan(null);
    setDiagError(null);
    setPlanError(null);
    setProGate(null);
  }

  if (!hydrated || !authReady || loadedOwner !== owner) return <div className="text-sm text-slate-400">Cargando…</div>;

  if (profile.role !== "student" && profile.role !== "learner") {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Estudiar" title="Modo examen" />
        <Card>
          <CardHeader>
            <CardTitle>Sección para estudiantes</CardTitle>
            <CardDescription>El modo examen está disponible para el rol Estudiante.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (proGate) {
    return (
      <div className="space-y-4">
        <ProRequiredCard
          eyebrow="Estudiar"
          feature={proGate === "plan" ? "El plan de estudio" : "El Modo examen"}
          description={
            proGate === "plan"
              ? "Tu diagnóstico ya está: sabes qué temas flojean. Con Pro te armo el plan completo: qué estudiar primero, cuánto tiempo y con qué ejercicios."
              : "El Modo examen es del plan Pro. Con Pro tienes el diagnóstico y el plan, junto al Tutor IA y el Modo aprobar."
          }
        />
        {proGate === "plan" ? (
          <Link
            href={`/tutor?subject=${encodeURIComponent(subject.trim())}`}
            className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/20"
          >
            <Sparkles className="h-4 w-4" aria-hidden /> Reforzar con el Tutor IA
          </Link>
        ) : null}
      </div>
    );
  }

  const current = questions[qIndex];
  const doneCount = plan ? plan.blocks.filter((_, i) => checked[i]).length : 0;
  const progress = plan && plan.blocks.length > 0 ? Math.round((doneCount / plan.blocks.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Estudiar"
        title="Modo examen"
        description="Dime cuándo es tu examen, responde un diagnóstico de 2 minutos y te armo el plan: qué estudiar primero, cuánto tiempo y con qué."
      />

      {demo && !loggedIn ? (
        <Card className="border-sky-400/20 bg-sky-500/5">
          <CardHeader>
            <CardTitle className="text-base">Demo acotada</CardTitle>
            <CardDescription>
              Prueba un diagnóstico y un plan sin cuenta. El plan queda en esta pestaña, sin guardarse en el servidor. Para el uso continuo necesitas Pro.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {!loggedIn && !demo && (
        <Card className="border-amber-400/20 bg-amber-500/5">
          <CardHeader>
            <CardTitle className="text-base">Inicia sesión</CardTitle>
            <CardDescription>
              El modo examen usa IA. Entra con tu cuenta o abre la demo desde la portada para un diagnóstico de prueba.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {step === "setup" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlarmClock className="h-4 w-4" aria-hidden /> ¿Cuándo es el examen?
            </CardTitle>
          </CardHeader>
          <div className="space-y-4 px-6 pb-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="cram-subject" className="mb-1 block text-xs font-medium text-slate-300">Materia</label>
                <input
                  id="cram-subject"
                  maxLength={120}
                  value={subject}
                  onChange={(e) => {
                    manualSubjectRef.current = true;
                    setSubject(e.target.value);
                  }}
                  placeholder="Ej.: Física"
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-slate-500"
                />
              </div>
              <div>
                <label htmlFor="cram-topics" className="mb-1 block text-xs font-medium text-slate-300">Temas (opcional, separados por coma)</label>
                <input
                  id="cram-topics"
                  maxLength={600}
                  value={topics}
                  onChange={(e) => setTopics(e.target.value)}
                  placeholder="Ej.: cinemática, caída libre, vectores"
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-slate-500"
                />
              </div>
              <div>
                <label htmlFor="cram-exam-date" className="mb-1 block text-xs font-medium text-slate-300">Fecha del examen</label>
                <input
                  id="cram-exam-date"
                  type="date"
                  value={examDate}
                  min={today}
                  max={today ? addCalendarDays(today, MAX_DAYS_TO_EXAM) : undefined}
                  aria-describedby="cram-date-hint"
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white [color-scheme:dark]"
                />
                <p id="cram-date-hint" className="mt-1 text-xs text-slate-400">
                  {validDate
                    ? daysLeft === 0 ? "El examen es hoy. Planifica solo el tiempo que te queda."
                      : "Faltan " + daysLeft + (daysLeft === 1 ? " día." : " días.")
                    : "Escoge una fecha entre hoy y los próximos 30 días."}
                </p>
              </div>
              <div>
                <label htmlFor="cram-hours" className="mb-1 block text-xs font-medium text-slate-300">Tiempo disponible por día</label>
                <select
                  id="cram-hours"
                  value={hoursPerDay}
                  onChange={(e) => setHoursPerDay(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white"
                >
                  {[0.5, 1, 1.5, 2, 3, 4, 5, 6].map((h) => (
                    <option key={h} value={h} className="bg-slate-900">{h < 1 ? "30 min" : h === 1.5 ? "1 h 30 min" : h + " h"}</option>
                  ))}
                </select>
              </div>
            </div>
            {diagError && <p role="alert" className="text-sm font-medium text-red-300">{diagError}</p>}
            <Button onClick={startDiagnostic} disabled={diagLoading || !owner || !validDate || subject.trim().length < 2} className="w-full md:w-auto">
              {diagLoading ? (
                <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Preparando diagnóstico…</span>
              ) : (
                <span className="flex items-center gap-2"><FlaskConical className="h-4 w-4" aria-hidden /> Empezar diagnóstico (2 min)</span>
              )}
            </Button>
          </div>
        </Card>
      )}

      {step === "diagnostic" && current && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Diagnóstico: pregunta {qIndex + 1} de {questions.length}</CardTitle>
            <CardDescription>Responde con calma: esto no es un examen, es para saber por dónde empezar.</CardDescription>
          </CardHeader>
          <div className="space-y-4 px-6 pb-6">
            <p className="text-sm font-medium text-white">
              <MathText text={current.question} />
            </p>
            <div className="space-y-2">
              {current.options.map((opt, i) => {
                const isPicked = picked === i;
                const isCorrect = picked !== null && matchesDiagnosisKey(current.options, current.answerIndex, i);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={mathChoiceLabel(opt)}
                    onClick={() => answerCurrent(i)}
                    disabled={picked !== null}
                    className={cn(
                      "w-full rounded-xl border px-4 py-3 text-left text-sm transition",
                      picked === null && "border-white/10 bg-white/5 text-slate-200 hover:border-white/30 hover:bg-white/10",
                      isPicked && !isCorrect && "border-red-400/50 bg-red-500/10 text-white",
                      isCorrect && "border-emerald-400/50 bg-emerald-500/10 text-white",
                      picked !== null && !isPicked && !isCorrect && "border-white/10 bg-white/5 text-slate-400",
                    )}
                  >
                    <MathText text={opt} />
                  </button>
                );
              })}
            </div>
            {picked !== null && (
              <p role="status" className="text-sm text-slate-200">
                {matchesDiagnosisKey(current.options, current.answerIndex, picked)
                  ? "Respuesta correcta." : "La respuesta no coincide con la clave."}
              </p>
            )}
            {picked !== null && (
              <Button onClick={nextQuestion} disabled={planLoading} className="w-full md:w-auto">
                {planLoading ? (
                  <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Armando tu plan…</span>
                ) : (
                  <span className="flex items-center gap-2">
                    {qIndex + 1 >= questions.length ? "Ver mi plan" : "Siguiente"} <ChevronRight className="h-4 w-4" aria-hidden />
                  </span>
                )}
              </Button>
            )}
            {planError && <p role="alert" className="text-sm font-medium text-red-300">{planError}</p>}
          </div>
        </Card>
      )}

      {step === "plan" && (
        <div className="space-y-4">
          {plan ? (
            <>
              <Card className="border-violet-400/20 bg-violet-500/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-violet-300" aria-hidden /> Tu plan
                  </CardTitle>
                  <CardDescription className="text-sm text-slate-200">
                    {honestPlanText(plan.headline, topicScores)}
                  </CardDescription>
                </CardHeader>
                <div className="px-6 pb-6">
                  <div className="mb-1 flex items-center justify-between text-xs text-slate-300">
                    <span>Diagnóstico: {diagScore.total ? diagScore.correct + "/" + diagScore.total : "sin preguntas contadas"}</span>
                    <span>{doneCount}/{plan.blocks.length} bloques · {progress}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-violet-400 transition-all" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="mt-3 text-xs text-slate-400">
                    Esta cifra compara tus respuestas con la clave. No es una nota oficial. Si quitas o vuelves a contar una pregunta, también se ajusta el plan.
                  </p>
                  {adjusted && (
                    <p role="status" className="mt-2 text-sm text-emerald-300">
                      Plan ajustado a las preguntas que cuentan. El avance se conserva solo en los bloques que no cambiaron.
                    </p>
                  )}
                  <ul className="mt-3 space-y-2">
                    {diagnosisReview.map((item) => {
                      const excluded = excludedItems.includes(item.index);
                      return (
                        <li key={item.index} className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs text-slate-300">
                          <p className="font-medium text-white">
                            {item.index + 1}. {item.topic} · {excluded ? "fuera del conteo" : item.matched ? "coincide con la clave" : "no coincide con la clave"}
                          </p>
                          <p className="mt-1">
                            Elegiste: {item.selected ? <MathText text={item.selected} /> : "sin respuesta"}
                          </p>
                          {!item.matched ? (
                            <p>Clave guardada: {item.key ? <MathText text={item.key} /> : "sin clave"}</p>
                          ) : null}
                          {!item.matched ? (
                            <button
                              type="button"
                              className="mt-1 text-violet-200 underline"
                              onClick={() => toggleExclusion(item.index)}
                            >
                              {excluded ? "Volver a contar esta pregunta" : "No contar esta pregunta"}
                            </button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </Card>

              {plan.blocks.map((b, i) => {
                const style = KIND_STYLE[b.kind];
                const isDone = Boolean(checked[i]);
                return (
                  <Card key={i} className={cn(isDone && "opacity-60")}>
                    <div className="flex items-start gap-3 px-6 py-4">
                      <button
                        type="button"
                        onClick={() => toggleCheck(i)}
                        aria-label={isDone ? `Marcar bloque ${i + 1} como pendiente` : `Marcar bloque ${i + 1} como hecho`}
                        className={cn(
                          "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition",
                          isDone ? "border-emerald-400 bg-emerald-500/20 text-emerald-300" : "border-white/20 text-transparent hover:border-white/50",
                        )}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", style.className)}>{style.label}</span>
                          <span className="text-xs text-slate-400">Día {b.day} · {b.minutes} min</span>
                        </div>
                        <p className={cn("mt-1 text-sm font-semibold text-white", isDone && "line-through")}>
                          {honestPlanText(b.title, topicScores)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">{honestPlanText(b.why, topicScores)}</p>
                        <ul className="mt-2 space-y-1">
                          {b.actions.map((a, j) => (
                            <li key={j} className="flex items-start gap-2 text-sm text-slate-300">
                              <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-300" aria-hidden />
                              {honestPlanText(a, topicScores)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </Card>
                );
              })}

              <div className="flex flex-wrap gap-2">
                <Link href={{ pathname: "/tutor", query: { subject: subject.trim(), from: "exam-plan" } }} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/20">
                  <Sparkles className="h-4 w-4" aria-hidden /> Reforzar con el Tutor IA
                </Link>
                <Link href="/duelos/practica?autostart=1" className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/20">
                  <Swords className="h-4 w-4" aria-hidden /> Practicar en un duelo
                </Link>
                <Button variant="secondary" size="sm" onClick={restart}>
                  <ClipboardCheck className="h-4 w-4" aria-hidden /> Nuevo plan
                </Button>
              </div>
            </>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">No se pudo armar el plan</CardTitle>
                <CardDescription>{planError || "Inténtalo de nuevo."}</CardDescription>
              </CardHeader>
              <div className="px-6 pb-6">
                <Button variant="secondary" onClick={buildPlan} disabled={planLoading}>Reintentar con el mismo diagnóstico</Button>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
