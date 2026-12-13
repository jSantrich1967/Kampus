"use client";

import Link from "next/link";
import { ArrowRight, Calculator } from "lucide-react";
import { useEffect, useState } from "react";
import { useKampus } from "@/components/kampus/kampus-provider";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { calendarDaysLeft, localISODate } from "@/lib/cram/schedule";
import { isDemoBrowser } from "@/lib/demo/demo-session";
import { LIFE_PILOT_PATH, LIFE_PILOT_TEACHER_PATH, readLifeRun } from "@/lib/vida-real/percentages";

export function VidaRealEntry({ teacher = false }: { teacher?: boolean }) {
  const { authUserId, authReady } = useKampus();
  const [isDue, setIsDue] = useState(false);

  useEffect(() => {
    if (!authReady || teacher) return;
    function refresh() {
      const owner = authUserId ? "student:" + authUserId : isDemoBrowser() ? "demo" : "guest";
      const run = readLifeRun(owner);
      const days = run?.due ? calendarDaysLeft(localISODate(), run.due) : null;
      setIsDue(run?.stage === "retention" || (run?.stage === "wait" && days !== null && days <= 0));
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [authReady, authUserId, teacher]);

  return (
    <Card className="border-violet-400/25 bg-violet-500/5 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-200">
          <Calculator className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-52">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">{teacher ? "Piloto docente: porcentajes" : "Kampus en la vida real"}</h2>
            <Badge tone={isDue ? "success" : "accent"}>{isDue ? "Repaso listo" : "Piloto"}</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {teacher ? "Mira qué confunde al grupo sin recopilar nombres." :
              isDue ? "Comprueba si recuerdas lo aprendido. Tres problemas nuevos y sin pistas." :
                "Porcentajes y descuentos: detecta el error y practica con precios cotidianos."}
          </p>
        </div>
        <Link href={teacher ? LIFE_PILOT_TEACHER_PATH : LIFE_PILOT_PATH} className={buttonClasses({ variant: "secondary", size: "sm" })}>
          {teacher ? "Abrir panel del piloto" : isDue ? "Hacer mi repaso de porcentajes" : "Probar el reto de porcentajes"} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </Card>
  );
}
