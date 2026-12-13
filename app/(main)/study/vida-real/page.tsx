import type { Metadata } from "next";
import { VidaRealStudent } from "@/components/vida-real/student-pilot";

export const metadata: Metadata = { title: "Kampus en la vida real" };

export default function VidaRealPage() {
  return <VidaRealStudent />;
}
