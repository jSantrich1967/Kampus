"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, GraduationCap, ListChecks } from "lucide-react";
import { useKampus } from "@/components/kampus/kampus-provider";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { localISODate } from "@/lib/cram/schedule";
import { isDemoBrowser } from "@/lib/demo/demo-session";
import { PREPARATION_PATH } from "@/lib/learning/preparation";
import { LEARNING_CATALOG } from "@/lib/learning/catalog";
import { learningSkillSchema, type LearningQuestion, type LearningSkill } from "@/lib/learning/model";
import {
  applyAnswer, CUSTOM_SKILL_LIMIT, LEARNING_TEACHER_PATH, lockForReview, misconception,
  newRun, phaseFor, readWorkspace, selectDue, writeWorkspace, type LearningRun, type TicketRun, type Workspace,
} from "@/lib/learning/progress";
import {decodeLearningAssignment, encodeLearningReport, MAX_LEARNING_ASSIGNMENT_LENGTH} from "@/lib/learning/teacher-code";
import { SourcePractice } from "@/components/learning/source-practice";

const dateFormat = new Intl.DateTimeFormat("es-VE",{dateStyle:"long",timeZone:"UTC"});
const showDate = (iso:string) => dateFormat.format(new Date(iso+"T12:00:00Z"));
const fieldClass = "min-h-11 w-full rounded-xl border border-white/15 bg-slate-950/65 px-3 py-2 text-sm text-slate-100";
const tabs = [
  {id:"map",label:"Mi mapa",Icon:ListChecks}, {id:"sources",label:"Desde mis apuntes",Icon:BookOpen},
  {id:"assigned",label:"Actividad del docente",Icon:GraduationCap},
] as const;
type View = typeof tabs[number]["id"];

function Lens({question}:{question:LearningQuestion}) {
  if(!question.source) return null;
  return <div className="rounded-xl border border-white/15 bg-white/5 p-3 text-sm">
    <p className="font-semibold">Fuente: {question.source.title} · página {question.source.page} del PDF</p>
    <blockquote className="mt-2 whitespace-pre-wrap break-words text-slate-300">{question.source.quote}</blockquote>
  </div>;
}

function ResultBox({code}:{code:string}) {
  const control=useId();
  const [copied,setCopied]=useState(false);
  if(!code) return null;
  return <details className="rounded-xl border border-white/15 bg-white/5 p-4">
    <summary className="cursor-pointer font-semibold">Compartir resultado sin nombre</summary>
    <p className="my-2 text-sm text-slate-400">Tú decides si lo compartes. El código incluye el tema y los resultados, no tu nombre ni el contenido de tu PDF.</p>
    <label className="block text-sm" htmlFor={control}>Código del resultado</label>
    <textarea className={cn(fieldClass,"font-mono")} id={control} readOnly rows={2} value={code} onFocus={e=>e.currentTarget.select()}/>
    <Button variant="secondary" size="sm" onClick={async()=>{
      try {await navigator.clipboard.writeText(code);setCopied(true);} catch {document.getElementById(control)?.focus();}
    }}>Copiar resultado</Button>
    {copied && <p role="status" className="text-sm">Código copiado.</p>}
  </details>;
}

function QuestionChoices({question, onAnswer}:{question:Pick<LearningQuestion,"prompt"|"choices">;onAnswer:(option:number)=>void}) {
  const [choice,setChoice]=useState<number|null>(null);
  const id=useId();
  return <form className="space-y-4" onSubmit={e=>{e.preventDefault();if(choice!==null)onAnswer(choice);}}>
    <fieldset className="space-y-2">
      <legend className="mb-3 text-balance text-lg font-semibold">{question.prompt}</legend>
      {question.choices.map((option,index)=><label key={index}
        className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm",
          choice===index ? "border-violet-400/65 bg-violet-500/15" : "border-white/15 bg-white/5")}>
        <input type="radio" name={id} checked={choice===index} onChange={()=>setChoice(index)}/>
        <span className="break-words">{option}</span>
      </label>)}
    </fieldset>
    <Button disabled={choice===null} type="submit">Comprobar respuesta</Button>
  </form>;
}

function Feedback({text,correct}:{text:string;correct:boolean}) {
  return <div role="status" className={cn("rounded-xl border p-4 text-sm",
    correct ? "border-emerald-500/30 bg-emerald-500/10" : "border-amber-500/35 bg-amber-500/10")}>
    <p className="font-semibold">{correct ? "¡Correcto!" : "Todavía por reforzar"}</p>
    <p className="mt-1">{text}</p>
  </div>;
}

