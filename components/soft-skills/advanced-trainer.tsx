"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TRAINER, TRAINER_IDS, feedbackScore, measureVoice, parseTrainerReply, readAttempts, summarizeAttempts, type Attempt, type Feedback, type TrainerId, type Turn } from "@/lib/soft-skills/trainer";

const formatScore = (n: number | null) => n === null ? "Sin evaluar" : n + "/100";

function ScoreRadar({ attempts }: { attempts: Attempt[] }) {
  const scores = TRAINER_IDS.map(id => summarizeAttempts(attempts, id));
  const point = (i: number, pct: number) => {
    const angle = Math.PI * 2 * i / TRAINER_IDS.length - Math.PI / 2;
    return [130 + Math.cos(angle)*83*pct/100, 108 + Math.sin(angle)*83*pct/100];
  };
  const labels = ["Voz*", "Redacción", "Negociación", "Ventas", "Entrevista", "Ideas"];
  return <Card className="space-y-3">
    <CardHeader>
      <CardTitle>Radar de competencias</CardTitle>
      <CardDescription>Resultados de prácticas reales con IA, no calificaciones oficiales. Compara tu primer resultado con el más reciente.</CardDescription>
    </CardHeader>
    <div className="grid items-center gap-4 md:grid-cols-2">
      <svg viewBox="0 0 260 220" className="mx-auto w-full max-w-[330px]" role="img" aria-label="Radar de seis competencias; los ejes sin resultado no se dibujan">
        {[25,50,75,100].map(pct => <polygon key={pct} points={scores.map((_,i)=>point(i,pct).join(",")).join(" ")} stroke="currentColor" strokeOpacity=".17" fill="none" />)}
        {scores.map((score,i) => {
          const [x,y]=point(i,100); const [lx,ly]=point(i,124);
          const p=score.latest === null ? null : point(i, score.latest);
          return <g key={labels[i]}>
            <line x1="130" y1="108" x2={x} y2={y} stroke="currentColor" strokeOpacity=".2" />
            <text x={lx} y={ly} fontSize="9" textAnchor="middle" dominantBaseline="middle" fill="currentColor">{labels[i]}</text>
            {p && <><line x1="130" y1="108" x2={p[0]} y2={p[1]} stroke="#a78bfa" strokeWidth="2" /><circle cx={p[0]} cy={p[1]} r="4" fill="#a78bfa" /></>}
          </g>;
        })}
        {scores.every(s=>s.latest!==null) && <polygon points={scores.map((s,i)=>point(i,s.latest ?? 0).join(",")).join(" ")} fill="#a78bfa" fillOpacity=".17" stroke="#a78bfa" strokeWidth="2" />}
      </svg>
      <div className="space-y-2">
        {TRAINER_IDS.map((id,i) => {
          const s=scores[i]; const delta=s.first===null || s.latest===null ? null : s.latest-s.first;
          return <div key={id} className="rounded-lg border border-white/10 p-2.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-1"><span className="font-medium">{labels[i]}</span><span>{formatScore(s.latest)}</span></div>
            {s.latest!==null && <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-violet-400" style={{width:s.latest+"%"}} /></div>}
            <p className="mt-1 text-xs text-slate-400">{s.count ? s.count+" práctica(s) · Inicial "+formatScore(s.first)+(s.count>1 && delta!==null ? " · Cambio "+(delta>0?"+":"")+delta+" puntos" : "") : "Pendiente de primera práctica"}</p>
          </div>;
        })}
      </div>
    </div>
    <p className="text-xs text-slate-400">* Voz: el radar puntúa el contenido de la transcripción, no tu acento ni la pronunciación. Las medidas acústicas se muestran aparte. El historial (solo fecha, habilidad y puntuación) se conserva en este navegador.</p>
  </Card>;
}

function Result({ id, feedback }: {id: TrainerId; feedback: Feedback}) {
  return <div className="space-y-3 rounded-xl border border-violet-400/30 bg-violet-500/5 p-4" role="status">
    <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold">Retroalimentación formativa</h4><strong className="text-lg">{feedbackScore(feedback)}/100</strong></div>
    <p className="text-xs text-slate-400">Rúbrica orientativa de 0 a 4 por criterio, evaluada por IA. No mide aptitud profesional ni sustituye a un docente.</p>
    {TRAINER[id].rubric.map((criterion,i)=><div key={criterion} className="text-sm">
      <div className="flex justify-between gap-2"><span>{criterion}</span><span>{feedback.scores[i]}/4</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-violet-400" style={{width:feedback.scores[i]*25+"%"}} /></div>
    </div>)}
    <div className="space-y-2 text-sm">
      {([["Lo que hiciste bien",feedback.strength],["Qué mejorar",feedback.improve],["Tu próximo reto",feedback.nextStep],["Ejemplo para aprender",feedback.example]] as const).map(([label, value])=><div key={label} className="rounded-lg bg-white/5 p-3"><p className="font-semibold">{label}</p><p className="mt-1 whitespace-pre-wrap break-words">{value}</p></div>)}
    </div>
  </div>;
}

function VoiceCapture({ onTranscript, locked, onDuration }: { onTranscript:(s:string)=>void; locked:boolean; onDuration:(n:number|null)=>void }) {
  const [phase,setPhase]=useState<"idle"|"opening"|"recording"|"processing">("idle");
  const [source,setSource]=useState("");
  const [blob,setBlob]=useState<Blob|null>(null);
  const [metrics,setMetrics]=useState<ReturnType<typeof measureVoice>>(null);
  const [error,setError]=useState("");
  const [transcribing,setTranscribing]=useState(false);
  const rec=useRef<MediaRecorder|null>(null);
  const stream=useRef<MediaStream|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const objectUrl=useRef("");
  const active=useRef(false);
  const transcriptRequest=useRef<AbortController|null>(null);
  useEffect(()=>{
    active.current=true;
    return ()=>{
      active.current=false;
      if(timer.current) clearTimeout(timer.current);
      const recorder=rec.current;
      if(recorder){ recorder.onstop=null; recorder.ondataavailable=null; recorder.onerror=null; if(recorder.state!=="inactive") recorder.stop(); }
      stream.current?.getTracks().forEach(t=>t.stop());
      transcriptRequest.current?.abort();
      if(objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  },[]);
  function stop(){
    if(rec.current?.state==="recording"){setPhase("processing"); rec.current.stop();}
  }
  async function start(){
    if(phase!=="idle" || locked || transcribing) return;
    if(!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==="undefined"){setError("Tu navegador no admite grabación. Puedes escribir lo que dijiste.");return;}
    setError(""); setPhase("opening");
    try{
      const mic=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!active.current){mic.getTracks().forEach(t=>t.stop());return;}
      stream.current=mic;
      const recorder=new MediaRecorder(mic);
      rec.current=recorder;
      const chunks:Blob[]=[];
      recorder.ondataavailable=e=>{if(e.data.size) chunks.push(e.data);};
      recorder.onerror=()=>{recorder.onstop=null;if(timer.current)clearTimeout(timer.current);mic.getTracks().forEach(t=>t.stop());if(active.current){setError("No se pudo grabar. Intenta de nuevo.");setPhase("idle");}};
      recorder.onstop=async()=>{
        if(timer.current) clearTimeout(timer.current);
        mic.getTracks().forEach(t=>t.stop());
        if(!active.current)return;
        const recording=new Blob(chunks,{type:recorder.mimeType || chunks[0]?.type || "audio/webm"});
        if(!recording.size){setError("La grabación está vacía.");setPhase("idle");return;}
        if(objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current=URL.createObjectURL(recording);
        setSource(objectUrl.current);setBlob(recording);setMetrics(null);onDuration(null);
        let context:AudioContext|null=null;
        try{
          context=new AudioContext();
          const decoded=await context.decodeAudioData(await recording.arrayBuffer());
          const result=measureVoice(decoded.getChannelData(0),decoded.sampleRate);
          if(active.current){setMetrics(result);onDuration(result?.seconds ?? null);if(!result)setError("No se detectó una señal clara. Revisa el micrófono.");}
        }catch{if(active.current)setError("Puedes escuchar el audio, pero este formato no permite calcular sus medidas en el navegador.");}
        finally{if(context) await context.close().catch(()=>{}); if(active.current)setPhase("idle");}
      };
      recorder.start();
      timer.current=setTimeout(stop,60_000);
      setPhase("recording");
    }catch{stream.current?.getTracks().forEach(t=>t.stop());if(active.current){setError("No pude acceder al micrófono. Revisa los permisos o escribe tu explicación.");setPhase("idle");}}
  }
  async function transcribe(){
    if(!blob || transcribing || locked) return;
    setError("");setTranscribing(true);
    const controller=new AbortController();transcriptRequest.current=controller;
    try{
      const fd=new FormData();fd.append("file",blob,"practice");fd.append("consent","yes");
      const res=await fetch("/api/skills/trainer",{method:"POST",body:fd,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(52_000)])});
      const data=await res.json() as {transcript?:string;error?:string};
      if(!res.ok || typeof data.transcript!=="string") throw new Error(data.error || "No pude transcribir el audio.");
      if(active.current)onTranscript(data.transcript);
    }catch(e){if(active.current)setError(e instanceof Error?e.message:"No pude transcribir el audio.");}
    finally{if(active.current)setTranscribing(false);}
  }
  return <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-3">
    <p className="font-medium">Practica en voz alta (hasta 60 segundos)</p>
    <p className="text-sm text-slate-300">Ensaya con tu acento natural. Marca la idea principal, haz pausas y cambia el énfasis según la intención. Las medidas de sonido se calculan en tu dispositivo; no son un diagnóstico de dicción, tono emocional o acento.</p>
    <div className="flex flex-wrap gap-2">
      {phase==="recording"?<Button variant="danger" onClick={stop}>Detener grabación</Button>:<Button type="button" variant="secondary" disabled={phase!=="idle"||transcribing||locked} onClick={()=>void start()}>{source?"Volver a grabar":"Grabar mi voz"}</Button>}
      {phase==="opening" && <span role="status">Esperando el micrófono…</span>}
      {phase==="processing" && <span role="status">Calculando medidas…</span>}
    </div>
    {source && <audio controls src={source} className="w-full" aria-label="Escucha tu grabación" />}
    {metrics && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {[[metrics.seconds+" s","Duración"],[metrics.pauses,"Pausas o silencios largos aprox."],[metrics.quietPct+"%","Señal baja aprox."],[metrics.volumeVariation+"%","Variación de volumen"],[metrics.pitchSpread===null?"No estimado":metrics.pitchSpread+" semitonos","Variación tonal aprox. (F0)"]].map(([value,label])=><div key={label} className="rounded-lg border border-white/10 p-2"><p className="text-lg font-semibold">{value}</p><p className="text-xs">{label}</p></div>)}
      {metrics.clipping && <p className="col-span-full text-sm text-amber-300">La señal alcanzó un pico alto. Prueba alejando ligeramente el micrófono.</p>}
      <p className="col-span-full text-xs text-slate-400">Las pausas y el volumen dependen del ruido y del micrófono; escucha el audio para confirmar. No hay un valor universal ideal.</p>
    </div>}
    {blob && <div className="space-y-2">
      <p className="text-xs text-slate-400">Solo al pulsar el botón autorizas enviar esta grabación al servicio IA de transcripción. No incluyas datos personales. Puedes omitirlo y escribir tu explicación.</p>
      <Button variant="secondary" disabled={transcribing||locked||phase!=="idle"} onClick={()=>void transcribe()}>{transcribing?"Transcribiendo…":"Enviar audio y transcribir con IA"}</Button>
    </div>}
    {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
  </div>;
}

function TrainingSession({id,onFinish,onClose}:{id:TrainerId;onFinish:(score:number)=>void;onClose:()=>void}) {
  const config=TRAINER[id];
  const dialogue=config.mode==="dialogue";
  const [messages,setMessages]=useState<Turn[]>(()=>dialogue?[{role:"assistant",content:config.opening}]:[]);
  const [draft,setDraft]=useState("");
  const [feedback,setFeedback]=useState<Feedback|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [voiceDuration,setVoiceDuration]=useState<number|null>(null);
  const [transcribed,setTranscribed]=useState(false);
  const request=useRef<AbortController|null>(null);
  const pending=useRef(false);
  const active=useRef(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;request.current?.abort();};},[]);
  const userTurns=messages.filter(m=>m.role==="user").length;
  async function send(){
    const text=draft.trim();
    if(!text || pending.current || (dialogue && (feedback || userTurns>=3)))return;
    setError("");pending.current=true;setBusy(true);
    const next:Turn[]=dialogue?[...messages,{role:"user",content:text}]:[{role:"user",content:text}];
    const final=!dialogue || userTurns===2;
    const controller=new AbortController();request.current=controller;
    try{
      const res=await fetch("/api/skills/trainer",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,messages:next}),
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(52_000)])
      });
      const body:unknown=await res.json().catch(()=>null);
      if(!res.ok){const err=body && typeof body==="object" && "error" in body ? String(body.error) : "No se pudo conectar al entrenador.";throw new Error(err);}
      const result=parseTrainerReply(body,final);
      if(!result)throw new Error("La respuesta no fue válida; intenta de nuevo.");
      if(!active.current)return;
      setMessages([...next,{role:"assistant",content:result.reply}]);
      if(dialogue)setDraft("");
      if(result.feedback){setFeedback(result.feedback);onFinish(feedbackScore(result.feedback));}
    }catch(e){if(active.current)setError(e instanceof Error?e.message:"Error de conexión. Tu texto se conserva.");}
    finally{pending.current=false;if(active.current)setBusy(false);}
  }
  function restart(){setMessages(dialogue?[{role:"assistant",content:config.opening}]:[]);setFeedback(null);setError("");setDraft("");setVoiceDuration(null);setTranscribed(false);}
  return <Card className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Button variant="ghost" onClick={onClose}>Volver al entrenador</Button>
      <span className="text-xs text-slate-400">{dialogue?"Simulación · "+userTurns+"/3 intervenciones":"Práctica individual"}</span>
    </div>
    <CardHeader><CardTitle>{config.title}</CardTitle><CardDescription>{config.context}</CardDescription></CardHeader>
    {dialogue && <div className="space-y-2" aria-live="polite">
      {messages.map((m,i)=><div key={i} className={(m.role==="user"?"ml-auto bg-violet-500/15":"mr-auto bg-white/5")+" max-w-[92%] rounded-xl p-3 text-sm whitespace-pre-wrap break-words"}>
        <p className="mb-1 text-xs font-medium">{m.role==="user"?"Tú":"Interlocutor IA"}</p>{m.content}
      </div>)}
    </div>}
    {id==="voz" && <VoiceCapture locked={busy} onDuration={setVoiceDuration} onTranscript={s=>{setDraft(s);setTranscribed(true);}}/>}
    {id==="voz" && transcribed && <p className="text-xs text-slate-400">Revisa la transcripción y corrige errores del reconocimiento antes de evaluarla.{voiceDuration && draft.trim() ? " Ritmo aproximado: "+Math.round(draft.trim().split(/\s+/).length*60/voiceDuration)+" palabras/minuto (incluye silencios)." : ""}</p>}
    {(!dialogue || !feedback) && <form onSubmit={e=>{e.preventDefault();void send();}} className="space-y-2">
      <label className="block text-sm font-medium">{dialogue?"Tu respuesta":id==="voz"?"Transcripción o texto de lo que explicaste":"Tu borrador o versión revisada"}
        <textarea value={draft} onChange={e=>setDraft(e.target.value)} maxLength={1800} rows={dialogue?3:6} disabled={busy} className="mt-1 block w-full rounded-xl border border-white/15 bg-white/5 p-3 text-sm" placeholder={dialogue?"Responde con tus propias palabras…":"Escribe o pega aquí tu texto…"} />
      </label>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-400">{draft.length}/1800</span>
        <Button type="submit" disabled={busy||draft.trim().length<(dialogue?3:15)}>{busy?"Procesando…":dialogue?"Responder":feedback?"Evaluar versión revisada":"Evaluar con IA"}</Button>
      </div>
      <p className="text-xs text-slate-400">Tu texto se envía al servicio IA al evaluar o responder. Evita información personal. La conversación y el texto no se guardan en el historial del entrenador.</p>
    </form>}
    {busy && <p role="status" className="text-sm">El entrenador está preparando una respuesta…</p>}
    {error && <p role="alert" className="rounded-lg border border-amber-400/30 p-3 text-sm text-amber-300">{error} Puedes reintentar sin perder el texto o regresar a las prácticas guiadas.</p>}
    {feedback && <><Result id={id} feedback={feedback}/><Button variant="secondary" onClick={restart} disabled={busy}>Nueva práctica</Button></>}
  </Card>;
}

