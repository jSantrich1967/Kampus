"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

import { cn } from "@/lib/cn";
import {
  currentKampusTheme,
  DEFAULT_KAMPUS_THEME,
  setKampusTheme,
  subscribeKampusTheme,
  type KampusTheme,
} from "@/lib/appearance/theme";

const CHOICES = [
  { value: "light", label: "Clara", name: "Vista clara", Icon: Sun },
  { value: "dark", label: "Oscura", name: "Vista oscura", Icon: Moon },
] as const;

function serverTheme(): KampusTheme {
  return DEFAULT_KAMPUS_THEME;
}

export function ThemeSwitch({ compact = false, className }: { compact?: boolean; className?: string }) {
  const theme = useSyncExternalStore(subscribeKampusTheme, currentKampusTheme, serverTheme);
  return (
    <div role="group" aria-label="Apariencia" className={cn("kampus-theme-switch", className)}>
      {CHOICES.map(({ value, label, name, Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          aria-label={name}
          title={name}
          data-theme-choice={value}
          onClick={() => setKampusTheme(value)}
          className={cn("kampus-theme-choice", compact && "kampus-theme-choice-compact")}
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden />
          {compact ? null : <span>{label}</span>}
        </button>
      ))}
    </div>
  );
}
