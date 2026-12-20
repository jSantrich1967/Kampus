import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { JoinCourse } from "@/components/study/join-course";
import { buttonClasses } from "@/components/ui/button";
import { PREPARATION_PATH } from "@/lib/learning/preparation";

export const metadata: Metadata = { title: "Mis cursos" };

export default function MyCoursesPage() {
  return (
    <div className="space-y-4">
      <Link href={PREPARATION_PATH} className={buttonClasses({ variant: "secondary" })}>Prepárate para estudiar</Link>
      <Suspense fallback={<div className="text-sm text-slate-400">Cargando…</div>}>
        <JoinCourse />
      </Suspense>
    </div>
  );
}
