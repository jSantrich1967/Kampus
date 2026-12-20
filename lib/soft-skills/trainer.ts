/** Advanced practice uses fixed server-owned scenarios; evaluations are formative, not certificates. */
export const TRAINER = {
  voz: { title: "Coach de voz y dicción", mode: "coach", opening: "", context: "Explica en 30–60 segundos una idea que aprendiste, con un ejemplo y una conclusión.", rubric: ["Idea principal y estructura", "Claridad de las palabras escritas", "Ejemplo concreto", "Cierre comprensible"] },
  redaccion: { title: "Editor de redacción IA", mode: "coach", opening: "", context: "Escribe al profesor para pedir entregar el trabajo de Historia el jueves en vez del martes porque tu equipo perdió un archivo. Incluye asunto, petición, razón y despedida.", rubric: ["Propósito y estructura", "Gramática y ortografía", "Claridad y concisión", "Tono y petición concreta"] },
  negociacion: { title: "Negociación con proveedor", mode: "dialogue", opening: "Puedo entregar 40 carpetas el lunes, pero para el viernes solo tengo 20. El precio por 40 es $80. ¿Qué necesitas exactamente?", context: "Eres quien organiza un taller. Necesitas 20 carpetas el viernes y otras 20 el lunes; tienes un presupuesto de $75. Negocia sin inventar garantías ni presionar. Interlocutor: proveedor firme, pero flexible si se entiende su logística.", rubric: ["Explorar intereses", "Proponer alternativas", "Argumentar con respeto", "Cerrar condiciones verificables"] },
  ventas: { title: "Ventas: cliente exigente", mode: "dialogue", opening: "Necesito una lámpara para estudiar tres horas cuando se vaya la luz, pero no quiero gastar mucho. ¿Qué me recomiendas?", context: "Vendes dos lámparas: una de $15 y 2 horas de autonomía, otra de $25 y 4 horas. El cliente tiene $20 y duda sobre pagar más. Pregunta, escucha y busca una opción honesta; no inventes especificaciones. Interlocutor: cliente escéptico que formula objeciones.", rubric: ["Escucha y preguntas", "Valor basado en necesidades", "Manejo honesto de objeciones", "Siguiente paso sin presión"] },
  entrevista: { title: "Entrevista laboral", mode: "dialogue", opening: "Gracias por venir. ¿Qué te interesa de este puesto de asistente de proyectos y qué experiencia concreta aportarías?", context: "Simula una entrevista inicial para un puesto de asistente de proyectos. Pide ejemplos con situación, acción y resultado; plantea una dificultad realista y una pregunta de seguimiento. No pidas datos sensibles, no realices decisiones de contratación.", rubric: ["Presentación relevante", "Evidencia y ejemplos", "Respuesta a dificultades", "Comunicación profesional"] },
  idea: { title: "Presenta y vende una idea", mode: "dialogue", opening: "Tenemos poco tiempo y presupuesto. Cuéntame qué problema resuelve tu propuesta y por qué deberíamos probarla.", context: "Propón una hora semanal de tutoría entre compañeros. El interlocutor representa al centro de estudiantes: exige impacto, recursos y una prueba pequeña. Objetivo: obtener acuerdo sobre un experimento medible, no manipular.", rubric: ["Problema y propuesta", "Beneficio y evidencia", "Respuesta a objeciones", "Petición y próximo paso"] },
} as const;

export type TrainerId = keyof typeof TRAINER;
export const TRAINER_IDS = Object.keys(TRAINER) as TrainerId[];
export type Turn = { role: "user" | "assistant"; content: string };
export type Feedback = { scores: [number, number, number, number]; strength: string; improve: string; nextStep: string; example: string };
export type TrainerReply = { reply: string; feedback: Feedback | null };
export type Attempt = { id: TrainerId; at: number; score: number };
export type TrainerInput = { id: TrainerId; messages: Turn[] };

export function isTrainerId(value: unknown): value is TrainerId {
  return typeof value === "string" && TRAINER_IDS.some(id => id === value);
}

export function parseTrainerInput(value: unknown): TrainerInput | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!isTrainerId(v.id) || !Array.isArray(v.messages)) return null;
  const config = TRAINER[v.id];
  const list: Turn[] = [];
  if (config.mode === "coach" ? v.messages.length !== 1 : ![2, 4, 6].includes(v.messages.length)) return null;
  for (let i = 0; i < v.messages.length; i++) {
    const item: unknown = v.messages[i];
    if (!item || typeof item !== "object") return null;
    const turn = item as Record<string, unknown>;
    const role = config.mode === "coach" || i % 2 === 1 ? "user" : "assistant";
    if (turn.role !== role || typeof turn.content !== "string" || !turn.content.trim() || turn.content.length > 1800) return null;
    list.push({ role, content: turn.content.trim() });
  }
  if (config.mode === "dialogue" && list[0].content !== config.opening) return null;
  return { id: v.id, messages: list };
}

export function needsFeedback(input: TrainerInput): boolean {
  return TRAINER[input.id].mode === "coach" || input.messages.length === 6;
}

