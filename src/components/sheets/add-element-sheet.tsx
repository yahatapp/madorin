"use client";

import React from "react";
import { Plus, SunMedium } from "lucide-react";
import { BottomSheet, BottomSheetContent } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { ELEMENT_PRESETS, WINDOW_PRESETS } from "@/config/presets";
import type {
  FloorLevel,
  PlacementFloor,
  PresetDefinition,
  WindowType,
} from "@/types/floor-plan";

export interface AddElementSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeTab: "1" | "2" | "lot";
  onAddPreset: (preset: PresetDefinition, targetFloor: PlacementFloor) => void;
  onAddWindow: (windowType: WindowType, targetFloor: FloorLevel) => void;
}

const GROUPS: Array<{
  title: string;
  filter: (p: PresetDefinition) => boolean;
}> = [
  { title: "居室・廊下", filter: (p) => p.category === "room" },
  {
    title: "水回り・玄関",
    filter: (p) => p.category === "wet_area" || p.category === "entrance",
  },
  {
    title: "階段・収納",
    filter: (p) => p.category === "stairs" || p.category === "storage",
  },
  { title: "車両（敷地）", filter: (p) => p.category === "vehicle" },
];

export function AddElementSheet({
  open,
  onOpenChange,
  activeTab,
  onAddPreset,
  onAddWindow,
}: AddElementSheetProps) {
  const targetFloor: PlacementFloor =
    activeTab === "1" ? 1 : activeTab === "2" ? 2 : "lot";

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent
        title="要素を追加"
        description={
          activeTab === "lot"
            ? "敷地ビューでは車両スペースを追加できます"
            : `${activeTab}Fに部屋・設備・階段・窓を追加できます`
        }
      >
        <div className="space-y-4">
          {activeTab !== "lot" ? (
            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-foreground/80">
                <SunMedium className="h-3.5 w-3.5 text-amber-600" />
                窓（外壁配置・日当たり連動）
              </h3>
              <div className="grid grid-cols-1 gap-2">
                {WINDOW_PRESETS.map((win) => (
                  <Button
                    key={win.type}
                    type="button"
                    variant="tonal"
                    size="default"
                    className="h-auto justify-between rounded-2xl px-3.5 py-2.5 text-left"
                    onClick={() => {
                      onAddWindow(win.type, activeTab === "2" ? 2 : 1);
                      onOpenChange(false);
                    }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{win.name}</p>
                      <p className="text-[11px] font-normal opacity-75">
                        標準幅 {win.defaultWidthMm}mm / 下端 {win.sillMm}mm〜上端{" "}
                        {win.topMm}mm
                      </p>
                    </div>
                    <Plus className="h-4 w-4 shrink-0" />
                  </Button>
                ))}
              </div>
            </section>
          ) : null}

          {GROUPS.map((group) => {
            const items = ELEMENT_PRESETS.filter(
              (p) => group.filter(p) && p.allowedFloors.includes(targetFloor),
            );
            if (items.length === 0) return null;
            return (
              <section key={group.title} className="space-y-2">
                <h3 className="text-xs font-bold text-foreground/80">
                  {group.title}
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {items.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onAddPreset(preset, targetFloor);
                        onOpenChange(false);
                      }}
                      className="flex min-h-14 flex-col items-start justify-center rounded-2xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-left transition-colors hover:border-primary hover:bg-primary-container/25 cursor-pointer"
                    >
                      <span className="w-full truncate text-xs font-bold">
                        {preset.name}
                      </span>
                      <span className="mt-0.5 text-[10px] text-foreground/65">
                        {(preset.defaultWidthMm / 1000).toFixed(2)}×
                        {(preset.defaultDepthMm / 1000).toFixed(2)}m
                        {preset.syncAcrossFloors ? " ・1/2F連動" : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </BottomSheetContent>
    </BottomSheet>
  );
}