export function AdvancedTrainer({userId}:{userId:string|null}) {
  const key="kampus.skills-trainer.v1."+(userId??"anonymous");
  const [attempts,setAttempts]=useState<Attempt[]>(()=>{try{return readAttempts(localStorage.getItem(key));}catch{return [];}});
  const [selected,setSelected]=useState<TrainerId|null>(null);
  const [notice,setNotice]=useState("");
  function record(id:TrainerId,score:number){
    const next=[...attempts,{id,score,at:Date.now()}].slice(-120);
    setAttempts(next);
    try{localStorage.setItem(key,JSON.stringify(next));setNotice("Resultado incorporado a tu radar.");}catch{setNotice("Resultado incorporado al radar de esta sesión; el navegador no permitió guardar el historial.");}
  }
  return <section aria-labelledby="advanced-skills-title" className="space-y-3">
    <div><h2 id="advanced-skills-title" className="text-lg font-semibold">Entrenador de habilidades con IA</h2><p className="text-sm text-slate-300">Practica conversaciones de tres intercambios, mejora tus escritos, ensaya tu voz y sigue tus competencias.</p></div>
    {selected?<TrainingSession key={selected} id={selected} onFinish={score=>record(selected,score)} onClose={()=>setSelected(null)}/>:<>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2">
        {TRAINER_IDS.map(id=><Card key={id} className="flex flex-col"><CardHeader className="flex-1"><CardTitle>{TRAINER[id].title}</CardTitle><CardDescription>{id==="voz"?"Grabación, medidas locales y revisión del contenido.":id==="redaccion"?"Retroalimentación personalizada y segunda versión.":"Responde a un interlocutor y recibe una rúbrica al finalizar."}</CardDescription></CardHeader>
          <Button variant="secondary" onClick={()=>{setSelected(id);setNotice("");}} aria-label={"Entrenar "+TRAINER[id].title}>Entrenar</Button>
        </Card>)}
      </div>
      <ScoreRadar attempts={attempts}/>
    </>}
    {notice && <p role="status" className="text-xs text-emerald-400">{notice}</p>}
    <p className="text-xs text-slate-400">El entrenador usa el servicio IA de Kampus con límites diarios. Si se agota tu cuota, las prácticas guiadas siguen disponibles.</p>
  </section>;
}