export function parseTrainerReply(value: unknown, final: boolean): TrainerReply | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.reply !== "string" || !v.reply.trim() || v.reply.length > 1800) return null;
  if (!final) return { reply: v.reply.trim(), feedback: null };
  if (!v.feedback || typeof v.feedback !== "object") return null;
  const f = v.feedback as Record<string, unknown>;
  if (!Array.isArray(f.scores) || f.scores.length !== 4 || !f.scores.every(n => Number.isInteger(n) && n >= 0 && n <= 4)) return null;
  if (!["strength", "improve", "nextStep", "example"].every(k => typeof f[k] === "string" && (f[k] as string).trim().length > 0 && (f[k] as string).length <= 1600)) return null;
  return { reply: v.reply.trim(), feedback: {
    scores: f.scores as Feedback["scores"], strength: f.strength as string,
    improve: f.improve as string, nextStep: f.nextStep as string, example: f.example as string,
  } };
}

export function feedbackScore(feedback: Feedback): number {
  return Math.round(feedback.scores.reduce((sum, n) => sum + n, 0) * 100 / 16);
}

export function readAttempts(raw: string | null): Attempt[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item: unknown): item is Attempt => {
      if (!item || typeof item !== "object") return false;
      const x = item as Partial<Attempt>;
      return isTrainerId(x.id) && typeof x.at === "number" && Number.isFinite(x.at) &&
        typeof x.score === "number" && Number.isInteger(x.score) && x.score >= 0 && x.score <= 100;
    }).sort((a,b) => a.at-b.at).slice(-120);
  } catch { return []; }
}

export function summarizeAttempts(attempts: Attempt[], id: TrainerId) {
  const group = attempts.filter(a => a.id === id);
  return { count: group.length, first: group[0]?.score ?? null, latest: group.at(-1)?.score ?? null };
}

/** Measures signal properties, not accent, pronunciation, emotion, or ability. */
export function measureVoice(samples: Float32Array, rate: number) {
  if (!samples.length || !Number.isFinite(rate) || rate <= 0) return null;
  const frame = Math.max(1, Math.round(rate * 0.05));
  const rms: number[] = [];
  let peak = 0;
  for (let start = 0; start < samples.length; start += frame) {
    const end = Math.min(samples.length, start + frame);
    let energy = 0;
    for (let i=start; i<end; i++) { const x=samples[i]; energy+=x*x; peak=Math.max(peak,Math.abs(x)); }
    rms.push(Math.sqrt(energy/(end-start)));
  }
  if (peak < 0.005) return null;
  const ordered = [...rms].sort((a,b) => a-b);
  const high = ordered[Math.floor((ordered.length-1)*0.9)];
  const threshold = Math.max(0.004, high*0.12);
  let quiet=0, run=0, pauses=0;
  for (const value of rms) {
    if (value < threshold) { quiet++; run++; }
    else { if (run>=7) pauses++; run=0; }
  }
  const voiced = rms.filter(x=>x>=threshold);
  const mean=voiced.reduce((sum,n)=>sum+n,0)/Math.max(1,voiced.length);
  const spread=Math.sqrt(voiced.reduce((sum,n)=>sum+(n-mean)**2,0)/Math.max(1,voiced.length));
  const pitch = estimatePitchSpread(samples, rate, threshold);
  return { seconds: Math.max(1, Math.round(samples.length/rate)), pauses, quietPct: Math.round(quiet/rms.length*100), pitchSpread: pitch,
    volumeVariation: mean>0 ? Math.round(spread/mean*100) : 0, clipping: peak>=0.99 };
}

/** Rough F0 range from periodic frames; no speaker norm or emotion inference. */
function estimatePitchSpread(samples: Float32Array, rate: number, threshold: number): number | null {
  const step=Math.max(1,Math.floor(rate/8000)), hz=rate/step;
  const n=Math.round(hz*0.045), stride=Math.max(n,Math.round(hz*0.18));
  const minLag=Math.max(2,Math.floor(hz/420)), maxLag=Math.min(n-10,Math.ceil(hz/75));
  const pitches:number[]=[];
  if(maxLag<=minLag || n<20) return null;
  const reduced=new Float32Array(Math.floor(samples.length/step));
  for(let i=0;i<reduced.length;i++) reduced[i]=samples[i*step];
  for(let start=0;start+n+maxLag<reduced.length;start+=stride){
    let energy=0;
    for(let i=0;i<n;i++) energy+=reduced[start+i]**2;
    if(Math.sqrt(energy/n)<threshold)continue;
    let best=0,bestLag=0;
    const corr:number[]=[];
    for(let lag=minLag;lag<=maxLag;lag++){
      let sum=0,a=0,b=0;
      for(let i=0;i<n;i++){const x=reduced[start+i],y=reduced[start+i+lag];sum+=x*y;a+=x*x;b+=y*y;}
      const score=a>0&&b>0?sum/Math.sqrt(a*b):0;
      corr.push(score);if(score>best){best=score;bestLag=lag;}
    }
    if(best<0.75)continue;
    // Prefer the earliest strong local peak rather than its multiples.
    for(let i=1;i<corr.length-1;i++){
      if(corr[i]>=best*0.92&&corr[i]>=corr[i-1]&&corr[i]>=corr[i+1]){bestLag=minLag+i;break;}
    }
    if(bestLag)pitches.push(hz/bestLag);
  }
  if(pitches.length<5)return null;
  pitches.sort((a,b)=>a-b);
  const low=pitches[Math.floor((pitches.length-1)*0.1)],high=pitches[Math.floor((pitches.length-1)*0.9)];
  return Math.round(12*Math.log2(high/low)*10)/10;
}
