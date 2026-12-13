import type { Metadata } from "next";
import { LearningStudent } from "@/components/learning/student-workspace";

export const metadata: Metadata = { title: "Mi mapa de aprendizaje" };
export default async function LearningPage({searchParams}:{searchParams:Promise<{vista?:string|string[]; materia?:string|string[]}>}) {
  const q=await searchParams;
  const subject=typeof q.materia==="string"?q.materia.trim().slice(0,120):undefined;
  return <LearningStudent key={String(q.vista)+":"+(subject??"")} startWithNotes={q.vista==="apuntes"} defaultSubject={subject}/>;
}