function SkillRun({skill,run,today,onChange,onBack,onNext}:{skill:LearningSkill;run:LearningRun;today:string;
  onChange:(r:LearningRun)=>void;onBack:()=>void;onNext?:()=>void}) {
  const [showDiagnosis,setShowDiagnosis]=useState(false);
  const [wrong,setWrong]=useState<number|null>(null);
  const phase=phaseFor(run,today);
  const sourceRecall=skill.id.startsWith("apuntes-");
  const diagnosisCorrect=run.diagnosis!==null && run.diagnosis===skill.diagnosis.correctIndex;
  const reviewedCorrect=run.checked!==null && run.checked===skill.review.correctIndex;
  const code=run.diagnosis===null ? "" : encodeLearningReport({
    v:1,id:run.reportId,skillId:skill.id.slice(0,100),subject:skill.subject.slice(0,120),skillTitle:skill.title.slice(0,120),
    error:misconception(skill,run),before:diagnosisCorrect,after:run.checked===null?null:reviewedCorrect,
  });
  const heading=phase==="diagnosis"||showDiagnosis ? "Diagnóstico inicial" : phase==="practice" ? "Práctica con apoyo" :
    phase==="waiting" ? "Práctica terminada" : phase==="review" ? "Repaso sin pistas" : "Resultado del repaso";
  return <section className="space-y-4" aria-label={skill.title}>
    <Button variant="secondary" onClick={onBack}><ArrowLeft aria-hidden className="size-4"/> Volver a mi mapa</Button>
    <Card>
      <CardHeader>
        <div className="flex flex-wrap gap-2"><Badge tone="accent">{skill.subject}</Badge>
          {sourceRecall && <Badge tone="neutral">Recuerdo del texto</Badge>}</div>
        <CardTitle className="text-xl">{skill.title}</CardTitle>
        <CardDescription>{skill.objective}</CardDescription>
      </CardHeader>
      <h2 className="mb-3 text-base font-semibold">{heading}</h2>
      {phase==="diagnosis" && <QuestionChoices key={skill.diagnosis.id} question={skill.diagnosis} onAnswer={i=>{
        onChange(applyAnswer(run,skill,i,today));setShowDiagnosis(true);
      }}/>}
      {showDiagnosis && run.diagnosis!==null && <div className="space-y-3">
        <Feedback correct={diagnosisCorrect} text={misconception(skill,run) ?? skill.diagnosis.explanation}/>
        <Lens question={skill.diagnosis}/>
        <Button onClick={()=>setShowDiagnosis(false)}>Pasar a la práctica <ArrowRight className="size-4" aria-hidden/></Button>
      </div>}
      {!showDiagnosis && phase==="practice" && <div className="space-y-3">
        {!run.passedPractice && <>
          <QuestionChoices key={skill.practice.id} question={skill.practice} onAnswer={i=>{
            onChange(applyAnswer(run,skill,i,today));setWrong(i===skill.practice.correctIndex?null:i);
          }}/>
          {run.attempts>0 && <div role="status" className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-sm">
            <p className="font-semibold">Pista para volver a intentar</p>
            {wrong!==null && skill.practice.distractorFeedback?.[wrong] && <p>{skill.practice.distractorFeedback[wrong]}</p>}
            <p>{skill.practice.hint}</p>
            {skill.practice.source && <p className="mt-1">Busca esa idea en la página {skill.practice.source.page} del PDF.</p>}
          </div>}
        </>}
        {run.passedPractice && <>
          <Feedback correct text={skill.practice.explanation}/>
          <Lens question={skill.practice}/>
          <Button onClick={()=>onChange(lockForReview(run,today))}>Programar mi repaso</Button>
        </>}
      </div>}
      {phase==="waiting" && run.due && <>
        <p>Vuelve el <strong>{showDate(run.due)}</strong>. Tendrás una pregunta distinta y sin pistas.</p>
        <p className="mt-2 text-sm text-slate-400">Completar la práctica todavía no cuenta como demostrar lo aprendido.</p>
      </>}
      {phase==="review" && <>
        <p className="mb-4 text-sm text-slate-400">Responde sin consultar los apuntes. Queda registrado el primer intento.</p>
        <QuestionChoices key={skill.review.id} question={skill.review} onAnswer={i=>onChange(applyAnswer(run,skill,i,today))}/>
      </>}
      {phase==="checked" && <div className="space-y-3">
        <Feedback correct={reviewedCorrect} text={skill.review.explanation}/>
        <Lens question={skill.review}/>
        {!reviewedCorrect && <p className="rounded-xl bg-white/5 p-3 text-sm">{skill.miniLesson} Para comprobar de nuevo, usa otro ejercicio, no la misma respuesta.</p>}
        <Button variant="secondary" onClick={onNext??onBack}>{onNext?"Siguiente repaso":"Volver a mi mapa"} <ArrowRight className="size-4" aria-hidden/></Button>
      </div>}
    </Card>
    {(phase==="waiting" || phase==="checked") && <ResultBox key={code} code={code}/>}
  </section>;
}

