"use client";

import React from "react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface StepperFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  subLabel?: string;
  onChange: (next: number) => void;
  presets?: ReadonlyArray<{ label: string; value: number }>;
  className?: string;
}

export function StepperField({
  label,
  value,
  min,
  max,
  step,
  unit = "",
  subLabel,
  onChange,
  presets,
  className,
}: StepperFieldProps) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-foreground/85">{label}</span>
        {subLabel ? (
          <span className="text-[11px] text-foreground/60">{subLabel}</span>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-1">
        <Button
          type="button"
          variant="tonal"
          size="icon"
          aria-label={`${label}を減らす`}
          disabled={value <= min}
          onClick={() => onChange(clamp(value - step))}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1 text-center">
          <span className="text-sm font-bold tabular-nums">
            {value}
            {unit}
          </span>
        </div>
        <Button
          type="button"
          variant="tonal"
          size="icon"
          aria-label={`${label}を増やす`}
          disabled={value >= max}
          onClick={() => onChange(clamp(value + step))}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {presets && presets.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const active = preset.value === value;
            return (
              <button
                key={`${preset.label}-${preset.value}`}
                type="button"
                onClick={() => onChange(clamp(preset.value))}
                className={cn(
                  "min-h-11 min-w-11 rounded-full border px-2.5 text-[11px] font-medium transition-colors cursor-pointer",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-outline-variant bg-surface-container text-foreground/80 hover:bg-surface-container-high",
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
