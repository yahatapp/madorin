"use client";

import React from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCw,
  Trash2,
} from "lucide-react";
import { BottomSheet, BottomSheetContent } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { StepperField } from "@/components/ui/stepper-field";
import { getPresetById } from "@/config/presets";
import { formatJo } from "@/lib/floor-plan-geometry";
import type { PlacedElement } from "@/types/floor-plan";

export interface EditElementSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  element: PlacedElement | null;
  gridModuleMm: 455 | 500;
  onUpdate: (next: PlacedElement) => void;
  onDelete: (elementId: string) => void;
}

export function EditElementSheet({
  open,
  onOpenChange,
  element,
  gridModuleMm,
  onUpdate,
  onDelete,
}: EditElementSheetProps) {
  if (!element) {
    return null;
  }

  const preset = getPresetById(element.presetId);
  const moveStep = element.floor === "lot" ? 200 : gridModuleMm;
  const sizeStep = element.floor === "lot" ? 100 : gridModuleMm;
  const minW = preset?.minWidthMm ?? 455;
  const maxW = preset?.maxWidthMm ?? 10000;
  const minD = preset?.minDepthMm ?? 455;
  const maxD = preset?.maxDepthMm ?? 10000;
  const jo = formatJo(element.widthMm, element.depthMm);

  const nudge = (dx: number, dy: number) => {
    onUpdate({
      ...element,
      xMm: element.xMm + dx,
      yMm: element.yMm + dy,
    });
  };

  const rotate90 = () => {
    const nextRot = ((element.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270;
    onUpdate({
      ...element,
      widthMm: element.depthMm,
      depthMm: element.widthMm,
      rotationDeg: nextRot,
    });
  };

  const updateParam = (key: string, value: number | string | boolean) => {
    onUpdate({
      ...element,
      params: {
        ...element.params,
        [key]: value,
      },
    });
  };

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent
        title={element.label}
        description={
          element.floor === "lot"
            ? `敷地配置・${(element.widthMm / 1000).toFixed(2)}m × ${(element.depthMm / 1000).toFixed(2)}m`
            : `${element.floor}F・${jo}帖（${(element.widthMm / 1000).toFixed(2)}m × ${(element.depthMm / 1000).toFixed(2)}m）${preset?.syncAcrossFloors ? "・1/2F連動" : ""}`
        }
      >
        <div className="space-y-4">
          {/* Label edit */}
          <div className="space-y-1">
            <label
              htmlFor="el-label-input"
              className="text-xs font-medium text-foreground/85"
            >
              表示名
            </label>
            <input
              id="el-label-input"
              type="text"
              value={element.label}
              maxLength={40}
              onChange={(e) => onUpdate({ ...element, label: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm focus:border-primary focus:outline-none"
            />
          </div>

          {/* D-pad nudge & Rotate */}
          <div className="rounded-2xl border border-outline-variant/50 bg-surface-container p-3">
            <div className="mb-2 flex items-center justify-between text-[11px] text-foreground/75">
              <span>位置微調整（{moveStep}mm 単位）</span>
              <span className="tabular-nums">
                X:{element.xMm} / Y:{element.yMm}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="grid grid-cols-3 gap-1.5">
                <div />
                <Button
                  type="button"
                  variant="outlined"
                  size="icon"
                  aria-label="上に移動"
                  onClick={() => nudge(0, -moveStep)}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <div />
                <Button
                  type="button"
                  variant="outlined"
                  size="icon"
                  aria-label="左に移動"
                  onClick={() => nudge(-moveStep, 0)}
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outlined"
                  size="icon"
                  aria-label="下に移動"
                  onClick={() => nudge(0, moveStep)}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outlined"
                  size="icon"
                  aria-label="右に移動"
                  onClick={() => nudge(moveStep, 0)}
                >
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
              <Button
                type="button"
                variant="tonal"
                size="default"
                onClick={rotate90}
                className="shrink-0"
              >
                <RotateCw className="h-4 w-4" />
                90°回転
              </Button>
            </div>
          </div>

          {/* Width / Depth steppers */}
          <StepperField
            label="幅 (W)"
            value={element.widthMm}
            min={Math.min(minW, element.widthMm)}
            max={Math.max(maxW, element.widthMm)}
            step={sizeStep}
            unit="mm"
            subLabel={`${(element.widthMm / 1000).toFixed(2)}m`}
            onChange={(next) => onUpdate({ ...element, widthMm: next })}
          />
          <StepperField
            label="奥行 (D)"
            value={element.depthMm}
            min={Math.min(minD, element.depthMm)}
            max={Math.max(maxD, element.depthMm)}
            step={sizeStep}
            unit="mm"
            subLabel={`${(element.depthMm / 1000).toFixed(2)}m`}
            onChange={(next) => onUpdate({ ...element, depthMm: next })}
          />

          {/* Dynamic Preset Parameters */}
          {preset && preset.parameters.length > 0 ? (
            <div className="space-y-3 border-t border-outline-variant/40 pt-3">
              <h3 className="text-xs font-bold text-foreground/85">詳細パラメータ</h3>
              {preset.parameters.map((spec) => {
                const rawVal = element.params[spec.key] ?? spec.defaultValue;
                if (spec.type === "number") {
                  return (
                    <StepperField
                      key={spec.key}
                      label={spec.label}
                      value={Number(rawVal)}
                      min={spec.min}
                      max={spec.max}
                      step={spec.step}
                      unit={spec.unit}
                      onChange={(next) => updateParam(spec.key, next)}
                    />
                  );
                }
                if (spec.type === "select") {
                  return (
                    <div key={spec.key} className="space-y-1.5">
                      <span className="text-xs font-medium text-foreground/85">
                        {spec.label}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {spec.options.map((opt) => {
                          const active = String(rawVal) === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => updateParam(spec.key, opt.value)}
                              className={`min-h-11 rounded-full border px-3 text-xs font-medium transition-colors cursor-pointer ${
                                active
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-outline-variant bg-surface-container-lowest text-foreground/85 hover:bg-surface-container-high"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                }
                return (
                  <label
                    key={spec.key}
                    className="flex min-h-11 items-center justify-between gap-2 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest px-3.5 py-2 cursor-pointer"
                  >
                    <span className="text-xs font-medium">{spec.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(rawVal)}
                      onChange={(e) => updateParam(spec.key, e.target.checked)}
                      className="h-5 w-5 accent-primary"
                    />
                  </label>
                );
              })}
            </div>
          ) : null}

          <div className="border-t border-outline-variant/40 pt-3">
            <Button
              type="button"
              variant="outlined"
              className="w-full border-error text-error hover:bg-error-container/40"
              onClick={() => {
                onDelete(element.id);
                onOpenChange(false);
              }}
            >
              <Trash2 className="h-4 w-4" />
              {preset?.syncAcrossFloors
                ? "この連動要素（1F・2F）を削除"
                : "この要素を削除"}
            </Button>
          </div>
        </div>
      </BottomSheetContent>
    </BottomSheet>
  );
}
