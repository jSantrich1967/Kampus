"use client";

import { useId, useState, type FormEvent } from "react";
import { BookOpen, FileText, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { LearningSkill } from "@/lib/learning/model";
import {
  buildSourceSkill, SOURCE_MAX_BYTES, SOURCE_MAX_PAGES, type SourcePage,
} from "@/lib/learning/source-practice";

type Pages = { pages: SourcePage[]; total: number };
type DocumentInMemory = Pages & { file: File };

const fieldStyle =
  "w-full rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2 text-sm text-slate-100 file:mr-3 file:rounded-lg file:border-0 file:bg-violet-500/15 file:px-3 file:py-1.5 file:text-violet-200";
const labelStyle = "grid min-w-0 gap-1.5 text-sm font-medium";

const examples = [
  [
    "La fotosíntesis convierte energía luminosa en energía química almacenada en moléculas orgánicas.",
    "Durante la fotosíntesis, las plantas utilizan agua y dióxido de carbono como materias primas.",
    "En la fotosíntesis, la clorofila absorbe luz principalmente en las regiones azul y roja del espectro.",
  ],
  [
    "El oxígeno se libera como resultado de la división de moléculas de agua en el proceso de fotosíntesis.",
    "La primera etapa de la fotosíntesis ocurre en membranas de los tilacoides dentro del cloroplasto.",
    "En la fotosíntesis, el ciclo de Calvin utiliza productos de la fase luminosa para incorporar carbono.",
  ],
];

async function samplePdf() {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ putOnlyUsedFonts: true, compress: true });
  examples.forEach((paragraphs, index) => {
    if (index > 0) doc.addPage();
    let top = 28;
    doc.setFontSize(12);
    for (const p of paragraphs) {
      const lines = doc.splitTextToSize(p, 160) as string[];
      doc.text(lines, 20, top);
      top += 7 * lines.length + 4;
    }
  });
  return new File([doc.output("blob")], "Apunte de ejemplo de Biología.pdf", { type: "application/pdf" });
}

async function readPages(file: File): Promise<Pages> {
  const res = await fetch("/api/learning/source", {
    method: "POST",
    headers: { "Content-Type": "application/pdf" },
    body: file,
  });
  const data = await res.json().catch(() => ({})) as Partial<Pages> & { error?: string };
  if (
    !res.ok || !Array.isArray(data.pages) || typeof data.total !== "number" ||
    data.total < 1 || data.total > SOURCE_MAX_PAGES ||
    data.pages.some(p => !Number.isInteger(p.page) || typeof p.text !== "string")
  ) {
    throw new Error(data.error || (res.status === 413
      ? "El PDF es demasiado grande; usa un fragmento de hasta 3 MB."
      : "No se pudo leer el PDF. Intenta de nuevo."));
  }
  return { pages: data.pages, total: data.total };
}

