"use client";

import { useSearchParams } from "next/navigation";

import { CramMode } from "@/components/cram/cram-mode";

/** A different exam route starts or resumes the matching plan. */
export function CramModeGate() {
  const search = useSearchParams();
  return <CramMode key={search.toString()} />;
}
