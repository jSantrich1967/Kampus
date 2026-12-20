import type { Metadata } from "next";
import { PreparationWorkspace } from "@/components/learning/preparation-workspace";

export const metadata: Metadata = { title: "Prepárate para estudiar" };

export default function PreparationPage() {
  return <PreparationWorkspace />;
}
