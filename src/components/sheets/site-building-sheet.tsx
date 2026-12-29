"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { BottomSheet, BottomSheetContent } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { StepperField } from "@/components/ui/stepper-field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  generateBuildingBlocks,
  normalizeCustomBlocks,
} from "@/lib/floor-plan-geometry";
import { calculateRoadSetbackMm } from "@/lib/sunlight";
import type {
  BuildingBlockRect,
  BuildingFloorConfig,
  BuildingShapeType,
  CardinalDirection,
  FloorLevel,
  FloorPlanDocument,
  NotchCorner,
  SharedAreaRect,
  UOpeningSide,
} from "@/types/floor-plan";

export interface SiteBuildingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: FloorPlanDocument;
  onChangePlan: (next: FloorPlanDocument) => void;
}

const DIRECTIONS: ReadonlyArray<{ value: CardinalDirection; label: string }> = [
  { value: "N", label: "北" },
  { value: "E", label: "東" },
  { value: "S", label: "南" },
  { value: "W", label: "西" },
];

const SHAPES: ReadonlyArray<{ value: BuildingShapeType; label: string }> = [
  { value: "rect", label: "長方形" },
  { value: "l_shape", label: "L字型" },
  { value: "u_shape", label: "コの字" },
  { value: "custom_blocks", label: "ブロック" },
];

const NOTCH_CORNERS: ReadonlyArray<{ value: NotchCorner; label: string }> = [
  { value: "NW", label: "北西" },
  { value: "NE", label: "北東" },
  { value: "SW", label: "南西" },
  { value: "SE", label: "南東" },
];

