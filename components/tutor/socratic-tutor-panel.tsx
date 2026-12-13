"use client";

import { Bot, Loader2, Plus, Send, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { useKampus } from "@/components/kampus/kampus-provider";
import { aiErrorMessage } from "@/lib/with-timeout";
import Link from "next/link";

import { AiErrorNotice } from "@/components/ui/ai-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { TopicVisualizer } from "@/components/study/topic-visualizer";
import { tutorCopy } from "@/lib/i18n/tutor";
import { combineNotebookExtractedTextForPack } from "@/lib/notebooks/document-tags";
import { subjectToPathSegment } from "@/lib/notebooks/paths";
import type { NotebookDocumentRow } from "@/lib/notebooks/types";
import { isUsefulExtractedText } from "@/lib/rescue/extract-text-quality";
import { preferredProfileSubject } from "@/lib/study/preferred-subject";
import { isDemoBrowser } from "@/lib/demo/demo-session";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type ChatTurn = { role: "user" | "assistant"; content: string };
type DiagnosisTopic = { topic: string; correct: number; total: number };

const STORAGE_KEY = "kampus_socratic_tutor_v1";
/** Texto de cuaderno que viaja al Tutor (el servidor recorta a 4000). */
const NOTEBOOK_CONTEXT_CHARS = 4000;

/** Texto extraído cacheado del cuaderno indicado por ?notebook=<slug>.
 * Solo usa lo ya extraído (sin disparar OCR ni gastar cuota). */
async function loadNotebookContext(authUserId: string, slug: string): Promise<string | null> {
  try {
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase
      .from("notebook_documents")
      .select("filename, subject, topic, lesson_point, extracted_text")
      .eq("user_id", authUserId);
    if (error) return null;
    const docs = ((data as NotebookDocumentRow[]) ?? []).filter(
      (d) =>
        subjectToPathSegment((d.subject ?? "").trim() || "General") === slug &&
        isUsefulExtractedText(d.extracted_text ?? ""),
    );
    if (docs.length === 0) return null;
    const combined = combineNotebookExtractedTextForPack(docs).trim();
    if (!combined) return null;
    return combined.length > NOTEBOOK_CONTEXT_CHARS
      ? `${combined.slice(0, NOTEBOOK_CONTEXT_CHARS)}\n\n…`
      : combined;
  } catch {
    return null;
  }
}

/** Último diagnóstico guardado para la materia (el servidor también lo
 * busca solo si el cliente no lo envía). */
async function loadLatestDiagnosis(subject: string): Promise<DiagnosisTopic[] | null> {
  try {
    const res = await fetch(`/api/cram/diagnoses/latest?subject=${encodeURIComponent(subject)}`);
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      diagnosis?: { topics?: DiagnosisTopic[] };
    };
    const topics = data?.diagnosis?.topics;
    return Array.isArray(topics) && topics.length > 0 ? topics : null;
  } catch {
    return null;
  }
}

function loadStored(): { subject: string; messages: ChatTurn[] } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { subject?: unknown; messages?: unknown };
    if (typeof parsed.subject !== "string" || !Array.isArray(parsed.messages)) return null;
    const messages = parsed.messages
      .filter(
        (m): m is ChatTurn =>
          typeof m === "object" &&
          m !== null &&
          (m as ChatTurn).role !== undefined &&
          typeof (m as ChatTurn).content === "string",
      )
      .slice(-24);
    return { subject: parsed.subject, messages };
  } catch {
    return null;
  }
}