function MapCard({skill,run,today,onOpen}:{skill:LearningSkill;run:LearningRun|undefined;today:string;onOpen:()=>void}) {
  const phase=run?phaseFor(run,today):"new";
  const verified=run?.checked===skill.review.correctIndex;
  const status=phase==="new"?"Sin evaluar":phase==="practice"?"Por practicar":phase==="diagnosis"?"Diagnóstico":
    phase==="waiting"?"Repaso programado":phase==="review"?"Repaso listo":verified?"Acertado sin pistas":"Por reforzar";
  const cta=phase==="new"||phase==="diagnosis"?"Empezar diagnóstico":phase==="practice"?"Seguir practicando":
    phase==="review"?"Hacer repaso":"Ver detalle";
  return <Card className="flex min-w-0 flex-col gap-3">
    <div className="flex flex-wrap gap-2"><Badge tone="neutral">{skill.subject}</Badge>
      <Badge tone={verified?"success":phase==="review"?"accent":"neutral"}>{status}</Badge></div>
    <CardTitle className="break-words">{skill.title}</CardTitle>
    <CardDescription className="flex-1 break-words">{skill.objective}</CardDescription>
    {phase==="waiting"&&run?.due&&<p className="text-sm">Disponible el {showDate(run.due)}</p>}
    {skill.id.startsWith("apuntes-")&&<p className="text-xs text-slate-400">Evalúa recuerdo del texto, no dominio de la materia.</p>}
    <Button variant="secondary" className="w-fit" onClick={onOpen} aria-label={cta+": "+skill.title}>{cta}</Button>
  </Card>;
}