export function SiteBuildingSheet({
  open,
  onOpenChange,
  plan,
  onChangePlan,
}: SiteBuildingSheetProps) {
  const [innerTab, setInnerTab] = useState<"site" | "building">("site");
  const [editFloor, setEditFloor] = useState<FloorLevel>(1);

  const floorCfg = plan.building.floors[editFloor];

  const updateFloor = (patch: Partial<BuildingFloorConfig>) => {
    const merged: BuildingFloorConfig = { ...floorCfg, ...patch };
    const nextBlocks =
      merged.shapeType === "custom_blocks"
        ? normalizeCustomBlocks(
            merged.blocks,
            merged.boundingWidthMm,
            merged.boundingDepthMm,
          ).blocks
        : generateBuildingBlocks(
            merged.shapeType,
            merged.boundingWidthMm,
            merged.boundingDepthMm,
            merged.shapeParams,
          );

    const normalized =
      merged.shapeType === "custom_blocks"
        ? normalizeCustomBlocks(
            nextBlocks,
            merged.boundingWidthMm,
            merged.boundingDepthMm,
          )
        : {
            blocks: nextBlocks,
            boundingWidthMm: merged.boundingWidthMm,
            boundingDepthMm: merged.boundingDepthMm,
          };

    onChangePlan({
      ...plan,
      building: {
        ...plan.building,
        floors: {
          ...plan.building.floors,
          [editFloor]: {
            ...merged,
            blocks: normalized.blocks,
            boundingWidthMm: normalized.boundingWidthMm,
            boundingDepthMm: normalized.boundingDepthMm,
          },
        },
      },
    });
  };

  const updateRoad = (patch: Partial<FloorPlanDocument["land"]["frontRoad"]>) => {
    const merged = { ...plan.land.frontRoad, ...patch };
    const setbackMm = merged.autoSetback
      ? calculateRoadSetbackMm(merged.widthMm, true)
      : merged.setbackMm;
    onChangePlan({
      ...plan,
      land: {
        ...plan.land,
        frontRoad: {
          ...merged,
          setbackMm,
        },
      },
    });
  };

  const addSharedArea = () => {
    const next: SharedAreaRect = {
      id: `shared-${Date.now()}`,
      label: `共用通路${plan.land.frontRoad.sharedAreas.length + 1}`,
      xMm: 0,
      yMm: Math.max(0, plan.land.depthMm - 4000),
      widthMm: 2000,
      depthMm: 4000,
    };
    updateRoad({ sharedAreas: [...plan.land.frontRoad.sharedAreas, next] });
  };

  const updateSharedArea = (id: string, patch: Partial<SharedAreaRect>) => {
    updateRoad({
      sharedAreas: plan.land.frontRoad.sharedAreas.map((s) =>
        s.id === id ? { ...s, ...patch } : s,
      ),
    });
  };

  const removeSharedArea = (id: string) => {
    updateRoad({
      sharedAreas: plan.land.frontRoad.sharedAreas.filter((s) => s.id !== id),
    });
  };

  const addCustomBlock = () => {
    const next: BuildingBlockRect = {
      id: `blk-${Date.now()}`,
      xMm: 0,
      yMm: floorCfg.boundingDepthMm,
      widthMm: 3640,
      depthMm: 2730,
    };
    updateFloor({
      shapeType: "custom_blocks",
      blocks: [...floorCfg.blocks, next],
    });
  };

  const updateCustomBlock = (id: string, patch: Partial<BuildingBlockRect>) => {
    updateFloor({
      shapeType: "custom_blocks",
      blocks: floorCfg.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    });
  };

  const removeCustomBlock = (id: string) => {
    if (floorCfg.blocks.length <= 1) return;
    updateFloor({
      shapeType: "custom_blocks",
      blocks: floorCfg.blocks.filter((b) => b.id !== id),
    });
  };

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent
        title="敷地・道路・建物設定"
        description="土地サイズ・方位・前面道路セットバック・共用部分・1F/2F外形を設定します"
      >
        <Tabs
          value={innerTab}
          onValueChange={(v) => setInnerTab(v as "site" | "building")}
        >
          <TabsList className="grid-cols-2">
            <TabsTrigger value="site">敷地・道路</TabsTrigger>
            <TabsTrigger value="building">建物形状</TabsTrigger>
          </TabsList>

          <TabsContent value="site" className="space-y-4">
            <StepperField
              label="敷地間口 (X)"
              value={plan.land.widthMm}
              min={4000}
              max={30000}
              step={500}
              unit="mm"
              subLabel={`${(plan.land.widthMm / 1000).toFixed(1)}m`}
              onChange={(next) =>
                onChangePlan({ ...plan, land: { ...plan.land, widthMm: next } })
              }
            />
            <StepperField
              label="敷地奥行 (Y)"
              value={plan.land.depthMm}
              min={4000}
              max={35000}
              step={500}
              unit="mm"
              subLabel={`${(plan.land.depthMm / 1000).toFixed(1)}m`}
              onChange={(next) =>
                onChangePlan({ ...plan, land: { ...plan.land, depthMm: next } })
              }
            />

            {/* Grid Module */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-foreground/85">
                グリッド単位
              </span>
              <div className="grid grid-cols-2 gap-2">
                {([455, 500] as const).map((mod) => (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => onChangePlan({ ...plan, gridModuleMm: mod })}
                    className={`min-h-11 rounded-full border text-xs font-semibold cursor-pointer ${
                      plan.gridModuleMm === mod
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-outline-variant bg-surface-container-lowest text-foreground/80"
                    }`}
                  >
                    {mod === 455 ? "尺 (455mm)" : "メーター (500mm)"}
                  </button>
                ))}
              </div>
            </div>

            {/* Orientation North Angle */}
            <StepperField
              label="北角回転（方位コンパス）"
              value={plan.land.orientation.northAngleDeg}
              min={0}
              max={345}
              step={15}
              unit="°"
              onChange={(next) =>
                onChangePlan({
                  ...plan,
                  land: {
                    ...plan.land,
                    orientation: { northAngleDeg: ((next % 360) + 360) % 360 },
                  },
                })
              }
              presets={[
                { label: "0° 北上", value: 0 },
                { label: "90°", value: 90 },
                { label: "180°", value: 180 },
                { label: "270°", value: 270 },
              ]}
            />

            {/* Front Road */}
            <div className="space-y-3 border-t border-outline-variant/40 pt-3">
              <h3 className="text-xs font-bold">前面道路・セットバック</h3>
              <div className="grid grid-cols-4 gap-1.5">
                {DIRECTIONS.map((dir) => (
                  <button
                    key={dir.value}
                    type="button"
                    onClick={() => updateRoad({ direction: dir.value })}
                    className={`min-h-11 rounded-full border text-xs font-semibold cursor-pointer ${
                      plan.land.frontRoad.direction === dir.value
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-outline-variant bg-surface-container-lowest text-foreground/80"
                    }`}
                  >
                    {dir.label}道路
                  </button>
                ))}
              </div>

              <StepperField
                label="道路幅員"
                value={plan.land.frontRoad.widthMm}
                min={1800}
                max={12000}
                step={200}
                unit="mm"
                subLabel={`${(plan.land.frontRoad.widthMm / 1000).toFixed(1)}m`}
                onChange={(next) => updateRoad({ widthMm: next })}
              />

              <label className="flex min-h-11 items-center justify-between rounded-2xl border border-outline-variant/60 bg-surface-container-lowest px-3.5 py-2 cursor-pointer">
                <span className="text-xs font-medium">
                  4m未満道路の自動セットバック
                </span>
                <input
                  type="checkbox"
                  checked={plan.land.frontRoad.autoSetback}
                  onChange={(e) => updateRoad({ autoSetback: e.target.checked })}
                  className="h-5 w-5 accent-primary"
                />
              </label>

              <StepperField
                label="セットバック後退距離"
                value={plan.land.frontRoad.setbackMm}
                min={0}
                max={3000}
                step={100}
                unit="mm"
                subLabel={
                  plan.land.frontRoad.autoSetback
                    ? "自動計算中（手動変更で解除）"
                    : "手動設定"
                }
                onChange={(next) =>
                  onChangePlan({
                    ...plan,
                    land: {
                      ...plan.land,
                      frontRoad: {
                        ...plan.land.frontRoad,
                        autoSetback: false,
                        setbackMm: next,
                      },
                    },
                  })
                }
              />
            </div>

            {/* Shared Areas */}
            <div className="space-y-2 border-t border-outline-variant/40 pt-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold">共用部分（旗竿通路等）</h3>
                <Button
                  type="button"
                  size="sm"
                  variant="tonal"
                  onClick={addSharedArea}
                >
                  <Plus className="h-3.5 w-3.5" />
                  追加
                </Button>
              </div>
              {plan.land.frontRoad.sharedAreas.length === 0 ? (
                <p className="text-[11px] text-foreground/60">
                  共用部分・旗竿通路は登録されていません。
                </p>
              ) : (
                <div className="space-y-2.5">
                  {plan.land.frontRoad.sharedAreas.map((s) => (
                    <div
                      key={s.id}
                      className="space-y-2 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-3"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={s.label}
                          onChange={(e) =>
                            updateSharedArea(s.id, { label: e.target.value })
                          }
                          className="min-h-11 min-w-0 flex-1 rounded-xl border border-outline-variant px-2.5 text-xs"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="outlined"
                          aria-label="共用部分を削除"
                          onClick={() => removeSharedArea(s.id)}
                          className="border-error text-error"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <StepperField
                          label="X"
                          value={s.xMm}
                          min={0}
                          max={plan.land.widthMm}
                          step={500}
                          unit="mm"
                          onChange={(v) => updateSharedArea(s.id, { xMm: v })}
                        />
                        <StepperField
                          label="Y"
                          value={s.yMm}
                          min={0}
                          max={plan.land.depthMm}
                          step={500}
                          unit="mm"
                          onChange={(v) => updateSharedArea(s.id, { yMm: v })}
                        />
                        <StepperField
                          label="幅"
                          value={s.widthMm}
                          min={500}
                          max={plan.land.widthMm}
                          step={500}
                          unit="mm"
                          onChange={(v) => updateSharedArea(s.id, { widthMm: v })}
                        />
                        <StepperField
                          label="奥行"
                          value={s.depthMm}
                          min={500}
                          max={plan.land.depthMm}
                          step={500}
                          unit="mm"
                          onChange={(v) => updateSharedArea(s.id, { depthMm: v })}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="building" className="space-y-4">
            {/* Floor Selector */}
            <div className="grid grid-cols-2 gap-2">
              {([1, 2] as const).map((fl) => (
                <button
                  key={fl}
                  type="button"
                  onClick={() => setEditFloor(fl)}
                  className={`min-h-11 rounded-full border text-xs font-bold cursor-pointer ${
                    editFloor === fl
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-outline-variant bg-surface-container-lowest text-foreground/80"
                  }`}
                >
                  {fl}F の外形設定
                </button>
              ))}
            </div>

            {/* Shape Selector */}
            <div className="grid grid-cols-4 gap-1.5">
              {SHAPES.map((sh) => (
                <button
                  key={sh.value}
                  type="button"
                  onClick={() => updateFloor({ shapeType: sh.value })}
                  className={`min-h-11 rounded-full border px-1 text-[11px] font-semibold cursor-pointer ${
                    floorCfg.shapeType === sh.value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-outline-variant bg-surface-container-lowest text-foreground/80"
                  }`}
                >
                  {sh.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <StepperField
                label="敷地X位置"
                value={floorCfg.offsetXMm}
                min={0}
                max={plan.land.widthMm}
                step={plan.gridModuleMm}
                unit="mm"
                onChange={(v) => updateFloor({ offsetXMm: v })}
              />
              <StepperField
                label="敷地Y位置"
                value={floorCfg.offsetYMm}
                min={0}
                max={plan.land.depthMm}
                step={plan.gridModuleMm}
                unit="mm"
                onChange={(v) => updateFloor({ offsetYMm: v })}
              />
            </div>

            {floorCfg.shapeType !== "custom_blocks" ? (
              <>
                <StepperField
                  label="建物幅 (W)"
                  value={floorCfg.boundingWidthMm}
                  min={2730}
                  max={20000}
                  step={plan.gridModuleMm}
                  unit="mm"
                  subLabel={`${(floorCfg.boundingWidthMm / 1000).toFixed(2)}m`}
                  onChange={(v) => updateFloor({ boundingWidthMm: v })}
                />
                <StepperField
                  label="建物奥行 (D)"
                  value={floorCfg.boundingDepthMm}
                  min={2730}
                  max={20000}
                  step={plan.gridModuleMm}
                  unit="mm"
                  subLabel={`${(floorCfg.boundingDepthMm / 1000).toFixed(2)}m`}
                  onChange={(v) => updateFloor({ boundingDepthMm: v })}
                />
              </>
            ) : null}

            {/* L-shape notch params */}
            {floorCfg.shapeType === "l_shape" ? (
              <div className="space-y-3 rounded-2xl border border-outline-variant/60 bg-surface-container p-3">
                <span className="text-xs font-bold">L字 切り欠き設定</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {NOTCH_CORNERS.map((c) => {
                    const active = (floorCfg.shapeParams?.notchCorner ?? "NE") === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() =>
                          updateFloor({
                            shapeParams: { ...floorCfg.shapeParams, notchCorner: c.value },
                          })
                        }
                        className={`min-h-11 rounded-full border text-xs font-semibold cursor-pointer ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-outline-variant bg-surface-container-lowest"
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
                <StepperField
                  label="切り欠き幅"
                  value={floorCfg.shapeParams?.notchWidthMm ?? Math.round(floorCfg.boundingWidthMm * 0.35)}
                  min={910}
                  max={Math.max(910, floorCfg.boundingWidthMm - 1820)}
                  step={plan.gridModuleMm}
                  unit="mm"
                  onChange={(v) =>
                    updateFloor({
                      shapeParams: { ...floorCfg.shapeParams, notchWidthMm: v },
                    })
                  }
                />
                <StepperField
                  label="切り欠き奥行"
                  value={floorCfg.shapeParams?.notchDepthMm ?? Math.round(floorCfg.boundingDepthMm * 0.35)}
                  min={910}
                  max={Math.max(910, floorCfg.boundingDepthMm - 1820)}
                  step={plan.gridModuleMm}
                  unit="mm"
                  onChange={(v) =>
                    updateFloor({
                      shapeParams: { ...floorCfg.shapeParams, notchDepthMm: v },
                    })
                  }
                />
              </div>
            ) : null}

            {/* U-shape params */}
            {floorCfg.shapeType === "u_shape" ? (
              <div className="space-y-3 rounded-2xl border border-outline-variant/60 bg-surface-container p-3">
                <span className="text-xs font-bold">コの字 開口設定</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {DIRECTIONS.map((dir) => {
                    const active = (floorCfg.shapeParams?.uOpeningSide ?? "S") === dir.value;
                    return (
                      <button
                        key={dir.value}
                        type="button"
                        onClick={() =>
                          updateFloor({
                            shapeParams: {
                              ...floorCfg.shapeParams,
                              uOpeningSide: dir.value as UOpeningSide,
                            },
                          })
                        }
                        className={`min-h-11 rounded-full border text-xs font-semibold cursor-pointer ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-outline-variant bg-surface-container-lowest"
                        }`}
                      >
                        {dir.label}開口
                      </button>
                    );
                  })}
                </div>
                <StepperField
                  label="開口幅"
                  value={floorCfg.shapeParams?.uOpeningWidthMm ?? Math.round(floorCfg.boundingWidthMm * 0.34)}
                  min={910}
                  max={Math.max(910, floorCfg.boundingWidthMm - 1820)}
                  step={plan.gridModuleMm}
                  unit="mm"
                  onChange={(v) =>
                    updateFloor({
                      shapeParams: { ...floorCfg.shapeParams, uOpeningWidthMm: v },
                    })
                  }
                />
                <StepperField
                  label="開口奥行"
                  value={floorCfg.shapeParams?.uOpeningDepthMm ?? Math.round(floorCfg.boundingDepthMm * 0.38)}
                  min={910}
                  max={Math.max(910, floorCfg.boundingDepthMm - 1820)}
                  step={plan.gridModuleMm}
                  unit="mm"
                  onChange={(v) =>
                    updateFloor({
                      shapeParams: { ...floorCfg.shapeParams, uOpeningDepthMm: v },
                    })
                  }
                />
              </div>
            ) : null}

            {/* Custom blocks */}
            {floorCfg.shapeType === "custom_blocks" ? (
              <div className="space-y-2.5 rounded-2xl border border-outline-variant/60 bg-surface-container p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">カスタムブロック一覧</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="tonal"
                    onClick={addCustomBlock}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    追加
                  </Button>
                </div>
                {floorCfg.blocks.map((b, idx) => (
                  <div
                    key={b.id}
                    className="space-y-2 rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">ブロック {idx + 1}</span>
                      <Button
                        type="button"
                        size="icon"
                        variant="outlined"
                        disabled={floorCfg.blocks.length <= 1}
                        aria-label={`ブロック${idx + 1}を削除`}
                        onClick={() => removeCustomBlock(b.id)}
                        className="border-error text-error"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <StepperField
                        label="X"
                        value={b.xMm}
                        min={0}
                        max={15000}
                        step={plan.gridModuleMm}
                        unit="mm"
                        onChange={(v) => updateCustomBlock(b.id, { xMm: v })}
                      />
                      <StepperField
                        label="Y"
                        value={b.yMm}
                        min={0}
                        max={15000}
                        step={plan.gridModuleMm}
                        unit="mm"
                        onChange={(v) => updateCustomBlock(b.id, { yMm: v })}
                      />
                      <StepperField
                        label="幅"
                        value={b.widthMm}
                        min={910}
                        max={15000}
                        step={plan.gridModuleMm}
                        unit="mm"
                        onChange={(v) => updateCustomBlock(b.id, { widthMm: v })}
                      />
                      <StepperField
                        label="奥行"
                        value={b.depthMm}
                        min={910}
                        max={15000}
                        step={plan.gridModuleMm}
                        unit="mm"
                        onChange={(v) => updateCustomBlock(b.id, { depthMm: v })}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="space-y-3 border-t border-outline-variant/40 pt-3">
              <StepperField
                label={`${editFloor}F 階高`}
                value={floorCfg.floorHeightMm}
                min={2200}
                max={4000}
                step={50}
                unit="mm"
                onChange={(v) => updateFloor({ floorHeightMm: v })}
              />
              <StepperField
                label="建物最高高さ（日影計算用）"
                value={plan.building.totalHeightMm}
                min={3000}
                max={12000}
                step={200}
                unit="mm"
                subLabel={`${(plan.building.totalHeightMm / 1000).toFixed(1)}m`}
                onChange={(v) =>
                  onChangePlan({
                    ...plan,
                    building: { ...plan.building, totalHeightMm: v },
                  })
                }
              />
            </div>
          </TabsContent>
        </Tabs>
      </BottomSheetContent>
    </BottomSheet>
  );
}
