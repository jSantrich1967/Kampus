"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isLabId, LABS, SCENARIOS, type LabId, type ScenarioId } from "@/lib/soft-skills/lab";

const audioChecklist = [
  "Dije la idea principal al comienzo.",
  "Hice pausas para separar las ideas.",
  "Se entendieron las palabras clave sin subir el volumen.",
  "Cambié el tono según la intención sin perder claridad.",
];

const pitchChecklist = [
  "Expliqué qué le importa a la otra persona y qué puedo aportar.",
  "Di un ejemplo concreto en lugar de solo prometer.",
  "Cerré con una pregunta o un próximo paso claro.",
  "Usé un tono seguro y respetuoso, sin exagerar ni presionar.",
];

const writingChecklist = [
  "Expliqué de qué entrega estoy hablando.",
  "Pedí una nueva fecha concreta.",
  "Expliqué el motivo brevemente, sin culpar a nadie.",
  "Cerré el correo con un tono respetuoso.",
];

function readProgress(key: string): LabId[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isLabId) : [];
  } catch {
    return [];
  }
}

function ScenarioPractice({ task, onDone }: { task: ScenarioId; onDone: () => void }) {
  const [round, setRound] = useState<0 | 1>(0);
  const [choice, setChoice] = useState<number | null>(null);
  const scene = SCENARIOS[task][round];
  const heading = useRef<HTMLHeadingElement>(null);

  return <div className="space-y-4">
    <h3 ref={heading} tabIndex={-1} className="font-semibold">{round === 0 ? "Primer caso" : "Reto de comprobación"}</h3>
    <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">{scene.context}</p>
    <form key={round} className="space-y-3" onSubmit={event => {
      event.preventDefault();
      if (choice !== scene.best) return;
      if (round === 1) { onDone(); return; }
      setRound(1); setChoice(null);
      requestAnimationFrame(() => heading.current?.focus());
    }}>
      <fieldset className="space-y-2">
        <legend className="mb-2 font-medium">{scene.question}</legend>
        {scene.choices.map((option, index) => <label key={option.text} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/15 p-3 text-sm has-[:checked]:border-violet-400">
          <input type="radio" name="lab-choice" checked={choice === index} onChange={() => setChoice(index)} />
          <span>{option.text}</span>
        </label>)}
      </fieldset>
      {choice !== null && <p role="status" className="rounded-xl bg-white/5 p-3 text-sm">{scene.choices[choice].feedback}</p>}
      <Button type="submit" disabled={choice !== scene.best}>{round === 0 ? "Probar con otro caso" : "Terminar la práctica"}</Button>
    </form>
  </div>;
}

function CheckList({ labels, selected, onCheck }: {
  labels: string[]; selected: number[]; onCheck: (item: number) => void;
}) {
  return <fieldset className="space-y-2">
    <legend className="mb-2 font-medium">Revísate con esta lista</legend>
    {labels.map((label, index) => <label key={label} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-white/15 p-3 text-sm">
      <input type="checkbox" checked={selected.includes(index)} onChange={() => onCheck(index)} />
      <span>{label}</span>
    </label>)}
  </fieldset>;
}

function WritingPractice({ onDone }: { onDone: () => void }) {
  const [draft, setDraft] = useState("");
  const [revision, setRevision] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const enough = draft.trim().length >= 25;
  return <div className="space-y-4">
    <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
      La exposición de Historia se entrega el martes. Tu equipo perdió un archivo y puede rehacerlo para el jueves.
      Escribe al profesor un correo breve con asunto, solicitud, motivo y despedida.
    </p>
    <label className="block space-y-2 text-sm font-medium">{revision === null ? "Tu primer borrador" : "Tu versión revisada"}
      <textarea rows={5} maxLength={1200} className="block w-full rounded-xl border border-white/15 bg-white/5 p-3"
        value={revision ?? draft} onChange={event => revision === null ? setDraft(event.target.value) : setRevision(event.target.value)} />
    </label>
    {revision === null ? <Button disabled={!enough} onClick={() => setRevision(draft)}>Revisar mi borrador</Button> : <>
      <CheckList labels={writingChecklist} selected={selected} onCheck={index =>
        setSelected(current => current.includes(index) ? current.filter(item => item !== index) : [...current, index])} />
      <details className="rounded-xl border border-white/15 p-3 text-sm">
        <summary className="cursor-pointer font-medium">Comparar con mi primer borrador</summary>
        <p className="mt-2 whitespace-pre-wrap break-words">{draft}</p>
      </details>
      <details className="rounded-xl border border-white/15 p-3 text-sm">
        <summary className="cursor-pointer font-medium">Ver un correo de ejemplo</summary>
        <p className="mt-2 whitespace-pre-line">{`Asunto: Solicitud de prórroga para la exposición de Historia
Profesor:
¿Podríamos entregar la exposición el jueves en lugar del martes? Perdimos uno de los archivos del equipo y estamos rehaciéndolo. Gracias por considerar la solicitud.
Saludos,
El equipo`}</p>
      </details>
      <p className="text-xs text-slate-400">Esta es una autoevaluación. El correo no se envía ni se guarda.</p>
      <Button disabled={selected.length === 0 || revision.trim().length < 25} onClick={onDone}>Terminar la práctica</Button>
    </>}
  </div>;
}