function AssignedActivity({tickets,skills,runs,onAdd,onUpdate}:{tickets:TicketRun[];skills:readonly LearningSkill[];
  runs:Workspace["runs"];onAdd:(next:TicketRun)=>void;onUpdate:(next:TicketRun)=>void}) {
  const [input,setInput]=useState("");
  const [selected,setSelected]=useState<string|null>(null);
  const [message,setMessage]=useState("");
  const ticket=tickets.find(t=>t.assignment.id===selected);
  const assignment=ticket?.assignment;
  const after=ticket&&ticket.answer!==null?ticket.answer===ticket.assignment.correctIndex:null;
  const code=ticket && after!==null ? encodeLearningReport({
    v:1,id:ticket.reportId,skillId:ticket.assignment.skillId,skillTitle:ticket.assignment.skillTitle,
    subject:ticket.assignment.subject,assignmentId:ticket.assignment.id,error:ticket.error,before:ticket.before,after,
  }):"";
  return <div className="space-y-4">
    <Card>
      <CardHeader><CardTitle>Abrir actividad del docente</CardTitle>
        <CardDescription>Pega el código que te entregó tu docente. Es una práctica breve, no una nota certificada.</CardDescription></CardHeader>
      <form className="space-y-3" onSubmit={event=>{
        event.preventDefault();setMessage("");
        const a=decodeLearningAssignment(input.trim());
        if(!a){setMessage("No pude leer el código. Copia el código completo que te entregó tu docente.");return;}
        const existing=tickets.find(t=>t.assignment.id===a.id);
        if(existing){
          if(JSON.stringify(existing.assignment)!==JSON.stringify(a)){setMessage("Ya existe otra versión con este identificador. Pide al docente un código nuevo.");return;}
          setSelected(a.id);return;
        }
        if(tickets.length>=30){setMessage("Este navegador ya guarda 30 actividades.");return;}
        const s=skills.find(s=>s.id===a.skillId&&s.subject===a.subject&&s.title===a.skillTitle);
        const r=s&&Object.hasOwn(runs,s.id)?runs[s.id]:null;
        const before=s&&r&&r.diagnosis!==null?r.diagnosis===s.diagnosis.correctIndex:null;
        onAdd({assignment:a,reportId:crypto.randomUUID(),before,error:s&&r?misconception(s,r):null,answer:null});
        setInput("");setSelected(a.id);
      }}>
        <label className="block text-sm font-semibold" htmlFor="learning-ticket">Código de actividad</label>
        <textarea className={fieldClass} id="learning-ticket" rows={3} value={input} maxLength={MAX_LEARNING_ASSIGNMENT_LENGTH}
          onChange={e=>setInput(e.target.value)} required/>
        <Button type="submit">Abrir actividad</Button>
        {message&&<p role="alert" className="text-sm">{message}</p>}
      </form>
    </Card>
    {tickets.length>0 && <section aria-label="Actividades guardadas" className="flex flex-wrap gap-2">{tickets.map(t=>
      <Button key={t.assignment.id} variant="secondary" aria-pressed={selected===t.assignment.id}
        onClick={()=>setSelected(t.assignment.id)}>{t.assignment.title}</Button>)}</section>}
    {ticket&&assignment&&<Card className="space-y-4">
      <CardHeader><Badge className="w-fit" tone="accent">{assignment.subject}</Badge><CardTitle>{assignment.title}</CardTitle>
        <CardDescription className="whitespace-pre-wrap break-words">{assignment.instructions}</CardDescription></CardHeader>
      {after===null?<QuestionChoices key={assignment.id} question={assignment} onAnswer={answer=>onUpdate({...ticket,answer})}/>:
        <>
          <Feedback text={assignment.explanation} correct={after}/>
          <p className="text-sm text-slate-400">{ticket.before===null?"No había diagnóstico comparable para este tema; se comparte solo este intento.":
            "El código contiene el diagnóstico previo de ese tema y el resultado de esta actividad."}</p>
          <ResultBox key={code} code={code}/>
        </>}
    </Card>}
  </div>;
}

type Draft = {subject:string;title:string;objective:string;miniLesson:string; items:{prompt:string;a:string;b:string;c:string;correct:string;hint:string;explanation:string}[]};
const draft = ():Draft => ({subject:"",title:"",objective:"",miniLesson:"",items:Array.from({length:3},()=>({prompt:"",a:"",b:"",c:"",correct:"",hint:"",explanation:""}))});

