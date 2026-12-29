"use client";

import React from "react";
import { Trash2 } from "lucide-react";
import { BottomSheet, BottomSheetContent } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { StepperField } from "@/components/ui/stepper-field";
import { WINDOW_PRESETS } from "@/config/presets";
import type {
  BuildingFloorConfig,
  CardinalDirection,
  PlacedWindow,
} from "@/types/floor-plan";

export interface EditWindowSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  windowItem: PlacedWindow | null;
  floorConfig: BuildingFloorConfig;
  onUpdate: (next: PlacedWindow) => void;
  onDelete: (windowId: string) => void;
}

const WALL_LABELS: ReadonlyArray<{ value: CardinalDirection; label: string }> = [
  { value: "N", label: "北壁" },
  { value: "E", label: "東壁" },
  { value: "S", label: "南壁" },
  { value: "W", label: "西壁" },
];

export function EditWindowSheet({
  open,
  onOpenChange,
  windowItem,
  floorConfig,
  onUpdate,
  onDelete,
}: EditWindowSheetProps) {
  if (!windowItem) return null;

  const isHorizontal = windowItem.wallSide === "N" || windowItem.wallSide === "S";
  const maxSpan = isHorizontal
    ? floorConfig.boundingWidthMm
    : floorConfig.boundingDepthMm;
  const maxOffset = Math.max(0, maxSpan - windowItem.widthMm);
  const spec =
    WINDOW_PRESETS.find((w) => w.type === windowItem.windowType) ??
    WINDOW_PRESETS[0];

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent
        title={`窓の編集（${windowItem.floor}F）`}
        description="太陽の位置と窓の位置・種別から、室内へ差し込む光を計算します"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground/85">外壁の方角</span>
            <div className="grid grid-cols-4 gap-1.5">
              {WALL_LABELS.map((opt) => {
                const active = windowItem.wallSide === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onUpdate({
                        ...windowItem,
                        wallSide: opt.value,
                        offsetAlongWallMm: Math.min(
                          windowItem.offsetAlongWallMm,
                          Math.max(
                            0,
                            (opt.value === "N" || opt.value === "S"
                              ? floorConfig.boundingWidthMm
                              : floorConfig.boundingDepthMm) - windowItem.widthMm,
                          ),
                        ),
                      })
                    }
                    className={`min-h-11 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-outline-variant bg-surface-container-lowest text-foreground/80 hover:bg-surface-container-high"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground/85">窓種別</span>
            <div className="grid grid-cols-3 gap-1.5">
              {WINDOW_PRESETS.map((wp) => {
                const active = windowItem.windowType === wp.type;
                return (
                  <button
                    key={wp.type}
                    type="button"
                    onClick={() =>
                      onUpdate({
                        ...windowItem,
                        windowType: wp.type,
                        label: wp.shortLabel,
                      })
                    }
                    className={`min-h-11 rounded-2xl border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-outline-variant bg-surface-container-lowest text-foreground/80 hover:bg-surface-container-high"
                    }`}
                  >
                    {wp.shortLabel}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-foreground/65">
              下端高さ {spec.sillMm}mm / 上端高さ {spec.topMm}mm
            </p>
          </div>

          <StepperField
            label="開口幅"
            value={windowItem.widthMm}
            min={spec.minWidthMm}
            max={Math.min(maxSpan, spec.maxWidthMm)}
            step={150}
            unit="mm"
            subLabel={`${(windowItem.widthMm / 1000).toFixed(2)}m`}
            onChange={(next) =>
              onUpdate({
                ...windowItem,
                widthMm: next,
                offsetAlongWallMm: Math.min(
                  windowItem.offsetAlongWallMm,
                  Math.max(0, maxSpan - next),
                ),
              })
            }
          />

          <StepperField
            label={isHorizontal ? "左端からの位置" : "上端からの位置"}
            value={Math.min(windowItem.offsetAlongWallMm, maxOffset)}
            min={0}
            max={maxOffset}
            step={200}
            unit="mm"
            subLabel={`最大 ${maxOffset}mm`}
            onChange={(next) =>
              onUpdate({ ...windowItem, offsetAlongWallMm: next })
            }
          />

          <div className="border-t border-outline-variant/40 pt-3">
            <Button
              type="button"
              variant="outlined"
              className="w-full border-error text-error hover:bg-error-container/40"
              onClick={() => {
                onDelete(windowItem.id);
                onOpenChange(false);
              }}
            >
              <Trash2 className="h-4 w-4" />
              この窓を削除
            </Button>
          </div>
        </div>
      </BottomSheetContent>
    </BottomSheet>
  );
}