function VoicePractice({ onDone, pitch = false }: { onDone: () => void; pitch?: boolean }) {
  const [phase, setPhase] = useState<"idle" | "opening" | "recording" | "saving">("idle");
  const [audio, setAudio] = useState("");
  const [pitchContext, setPitchContext] = useState<"entrevista" | "propuesta">("entrevista");
  const [error, setError] = useState("");
  const [noMic, setNoMic] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const objectUrl = useRef("");
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (timer.current) clearTimeout(timer.current);
      if (recorder.current) {
        recorder.current.onstop = null;
        recorder.current.ondataavailable = null;
        recorder.current.onerror = null;
        if (recorder.current.state !== "inactive") recorder.current.stop();
      }
      stream.current?.getTracks().forEach(track => track.stop());
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  }, []);

  function stop() {
    if (recorder.current?.state === "recording") {
      setPhase("saving");
      recorder.current.stop();
    }
  }

  async function start() {
    if (phase !== "idle") return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Este navegador no puede grabar. Puedes ensayar sin grabación.");
      return;
    }
    setError(""); setPhase("opening");
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!active.current) { input.getTracks().forEach(track => track.stop()); return; }
      stream.current = input;
      const next = new MediaRecorder(input);
      recorder.current = next;
      const chunks: Blob[] = [];
      next.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      next.onerror = () => {
        next.onstop = null;
        if (timer.current) clearTimeout(timer.current);
        input.getTracks().forEach(track => track.stop());
        if (active.current) { setPhase("idle"); setError("No pude grabar. Puedes ensayar sin grabación."); }
      };
      next.onstop = () => {
        if (timer.current) clearTimeout(timer.current);
        input.getTracks().forEach(track => track.stop());
        if (!active.current) return;
        setPhase("idle");
        if (!chunks.length) { setError("No se capturó audio. Prueba de nuevo o ensaya sin grabación."); return; }
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = URL.createObjectURL(new Blob(chunks, { type: next.mimeType || chunks[0].type }));
        setAudio(objectUrl.current); setSelected([]);
      };
      next.start();
      timer.current = setTimeout(stop, 60_000);
      setNoMic(false); setPhase("recording");
    } catch {
      stream.current?.getTracks().forEach(track => track.stop());
      if (active.current) { setPhase("idle"); setError("No pude acceder al micrófono. Revisa el permiso o ensaya sin grabación."); }
    }
  }

  return <div className="space-y-4">
    {pitch ? <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
      <label className="block font-medium">Elige una situación
        <select value={pitchContext} disabled={phase !== "idle"} className="mt-1 block min-h-11 w-full rounded-lg border border-white/15 bg-white/5 px-2"
          onChange={event => {
            setPitchContext(event.target.value === "propuesta" ? "propuesta" : "entrevista");
            if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
            objectUrl.current = "";
            setAudio(""); setNoMic(false); setSelected([]); setError("");
          }}>
          <option value="entrevista">Entrevista: presentar lo que aportas</option>
          <option value="propuesta">Reunión: convencer con una propuesta</option>
        </select>
      </label>
      <p>{pitchContext === "entrevista"
        ? "Te entrevistan para organizar un evento estudiantil. Explica qué puedes aportar, cuenta una situación real en la que lo demostraste y pregunta por el siguiente paso."
        : "Quieres que el centro de estudiantes pruebe una hora semanal de tutoría entre compañeros. Explica qué problema resuelve, da un ejemplo y pide autorización para probarla durante dos semanas."}</p>
      <p><strong>En 30 a 60 segundos:</strong> empieza por lo que le importa a quien te escucha, explica tu aporte con un ejemplo y termina con una petición concreta. Si te objetan el costo o el tiempo, pregunta qué les preocupa antes de ofrecer otra opción.</p>
    </div> : <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
      <p><strong>Claridad.</strong> Explícale algo que aprendiste a un compañero que faltó. Empieza por la idea principal y pon un ejemplo en una frase corta.</p>
      <p><strong>Tono de voz.</strong> Di «Necesitamos entregar esto hoy» dos veces en la misma grabación: primero como un recordatorio amable, luego como un aviso urgente. Cambia la pausa y dónde pones el énfasis, sin gritar ni forzar la voz.</p>
      <p>Al escucharte, ¿se distingue la intención en cada toma? ¿Se entienden ambas? Conserva tu acento natural.</p>
    </div>}
    <div className="flex flex-wrap gap-2">
      {phase === "recording" ? <Button variant="danger" onClick={stop}>Detener grabación</Button> :
        <Button onClick={start} disabled={phase !== "idle"}>{audio ? "Volver a grabar" : "Grabar mi práctica"}</Button>}
      {!audio && <Button variant="secondary" disabled={phase !== "idle"} onClick={() => {setNoMic(true); setError("");}}>Ensayar sin grabación</Button>}
    </div>
    {phase !== "idle" && <p role="status" className="text-sm">
      {phase === "opening" ? "Esperando permiso del micrófono…" : phase === "recording" ? "Grabando. Se detendrá a los 60 segundos." : "Preparando el audio…"}
    </p>}
    {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
    {audio && phase === "idle" && <div className="space-y-2">
      <p id="lab-audio-label" className="text-sm font-medium">Escucha tu práctica</p>
      <audio controls src={audio} aria-labelledby="lab-audio-label" className="w-full" />
    </div>}
    {(audio || noMic) && phase === "idle" && <>
      {noMic && <p className="text-sm">Ensaya en voz alta y marca lo que lograste. No se hará ninguna medición automática.</p>}
      <CheckList labels={pitch ? pitchChecklist : audioChecklist} selected={selected} onCheck={index =>
        setSelected(current => current.includes(index) ? current.filter(item => item !== index) : [...current, index])} />
      <Button disabled={selected.length === 0} onClick={onDone}>Terminar la práctica</Button>
    </>}
    <p className="text-xs text-slate-400">Tu grabación no se envía ni se guarda. No se califica tu acento.</p>
  </div>;
}

