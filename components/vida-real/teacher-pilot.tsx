"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BarChart3, ClipboardList } from "lucide-react";
import { useKampus } from "@/components/kampus/kampus-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isDemoBrowser } from "@/lib/demo/demo-session";
import { aggregateLifeReports, LIFE_PILOT_ID, LIFE_PILOT_PATH, usd } from "@/lib/vida-real/percentages";

const SAMPLE = [
  [[0, 0, 0], [true, true, true]],
  [[0, 2, 1], [false, true, true]],
  [[1, 3, 3], [true, true, false]],
  [[1, 2, 3], null],
].map(([baseline, checked], i) => JSON.stringify({
  pilot: LIFE_PILOT_ID, run: "00000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"), baseline, checked,
})).join("\n");

function TeacherWorkspace() {
  const [input, setInput] = useState("");
  const [data, setData] = useState("");
  const [sample, setSample] = useState(false);
  const result = useMemo(() => aggregateLifeReports(data), [data]);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader eyebrow="Kampus en la vida real · Docentes" title="Cómo va el grupo"
        description="Detecta los errores más comunes y comprueba, con preguntas distintas, qué quedó una semana después."
        actions={<Link href={LIFE_PILOT_PATH} className={buttonClasses({ variant: "secondary" })}>Ver el reto del estudiante</Link>} />
      <Card className="p-6 sm:p-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><ClipboardList className="size-5" aria-hidden /> Códigos del piloto</CardTitle>
          <CardDescription>
            Cada estudiante puede compartir un código sin nombre al terminar la práctica o el repaso.
            Pega uno por línea. Los códigos se analizan aquí y no se guardan ni se envían a un servidor.
          </CardDescription>
        </CardHeader>
        <form onSubmit={(e) => { e.preventDefault(); setData(input); setSample(false); }} className="space-y-3">
          <label className="block text-sm font-medium" htmlFor="life-class-reports">Códigos de resultados</label>
          <textarea id="life-class-reports" rows={5} maxLength={40_000} value={input} onChange={(e) => setInput(e.target.value)}
            placeholder="Pega los códigos que te enviaron…" className="w-full rounded-xl border border-white/15 bg-slate-950/60 p-3 text-sm text-slate-100" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!input.trim()}>Ver resultados del grupo</Button>
            <Button type="button" variant="secondary" onClick={() => { setInput(""); setData(SAMPLE); setSample(true); }}>Ver un ejemplo</Button>
            {data ? <Button type="button" variant="ghost" onClick={() => { setInput(""); setData(""); setSample(false); }}>Limpiar</Button> : null}
          </div>
        </form>
      </Card>

      {data && (
        <section aria-label="Resultados del grupo" className="space-y-4">
          <div role="status" className="flex flex-wrap items-center gap-3">
            {sample && <Badge tone="accent">Ejemplo con datos ficticios</Badge>}
            <span className="font-semibold">{result.total} {result.total === 1 ? "resultado válido" : "resultados válidos"}</span>
            {result.duplicates > 0 && <span className="text-sm text-slate-400">{result.duplicates === 1 ? "Se combinó 1 código repetido" : "Se combinaron " + result.duplicates + " códigos repetidos"}, conservando el repaso si estaba disponible.</span>}
            {result.invalid > 0 && <span className="text-sm text-amber-200">No pude leer {result.invalid} {result.invalid === 1 ? "línea" : "líneas"}.</span>}
          </div>
          {result.total > 0 && <p className="text-sm text-slate-400">El repaso compara problemas diferentes y solo incluye a quienes volvieron. Úsalo para elegir qué explicar, no para poner una nota.</p>}
          {result.total > 0 && result.metrics.map(({ q, counts, followUps, followUpCorrect, corrected }) => {
            const common = counts
              .map((count, i) => ({ count, i })).filter((x) => x.i !== q.correct && x.count > 0)
              .sort((a, b) => b.count - a.count)[0];
            return (
              <Card key={q.id} className="p-5 sm:p-6">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><BarChart3 className="size-4 text-violet-300" aria-hidden /> {q.label}</CardTitle>
                </CardHeader>
                <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-slate-400">Aciertos iniciales</dt><dd className="font-semibold">{counts[q.correct]}/{result.total}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Aciertos en el repaso</dt><dd className="font-semibold">{followUps ? followUpCorrect + "/" + followUps : "Aún sin repaso"}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">No acertaron al inicio y acertaron después</dt><dd className="font-semibold">{followUps ? corrected : "—"}</dd>
                  </div>
                </dl>
                {common ? <p className="mt-4 rounded-xl border border-violet-400/20 bg-violet-500/10 p-3 text-sm">
                  <strong>Opción a conversar: {usd(q.options[common.i].value)} ({common.count}).</strong>{" "}{q.options[common.i].feedback}
                </p> : <p className="mt-4 text-sm text-slate-400">No hubo errores en este diagnóstico.</p>}
              </Card>
            );
          })}
        </section>
      )}
    </div>
  );
}

export function VidaRealTeacher() {
  const { profile, hydrated, authReady, authUserId } = useKampus();
  if (!hydrated || !authReady) return <p className="text-sm text-slate-400">Cargando el panel…</p>;
  const demo = !authUserId && isDemoBrowser();
  if (!demo && profile.role !== "teacher" && profile.role !== "institution") {
    return <div className="space-y-4">
      <PageHeader eyebrow="Docentes" title="Panel del piloto" description="Este panel se abre con un perfil docente o institucional." />
      <Link href={LIFE_PILOT_PATH} className={buttonClasses({ variant: "secondary" })}>Volver a los retos</Link>
    </div>;
  }
  return <TeacherWorkspace key={authUserId ?? "demo"} />;
}