function ManualSkill({onAdd}:{onAdd:(skill:LearningSkill)=>boolean}) {
  const [form,setForm]=useState(draft);
  const [error,setError]=useState("");
  const prefix=useId();
  return <details className="rounded-2xl border border-white/15 bg-white/5 p-4">
    <summary className="cursor-pointer font-semibold">Crear una habilidad manualmente</summary>
    <p className="my-3 text-sm text-slate-400">Usa cualquier materia. Para medir una habilidad, redacta tres ejercicios diferentes y revisa las soluciones antes de guardarlos. Solo queda en este navegador.</p>
    <form className="space-y-4" onSubmit={e=>{
      e.preventDefault();
      const key="manual-"+crypto.randomUUID();
      const [diagnosis,practice,review]=form.items.map((item,i)=>({
        id:key+":"+i,prompt:item.prompt,choices:[item.a,item.b,item.c],correctIndex:item.correct===""?-1:Number(item.correct),
        hint:item.hint,explanation:item.explanation,
      }));
      const result=learningSkillSchema.safeParse({id:key,subject:form.subject,title:form.title,objective:form.objective,miniLesson:form.miniLesson,diagnosis,practice,review});
      if(!result.success){setError("Revisa los tres ejercicios: deben ser diferentes, tener opciones distintas y una solución válida.");return;}
      if(onAdd(result.data)){setForm(draft());setError("");}
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        {([["subject","Materia"],["title","Nombre de la habilidad"],["objective","Qué se quiere aprender"],["miniLesson","Explicación breve de apoyo"]] as const).map(([k,label])=>
          <label className="space-y-1 text-sm font-semibold" key={k}>{label}<input className={fieldClass}
            required minLength={k==="objective"||k==="miniLesson"?5:1} maxLength={k==="subject"||k==="title"?120:500}
            value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}
      </div>
      {form.items.map((q,i)=><fieldset key={i} className="grid gap-3 rounded-xl border border-white/15 p-3 sm:grid-cols-2">
        <legend className="px-1 text-sm font-semibold">{["Diagnóstico","Práctica","Repaso sin pistas"][i]}</legend>
        {([["prompt","Enunciado"],["a","Opción A"],["b","Opción B"],["c","Opción C"],["hint","Pista (no se muestra en el repaso)"],["explanation","Explicación de la solución"]] as const).map(([k,label])=>
          <label className="space-y-1 text-sm" key={k}>{label}<input className={fieldClass} required maxLength={300} value={q[k]}
            onChange={e=>setForm({...form,items:form.items.map((item,j)=>i===j?{...item,[k]:e.target.value}:item)})}/></label>)}
        <div><label className="text-sm" htmlFor={prefix+"-"+i}>Respuesta correcta</label>
          <select className={fieldClass} required id={prefix+"-"+i} value={q.correct}
            onChange={e=>setForm({...form,items:form.items.map((item,j)=>i===j?{...item,correct:e.target.value}:item)})}>
            <option value="">Elige una</option><option value="0">A</option><option value="1">B</option><option value="2">C</option>
          </select></div>
      </fieldset>)}
      <Button type="submit">Añadir habilidad a mi mapa</Button>
      {error&&<p role="alert" className="text-sm">{error}</p>}
    </form>
  </details>;
}

function LearningWorkspace({scope,demo,defaultSubject,initialView}:{scope:string;demo:boolean;defaultSubject?:string;initialView:View}) {
  const [value,setValue]=useState(()=>readWorkspace(scope));
  const [view,setView]=useState<View>(initialView);
  const [active,setActive]=useState<string|null>(null);
  const [filter,setFilter]=useState("");
  const [today,setToday]=useState(localISODate);
  const [notice,setNotice]=useState("");
  const [saveError,setSaveError]=useState(false);
  const [mixing,setMixing]=useState(false);
  const filterId=useId();

  useEffect(()=>{
    const sync=()=>setToday(localISODate());
    window.addEventListener("focus",sync);
    const check=setInterval(sync,60_000);
    return ()=>{window.removeEventListener("focus",sync);clearInterval(check);};
  },[]);

  const all=[...value.skills,...LEARNING_CATALOG];
  const focus=all.find(s=>s.id===active);
  const subjects=[...new Set(all.map(s=>s.subject))].sort((a,b)=>a.localeCompare(b,"es"));
  const due=selectDue(all,value.runs,today);

  function persist(next:Workspace){
    setValue(next);
    setSaveError(!writeWorkspace(scope,next));
  }
  function add(skill:LearningSkill){
    const parsed=learningSkillSchema.safeParse(skill);
    if(!parsed.success){setNotice("No pude añadir la habilidad. Revisa que las tres preguntas sean distintas y estén completas.");return false;}
    if(all.some(s=>s.id===skill.id)) {setNotice("Esa habilidad ya está en tu mapa.");return false;}
    if(value.skills.length>=CUSTOM_SKILL_LIMIT){setNotice("Este navegador ya guarda 24 habilidades personalizadas.");return false;}
    persist({...value,skills:[parsed.data,...value.skills]});setFilter("");setActive(null);setView("map");
    setNotice("Habilidad añadida: "+skill.title+".");
    return true;
  }
  function openSkill(skill:LearningSkill){
    if(!Object.hasOwn(value.runs,skill.id))persist({...value,runs:{...value.runs,[skill.id]:newRun(crypto.randomUUID())}});
    setActive(skill.id);
  }
  function back(){setActive(null);setMixing(false);}
  function nextReview(){
    const next=due[0];
    if(next) openSkill(next); else back();
  }
  return <div className="mx-auto max-w-6xl space-y-5">
    <PageHeader eyebrow="Kampus · Aprendizaje" title="Mi mapa de aprendizaje"
      description="Practica cualquier materia y comprueba qué puedes resolver sin pistas."/>
    <nav aria-label="Formas de aprender" className="flex flex-wrap gap-2">
      {tabs.map(({id,label,Icon})=><Button key={id} aria-pressed={view===id} variant={view===id?"primary":"secondary"}
        onClick={()=>{setView(id);setNotice("");back();}}><Icon className="size-4" aria-hidden/>{label}</Button>)}
    </nav>
    {notice&&<p role="status" className="rounded-xl border border-white/15 p-3 text-sm">{notice}</p>}
    {saveError&&<p role="alert" className="text-sm">Este navegador no permitió guardar el avance. Si cierras la página, podrías perderlo.</p>}
    {view==="sources"&&<><SourcePractice onAddSkill={add} defaultSubject={defaultSubject}/><ManualSkill onAdd={add}/></>}
    {view==="assigned"&&<AssignedActivity skills={all} tickets={value.tickets} runs={value.runs}
      onAdd={ticket=>persist({...value,tickets:[ticket,...value.tickets]})}
      onUpdate={ticket=>persist({...value,tickets:value.tickets.map(t=>t.assignment.id===ticket.assignment.id?ticket:t)})}/>}
    {view==="map"&&focus&&value.runs[focus.id]&&<SkillRun key={focus.id} skill={focus} run={value.runs[focus.id]} today={today}
      onBack={back} onChange={run=>persist({...value,runs:{...value.runs,[focus.id]:run}})}
      onNext={mixing&&due.length>0?nextReview:undefined}/>}
    {view==="map"&&!focus&&<>
      <Card className="flex flex-wrap items-center justify-between gap-4 border-violet-400/35">
        <div><h2 className="font-semibold">Prepárate para estudiar</h2>
          <p className="mt-1 text-sm text-slate-400">Elige cualquier tema y refuerza las bases antes de empezar.</p></div>
        <Link href={PREPARATION_PATH} className={buttonClasses({variant:"secondary"})}>Abrir propedéutico</Link>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-4 border-violet-400/35">
        <div><h2 className="flex items-center gap-2 font-semibold"><CalendarDays aria-hidden className="size-5"/> Repaso mezclado</h2>
          <p className="mt-1 max-w-prose text-sm text-slate-400">{due.length
            ? due.length+" temas listos. Alternamos materias disponibles para que elijas cómo resolver cada problema."
            : "Cuando tengas prácticas que cumplan siete días, aparecerán aquí. Un acierto en el repaso es evidencia de ese ejercicio, no una nota final."}</p>
        </div>
        {due.length>0&&<Button onClick={()=>{setMixing(true);openSkill(due[0]);}}>Empezar repaso mezclado</Button>}
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-semibold">Habilidades por materia</h2>
          <p className="text-sm text-slate-400">Incluye ejercicios de ejemplo. Puedes añadir cualquier materia.</p></div>
        <div className="min-w-52"><label className="text-sm font-semibold" htmlFor={filterId}>Filtrar por materia</label>
          <select id={filterId} className={fieldClass} value={filter} onChange={e=>setFilter(e.target.value)}>
            <option value="">Todas las materias</option>{subjects.map(s=><option key={s}>{s}</option>)}
          </select></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {all.filter(skill=>!filter||skill.subject===filter).map(skill=><MapCard key={skill.id} skill={skill} today={today}
          run={Object.hasOwn(value.runs,skill.id)?value.runs[skill.id]:undefined}
          onOpen={()=>{setMixing(false);openSkill(skill);}}/>)}
      </div>
    </>}
    <p className="text-xs text-slate-400">El avance queda en este navegador. No sincroniza con otros equipos ni sustituye una evaluación docente.</p>
    {demo&&<Link className={buttonClasses({variant:"secondary"})} href={LEARNING_TEACHER_PATH}>Ver la demo del panel docente <ArrowRight className="size-4" aria-hidden/></Link>}
  </div>;
}

export function LearningStudent({startWithNotes=false,defaultSubject}:{startWithNotes?:boolean;defaultSubject?:string}){
  const {authReady,hydrated,authUserId,profile}=useKampus();
  if(!authReady||!hydrated) return <p role="status">Cargando tu mapa de aprendizaje…</p>;
  const demo=!authUserId&&isDemoBrowser();
  if(!demo&&profile.role!=="student"&&profile.role!=="learner"){
    return <Link href={LEARNING_TEACHER_PATH} className={buttonClasses()}>Ir al panel docente</Link>;
  }
  if(!demo&&!authUserId)return <Link href="/demo" className={buttonClasses()}>Abrir la demo de Kampus</Link>;
  const scope=demo?"demo":"student:"+authUserId;
  return <LearningWorkspace key={scope} scope={scope} demo={demo} initialView={startWithNotes?"sources":"map"} defaultSubject={defaultSubject}/>;
}
