import type { Metadata } from "next";
import { TeacherActionPanel } from "@/components/learning/teacher-action-panel";

export const metadata: Metadata = { title: "Intervenciones de aprendizaje" };

export default function TeacherLearningPage() {
  return <TeacherActionPanel />;
}