export function SourcePractice({ onAddSkill, defaultSubject = "", purpose = "student" }: {
  onAddSkill: (skill: LearningSkill) => void | boolean;
  defaultSubject?: string;
  purpose?: "student" | "teacher";
}) {
  const id = useId();
  const [subject, setSubject] = useState(defaultSubject);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [memory, setMemory] = useState<DocumentInMemory | null>(null);
  const [first, setFirst] = useState("1");
  const [last, setLast] = useState("");
  const [preview, setPreview] = useState<LearningSkill | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function resetPreview() {
    setPreview(null);
    setError("");
    setMessage("");
  }

  function select(f: File | null) {
    resetPreview();
    setMemory(null);
    setFirst("1");
    setLast("");
    setFile(f);
  }

  async function prepare(
    sourceFile: File,
    topic: string,
    matter: string,
    pagesFirst: string,
    pagesLast: string,
  ) {
    resetPreview();
    if (!matter.trim() || !topic.trim()) {
      setError("Indica la materia y el tema antes de preparar la práctica.");
      return;
    }
    if (!sourceFile.name.toLowerCase().endsWith(".pdf") && sourceFile.type !== "application/pdf") {
      setError("Elige un archivo PDF, no una foto ni un documento de Word.");
      return;
    }
    if (sourceFile.size > SOURCE_MAX_BYTES || sourceFile.size === 0) {
      setError("El PDF debe contener texto y pesar como máximo 3 MB.");
      return;
    }
    setBusy(true);
    try {
      const document = memory?.file === sourceFile ? memory : { ...await readPages(sourceFile), file: sourceFile };
      setMemory(document);
      const startPage = pagesFirst.trim() ? Number(pagesFirst) : 1;
      const endPage = pagesLast.trim() ? Number(pagesLast) : document.total;
      if (
        !Number.isInteger(startPage) || !Number.isInteger(endPage) ||
        startPage < 1 || endPage < startPage || endPage > document.total
      ) {
        setError(`Elige un rango válido dentro de las ${document.total} páginas del PDF.`);
        return;
      }
      const result = buildSourceSkill({
        pages: document.pages,
        filename: sourceFile.name,
        subject: matter,
        title: topic,
        startPage,
        endPage,
      });
      if (!result.ok) setError(result.error);
      else setPreview(result.skill);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pude preparar la práctica.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Selecciona un PDF con texto.");
      return;
    }
    void prepare(file, title, subject, first, last);
  }

  async function loadExample() {
    resetPreview();
    setBusy(true);
    try {
      const pdf = await samplePdf();
      select(pdf);
      setTitle("Fotosíntesis");
      setSubject("Biología");
      await prepare(pdf, "Fotosíntesis", "Biología", "1", "");
    } catch {
      setError("No se pudo abrir el PDF de ejemplo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4 px-4 py-4 sm:px-5">
      <CardHeader className="p-0">
        <CardTitle className="flex items-center gap-2">
          <BookOpen className="size-5 text-violet-300" aria-hidden />
          Practica con tus apuntes
        </CardTitle>
        <CardDescription>
          Recupera palabras e ideas de tres pasajes diferentes de tu PDF. Puedes comprobar cada respuesta en la página citada.
          Sirve para practicar lo que recuerdas del texto; no sustituye un ejercicio de aplicación de la materia.
        </CardDescription>
      </CardHeader>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className={labelStyle}>
            Materia del PDF
            <input className={fieldStyle} value={subject} maxLength={60}
              onChange={e => { setSubject(e.target.value); resetPreview(); }} placeholder="Ej. Historia" />
          </label>
          <label className={labelStyle}>
            Tema que aparece en el PDF
            <input className={fieldStyle} value={title} maxLength={65}
              onChange={e => { setTitle(e.target.value); resetPreview(); }} placeholder="Ej. Independencia" />
          </label>
          <label className={`${labelStyle} sm:col-span-2`}>
            Archivo PDF
            <input className={fieldStyle} type="file" accept="application/pdf,.pdf" aria-describedby={`${id}-pdf-rules`}
              onChange={e => {
                const selected = e.currentTarget.files?.[0] ?? null;
                // Reset the native picker so selecting the same file again still fires a change.
                e.currentTarget.value = "";
                select(selected);
              }} />
          </label>
          <p id={`${id}-pdf-rules`} className="text-xs text-slate-400 sm:col-span-2">
            Hasta 3 MB y {SOURCE_MAX_PAGES} páginas con texto seleccionable. No admite escaneos, fotos ni PDFs protegidos.
          </p>
          {file ? (
            <p className="flex flex-wrap items-center gap-2 break-all text-sm text-slate-300 sm:col-span-2">
              <FileText className="size-4" aria-hidden />
              {file.name}
              {memory ? <span>({memory.total} {memory.total === 1 ? "página" : "páginas"})</span> : null}
            </p>
          ) : null}
          {memory && memory.total > 1 ? (
            <>
              <label className={labelStyle}>Desde la página
                <input className={fieldStyle} type="number" min={1} max={memory.total} value={first}
                  onChange={e => { setFirst(e.target.value); resetPreview(); }} />
              </label>
              <label className={labelStyle}>Hasta la página
                <input className={fieldStyle} type="number" min={1} max={memory.total} value={last}
                  onChange={e => { setLast(e.target.value); resetPreview(); }} placeholder={String(memory.total)} />
              </label>
            </>
          ) : null}
          <p className="flex gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs text-slate-300 sm:col-span-2">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            Al preparar la práctica, el PDF se procesa temporalmente en Kampus. El archivo no se guarda ni se envía a un servicio de IA.
            {purpose === "teacher"
              ? " Revisa el fragmento antes de compartir una actividad: se incluye el texto del ejercicio que apruebes."
              : " Si añades la práctica, sus fragmentos citados quedan en este navegador."}
          </p>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit">{busy ? "Leyendo el PDF…" : "Preparar práctica del PDF"}</Button>
            <Button type="button" variant="secondary" onClick={() => void loadExample()}>Probar con un PDF de ejemplo</Button>
          </div>
        </fieldset>
      </form>
      {error ? <p role="alert" className="text-sm font-medium text-rose-300">{error}</p> : null}
      {message ? <p role="status" className="text-sm text-emerald-300">{message}</p> : null}
      {preview ? (
        <section aria-label="Vista previa de la práctica" className="space-y-3 rounded-xl border border-violet-400/25 bg-violet-500/5 p-4">
          <h3 className="text-base font-semibold">{preview.subject} · {preview.title}</h3>
          <p className="text-sm text-slate-300">Preparé un diagnóstico, una práctica y una pregunta distinta para más adelante.</p>
          <p className="text-sm text-slate-300">
            <span className="font-medium">Ejemplo de pregunta:</span> {preview.diagnosis.prompt}
          </p>
          <p className="break-words text-xs text-slate-400">
            Fuente: {preview.diagnosis.source?.title}, página {preview.diagnosis.source?.page}.
            La cita completa se muestra al responder, no antes.
          </p>
          <Button type="button" onClick={() => {
            if (onAddSkill(preview) !== false) {
              setPreview(null);
              setMessage(purpose === "teacher" ? "Borrador listo para revisión." : "Práctica añadida al mapa de aprendizaje.");
            } else {
              setError("No se pudo usar la práctica preparada.");
            }
          }}>{purpose === "teacher" ? "Preparar una pregunta de salida del PDF" : "Añadir práctica al mapa"}</Button>
        </section>
      ) : null}
    </Card>
  );
}
