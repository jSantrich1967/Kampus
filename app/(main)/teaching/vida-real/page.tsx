import type { Metadata } from "next";
import { VidaRealTeacher } from "@/components/vida-real/teacher-pilot";

export const metadata: Metadata = { title: "Panel del piloto de porcentajes" };

export default function VidaRealTeacherPage() {
  return <VidaRealTeacher />;
}
