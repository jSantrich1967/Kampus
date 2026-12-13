import Link from "next/link";
import { ArrowRight, GraduationCap, ListChecks } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LEARNING_PATH, LEARNING_TEACHER_PATH } from "@/lib/learning/progress";

export function LearningEntry({teacher=false}:{teacher?:boolean}) {
  const Icon=teacher?GraduationCap:ListChecks;
  return <Card className="border-indigo-400/30 bg-indigo-500/5 px-4 py-3 sm:px-5">
    <div className="flex flex-wrap items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-500/15 text-indigo-200">
        <Icon aria-hidden className="size-5"/>
      </span>
      <div className="min-w-0 flex-1 basis-52">
        <h2 className="text-sm font-semibold">{teacher?"Enseña según lo que tu grupo necesita":"Aprende y comprueba en cualquier materia"}</h2>
        <p className="mt-1 text-xs text-slate-400">{teacher
          ?"Mira errores frecuentes y prepara una actividad breve de seguimiento."
          :"Tu mapa reúne prácticas, apuntes y repasos sin pistas."}</p>
      </div>
      <Link href={teacher?LEARNING_TEACHER_PATH:LEARNING_PATH} className={buttonClasses({variant:"secondary",size:"sm"})}>
        {teacher?"Abrir panel de aprendizaje":"Abrir mi mapa de aprendizaje"}<ArrowRight aria-hidden className="size-4"/>
      </Link>
    </div>
  </Card>;
}