export function SoftSkillsPracticeLab({ userId }: { userId: string | null }) {
  const key = `kampus.skills-lab.v1.${userId ?? "anonymous"}`;
  const [completed, setCompleted] = useState<LabId[]>(() => readProgress(key));
  const [open, setOpen] = useState<LabId | null>(null);
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const task = LABS.find(lab => lab.id === open);

  function select(id: LabId | null) {
    setOpen(id); setNotice("");
    requestAnimationFrame(() => heading.current?.focus());
  }

  function finish(id: LabId) {
    const next = [...new Set([...completed, id])];
    setCompleted(next);
    select(null);
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
      setNotice("Práctica completada.");
    } catch {
      setNotice("Práctica completada. Este navegador no permitió guardar el avance.");
    }
  }

  return <section aria-labelledby="skills-lab-title" className="space-y-3">
    <h2 id="skills-lab-title" tabIndex={-1} ref={task ? undefined : heading} className="text-lg font-semibold">Habilidades para la vida real</h2>
    {task ? <Card className="space-y-4">
      <Button variant="ghost" onClick={() => select(null)}><ArrowLeft aria-hidden className="size-4" /> Volver a las prácticas</Button>
      <header>
        <h3 ref={heading} tabIndex={-1} className="text-lg font-semibold">{task.name}</h3>
        <p className="text-sm text-slate-400">{task.minutes} min · práctica sin nota</p>
      </header>
      {task.id === "redaccion" ? <WritingPractice onDone={() => finish(task.id)} />
        : task.id === "diccion" || task.id === "presentacion" ? <VoicePractice pitch={task.id === "presentacion"} onDone={() => finish(task.id)} />
        : <ScenarioPractice task={task.id} onDone={() => finish(task.id)} />}
    </Card> : <>
      <p className="text-sm text-slate-300">Elige una habilidad y ensáyala en una situación concreta. No necesitas hacer primero el diagnóstico general.</p>
      {notice && <p role="status" className="text-sm text-emerald-400">{notice}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {LABS.map(lab => <Card key={lab.id} className="flex flex-col">
          <CardHeader className="flex-1">
            <CardTitle>{lab.name}</CardTitle>
            <CardDescription>{lab.task}</CardDescription>
          </CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" aria-label={`Practicar ${lab.name}`} onClick={() => select(lab.id)}>Practicar</Button>
            {completed.includes(lab.id) && <span className="inline-flex items-center gap-1 text-xs text-emerald-400"><CheckCircle2 aria-hidden className="size-4" /> Practicada</span>}
          </div>
        </Card>)}
      </div>
      <p className="text-xs text-slate-400">El avance de estas prácticas solo queda guardado en este navegador.</p>
    </>}
  </section>;
}