export function SocraticTutorPanel() {
  const { profile, authUserId } = useKampus();
  const searchParams = useSearchParams();
  const t = tutorCopy.es;
  const fromExamPlan = searchParams.get("from") === "exam-plan";
  const [demoMode, setDemoMode] = useState(false);
  const [subject, setSubject] = useState("");
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quota, setQuota] = useState<{ used: number; limit: number } | null>(null);
  const [tasteMode, setTasteMode] = useState(false);
  const [tasteOver, setTasteOver] = useState(false);
  const [hydratedLocal, setHydratedLocal] = useState(false);
  const [notebookActive, setNotebookActive] = useState(false);
  const manualSubjectRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  // Guardia sincrónica contra doble envío: `busy` es estado de React y dos
  // activaciones rápidas (doble clic, Enter + clic) pueden leerlo en false
  // antes del re-render y disparar 2 POSTs que el servidor cuenta doble.
  const busyRef = useRef(false);
  // Cache por materia del diagnóstico guardado (para no pedirlo en cada mensaje).
  const diagnosisCache = useRef<Record<string, DiagnosisTopic[] | null>>({});
  // Texto del cuaderno cuando el Tutor se abre con ?notebook=<slug>.
  const notebookContextRef = useRef<string | null>(null);

  useEffect(() => {
    const stored = loadStored();
    setDemoMode(isDemoBrowser());
    const paramSubject = (searchParams.get("subject") ?? "").trim();
    const notebookSlug = (searchParams.get("notebook") ?? "").trim();
    if (paramSubject) {
      const requested = paramSubject.slice(0, 120);
      setSubject(requested);
      setMessages(stored?.subject === requested ? stored.messages : []);
      manualSubjectRef.current = true;
    } else if (stored) {
      setSubject(stored.subject);
      setMessages(stored.messages);
    } else if (profile.subjects?.[0]) {
      setSubject(profile.subjects[0]);
    }
    if (notebookSlug && authUserId) {
      void loadNotebookContext(authUserId, notebookSlug).then((ctx) => {
        notebookContextRef.current = ctx;
        setNotebookActive(Boolean(ctx));
      });
    }
    setHydratedLocal(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // La materia guardada en este navegador puede venir de otro perfil o de
  // antes de sincronizar la cuenta. Si el perfil activo cambia (p. ej. a
  // Finanzas), el Tutor sigue al perfil salvo que la persona escriba otra
  // materia manualmente en esta sesión.
  useEffect(() => {
    if (!hydratedLocal || manualSubjectRef.current) return;
    const preferred = preferredProfileSubject(profile);
    if (!preferred || subject === preferred) return;
    setSubject(preferred);
    setMessages([]);
    setError(null);
  }, [hydratedLocal, profile, subject]);

  useEffect(() => {
    if (!hydratedLocal) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ subject, messages: messages.slice(-24) }));
    } catch {
      /* almacenamiento no disponible */
    }
  }, [subject, messages, hydratedLocal]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, busy]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || busyRef.current) return;
      busyRef.current = true;

      setError(null);
      setBusy(true);
      const nextHistory: ChatTurn[] = [...messages, { role: "user", content: trimmed }];
      setMessages(nextHistory);
      setDraft("");

      try {
        // Contexto real para el Tutor: último diagnóstico guardado de la
        // materia (cacheado) + texto del cuaderno si se abrió con ?notebook=.
        const subjectKey = subject.trim().toLowerCase();
        let diagnostic: DiagnosisTopic[] | null = null;
        if (subjectKey) {
          if (!(subjectKey in diagnosisCache.current)) {
            diagnosisCache.current[subjectKey] = await loadLatestDiagnosis(subject.trim());
          }
          diagnostic = diagnosisCache.current[subjectKey];
        }
        const res = await fetch("/api/tutor/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: nextHistory,
            subject: subject.trim(),
            level: "university",
            ...(diagnostic ? { diagnostic } : {}),
            ...(notebookContextRef.current ? { notebookContext: notebookContextRef.current } : {}),
          }),
          // La IA puede tardar, pero nunca debe colgar la interfaz:
          // a los 90 s soltamos con error visible.
          signal: AbortSignal.timeout(90_000),
        });
        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          error?: string;
          code?: string;
          plan?: string;
          quota?: { used: number; limit: number };
        };
        if (!res.ok && (data.code === "TASTE_EXHAUSTED" || data.code === "PRO_REQUIRED")) {
          setTasteOver(true);
          setMessages((prev) => prev.slice(0, -1));
          setDraft(trimmed);
          return;
        }
        if (!res.ok) {
          throw new Error(data.error || `Error ${res.status}`);
        }
        if (data.plan === "free") setTasteMode(true);
        if (data.quota && data.quota.limit > 0) setQuota(data.quota);
        const reply = (data.reply ?? "").trim();
        if (!reply) throw new Error(t.emptyReplyMessage);
        setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
      } catch (e) {
        const msg = aiErrorMessage(e, t.errorMessage);
        setError(msg);
        setMessages((prev) => prev.slice(0, -1));
        setDraft(trimmed);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [messages, subject, t.emptyReplyMessage, t.errorMessage],
  );

  function startNewChat() {
    setMessages([]);
    setError(null);
    setDraft("");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={t.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{t.socraticBadge}</Badge>
            {fromExamPlan && (
              <Link href="/modo-examen?resume=1" className="rounded-xl bg-white/10 px-3 py-2 text-sm text-white hover:bg-white/20">
                Volver a mi plan
              </Link>
            )}
            {notebookActive ? <Badge tone="accent">Con material del cuaderno</Badge> : null}
            {quota ? (
              <Badge tone="neutral">
                {tasteMode ? `Probada de hoy: ${quota.used}/${quota.limit}` : `${quota.used}/${quota.limit}`}
              </Badge>
            ) : null}
            <Button type="button" size="sm" variant="secondary" onClick={startNewChat} className="gap-1.5">
              <Plus className="h-3.5 w-3.5" aria-hidden />
              {t.newChatLabel}
            </Button>
            <TopicVisualizer subject={subject} label="Simular este tema" />
          </div>
        }
      />

      <Card className="border-indigo-400/20 bg-indigo-500/5">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Bot className="h-4 w-4 text-indigo-300" aria-hidden />
            {t.hint}
          </CardTitle>
          <CardDescription>{t.disclaimer}</CardDescription>
        </CardHeader>
        <div className="space-y-3 px-6 pb-6">
          <div>
            <label htmlFor="tutor-subject" className="mb-1 block text-xs font-medium text-slate-300">
              {t.subjectLabel}
            </label>
            <input
              id="tutor-subject"
              className="w-full max-w-md rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-500"
              value={subject}
              maxLength={120}
              placeholder={t.subjectPlaceholder}
              onChange={(e) => {
                manualSubjectRef.current = true;
                setSubject(e.target.value);
              }}
            />
          </div>

          <div
            ref={listRef}
            className="max-h-[420px] min-h-[240px] space-y-4 overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-4"
            aria-live="polite"
          >
            {messages.length === 0 ? (
              <div className="py-6 text-center">
                <Sparkles className="mx-auto h-8 w-8 text-indigo-300/60" aria-hidden />
                <p className="mt-3 font-medium text-white">{t.emptyTitle}</p>
                <p className="mt-1 text-sm text-slate-400">{t.emptyHint}</p>
                <div className="mx-auto mt-4 flex max-w-lg flex-wrap justify-center gap-2">
                  {t.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => void sendMessage(s)}
                      disabled={busy}
                      className="rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1.5 text-xs text-indigo-100 transition hover:bg-indigo-500/20 disabled:opacity-50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => (
                <div
                  key={`${idx}-${msg.role}`}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-indigo-600 text-white"
                        : "border border-white/10 bg-white/5 text-slate-100"
                    }`}
                  >
                    {msg.role === "assistant" ? (
                      <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-indigo-300/80">
                        <Bot className="h-3 w-3" aria-hidden />
                        Tutor
                      </p>
                    ) : null}
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              ))
            )}
            {busy ? (
              <div className="flex justify-start">
                <p className="flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  {t.sendingLabel}
                </p>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              className="min-w-[200px] flex-1 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-white placeholder:text-slate-500"
              value={draft}
              maxLength={2000}
              placeholder={t.inputPlaceholder}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage(draft);
                }
              }}
              disabled={busy}
            />
            <Button
              type="button"
              size="sm"
              disabled={busy || !draft.trim()}
              onClick={() => void sendMessage(draft)}
              className="gap-1.5"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden />
              )}
              {t.sendLabel}
            </Button>
          </div>
          {tasteOver ? (
            <div className="rounded-xl border border-purple-400/25 bg-purple-500/[0.06] px-4 py-3 text-sm text-slate-200">
              El Tutor IA es del plan Pro, junto al Modo examen y el Modo aprobar.{" "}
              <Link href="/pro" className="font-medium text-purple-200 underline underline-offset-2">
                Pasarme a Pro por $5/mes
              </Link>
            </div>
          ) : null}
          {error ? (
            <AiErrorNotice
              message={error}
              onRetry={draft.trim() ? () => void sendMessage(draft) : undefined}
              retrying={busy}
            />
          ) : null}
          <p className="text-xs text-slate-300">
            {demoMode && !authUserId ? "Prueba gratis del Tutor IA en la demo. El uso continuo es del plan Pro." : t.quotaNote}
          </p>
        </div>
      </Card>
    </div>
  );
}
