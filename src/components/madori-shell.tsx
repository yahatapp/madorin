"use client";

import React, { useMemo, useState } from "react";
import {
  Car,
  Compass,
  FolderOpen,
  Layers,
  Share2,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useLiff } from "@/components/providers/liff-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createDefaultFloorPlan, ELEMENT_PRESETS } from "@/config/presets";
import { computeShadowVectorMm, getSolarPosition } from "@/lib/sunlight";
import {
  MAX_PLANS_PER_USER,
  type PlacementFloor,
  type SunlightSeason,
  type SunlightTimeSlot,
} from "@/types/floor-plan";

const SEASON_LABELS: Record<SunlightSeason, string> = {
  winter_solstice: "冬至",
  equinox: "春秋分",
  summer_solstice: "夏至",
};

const TIME_LABELS: Record<SunlightTimeSlot, string> = {
  morning: "朝",
  noon: "昼",
  afternoon: "夕",
};

export function MadoriShell() {
  const liff = useLiff();
  const [plan, setPlan] = useState(() => createDefaultFloorPlan());
  const [activeTab, setActiveTab] = useState<"1" | "2" | "lot">("1");

  const solar = useMemo(
    () =>
      getSolarPosition(
        plan.sunlight.season,
        plan.sunlight.timeSlot,
        plan.land.orientation.northAngleDeg,
      ),
    [plan.sunlight.season, plan.sunlight.timeSlot, plan.land.orientation.northAngleDeg],
  );

  const shadow = useMemo(
    () => computeShadowVectorMm(plan.building.totalHeightMm, solar),
    [plan.building.totalHeightMm, solar],
  );

  const activeElements = useMemo(() => {
    const floorFilter: PlacementFloor =
      activeTab === "1" ? 1 : activeTab === "2" ? 2 : "lot";
    return plan.elements.filter((el) => el.floor === floorFilter);
  }, [plan.elements, activeTab]);

  const activeBuildingFloor =
    activeTab === "2" ? plan.building.floors[2] : plan.building.floors[1];

  const cycleSeason = () => {
    const order: SunlightSeason[] = [
      "winter_solstice",
      "equinox",
      "summer_solstice",
    ];
    const next = order[(order.indexOf(plan.sunlight.season) + 1) % order.length];
    setPlan((prev) => ({
      ...prev,
      sunlight: { ...prev.sunlight, season: next },
    }));
  };

  const cycleTimeSlot = () => {
    const order: SunlightTimeSlot[] = ["morning", "noon", "afternoon"];
    const next =
      order[(order.indexOf(plan.sunlight.timeSlot) + 1) % order.length];
    setPlan((prev) => ({
      ...prev,
      sunlight: { ...prev.sunlight, timeSlot: next },
    }));
  };

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-3 pt-3 pb-24">
        {/* MD3 Top App Bar (320px safe) */}
        <header className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-surface-container-low px-3 py-2.5 border border-outline-variant/50">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Layers className="h-4 w-4 shrink-0 text-primary" />
              <h1 className="truncate text-sm font-bold tracking-tight">
                間取りプランナー
              </h1>
            </div>
            <p className="truncate text-[11px] text-foreground/70">
              {liff.status === "ready"
                ? `${liff.displayName ?? "施主"} (${liff.isMock ? "LIFFモック" : "LINE認証済"})`
                : "LIFF 初期化中..."}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Badge variant="primary" title="デフォルト共有ON">
              <Share2 className="h-3 w-3" />
              共有ON
            </Badge>
            <Badge variant="outline">
              0 / {MAX_PLANS_PER_USER}
            </Badge>
          </div>
        </header>

        {/* Quick Site & Sunlight Strip */}
        <section className="mb-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-surface-container px-2.5 py-2 border border-outline-variant/40">
            <div className="flex items-center gap-1 text-[11px] font-medium text-foreground/70">
              <Compass className="h-3.5 w-3.5 text-primary" />
              <span>敷地・道路</span>
            </div>
            <p className="mt-0.5 text-xs font-semibold">
              {(plan.land.widthMm / 1000).toFixed(1)}m ×{" "}
              {(plan.land.depthMm / 1000).toFixed(1)}m
            </p>
            <p className="text-[10px] text-foreground/65">
              南道路 {(plan.land.frontRoad.widthMm / 1000).toFixed(1)}m / 後退{" "}
              {plan.land.frontRoad.setbackMm}mm
            </p>
          </div>

          <button
            type="button"
            onClick={cycleSeason}
            className="min-h-11 rounded-xl bg-tertiary-container/60 px-2.5 py-2 text-left border border-outline-variant/40 transition-colors hover:bg-tertiary-container cursor-pointer"
          >
            <div className="flex items-center justify-between text-[11px] font-medium text-on-tertiary-container">
              <span className="inline-flex items-center gap-1">
                <Sun className="h-3.5 w-3.5" />
                日当たり簡易
              </span>
              <span className="text-[10px] underline">季節切替</span>
            </div>
            <p className="mt-0.5 text-xs font-semibold text-on-tertiary-container">
              {SEASON_LABELS[plan.sunlight.season]}・
              {TIME_LABELS[plan.sunlight.timeSlot]} ({solar.altitudeDeg}°)
            </p>
            <p className="text-[10px] text-on-tertiary-container/80">
              影長 {(shadow.shadowLengthMm / 1000).toFixed(1)}m
            </p>
          </button>
        </section>

        {/* Main Floor & Lot Segmented Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as "1" | "2" | "lot")}
          className="w-full"
        >
          <TabsList>
            <TabsTrigger value="1">1階</TabsTrigger>
            <TabsTrigger value="2">2階</TabsTrigger>
            <TabsTrigger value="lot">敷地・車</TabsTrigger>
          </TabsList>

          <TabsContent value={activeTab}>
            <Card className="overflow-hidden">
              <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
                <div className="min-w-0">
                  <CardTitle>
                    {activeTab === "1"
                      ? "1F 平面プラン（骨格プレビュー）"
                      : activeTab === "2"
                        ? "2F 平面プラン（骨格プレビュー）"
                        : "敷地・前面道路・車両配置"}
                  </CardTitle>
                  <p className="text-[11px] text-foreground/65">
                    尺モジュール {plan.gridModuleMm}mm / 北上 (0°)
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="tonal"
                  onClick={cycleTimeSlot}
                  className="shrink-0"
                >
                  時間帯: {TIME_LABELS[plan.sunlight.timeSlot]}
                </Button>
              </CardHeader>

              <CardContent className="space-y-3">
                {/* 320px-safe Blueprint SVG Canvas Preview */}
                <div className="relative w-full overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest p-2">
                  <svg
                    viewBox={`0 0 ${plan.land.widthMm} ${plan.land.depthMm}`}
                    className="h-auto w-full max-h-64"
                    role="img"
                    aria-label="間取り図面プレビュー"
                  >
                    {/* Lot Boundary */}
                    <rect
                      x={0}
                      y={0}
                      width={plan.land.widthMm}
                      height={plan.land.depthMm}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity={0.35}
                      strokeWidth={90}
                      strokeDasharray="240 160"
                    />
                    {/* Simplified Shadow Footprint */}
                    {plan.sunlight.enabled && (
                      <rect
                        x={activeBuildingFloor.offsetXMm + shadow.dxMm * 0.35}
                        y={activeBuildingFloor.offsetYMm + shadow.dyMm * 0.35}
                        width={activeBuildingFloor.boundingWidthMm}
                        height={activeBuildingFloor.boundingDepthMm}
                        fill="var(--tertiary)"
                        fillOpacity={0.14}
                        rx={120}
                      />
                    )}
                    {/* Building Footprint */}
                    <rect
                      x={activeBuildingFloor.offsetXMm}
                      y={activeBuildingFloor.offsetYMm}
                      width={activeBuildingFloor.boundingWidthMm}
                      height={activeBuildingFloor.boundingDepthMm}
                      fill="var(--surface-container-low)"
                      stroke="var(--primary)"
                      strokeWidth={110}
                    />
                    {/* Placed Elements */}
                    {activeElements.map((el) => {
                      const originX =
                        el.floor === "lot" ? 0 : activeBuildingFloor.offsetXMm;
                      const originY =
                        el.floor === "lot" ? 0 : activeBuildingFloor.offsetYMm;
                      return (
                        <g key={el.id}>
                          <rect
                            x={originX + el.xMm}
                            y={originY + el.yMm}
                            width={el.widthMm}
                            height={el.depthMm}
                            fill={
                              el.category === "vehicle"
                                ? "var(--secondary-container)"
                                : "var(--primary-container)"
                            }
                            fillOpacity={0.85}
                            stroke="var(--primary)"
                            strokeWidth={60}
                            rx={80}
                          />
                          <text
                            x={originX + el.xMm + el.widthMm / 2}
                            y={originY + el.yMm + el.depthMm / 2}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize={420}
                            fontWeight={700}
                            fill="var(--on-primary-container)"
                          >
                            {el.label}
                          </text>
                        </g>
                      );
                    })}
                    {/* Front Road Indicator (South) */}
                    <rect
                      x={0}
                      y={plan.land.depthMm - 360}
                      width={plan.land.widthMm}
                      height={360}
                      fill="var(--outline-variant)"
                      fillOpacity={0.55}
                    />
                    <text
                      x={plan.land.widthMm / 2}
                      y={plan.land.depthMm - 140}
                      textAnchor="middle"
                      fontSize={360}
                      fill="currentColor"
                      opacity={0.75}
                    >
                      前面道路（南・幅{(plan.land.frontRoad.widthMm / 1000).toFixed(1)}m）
                    </text>
                  </svg>
                </div>

                {/* Element Preset Summary */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>標準プリセット（{ELEMENT_PRESETS.length}種定義済）</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-normal text-foreground/65">
                      <Car className="h-3.5 w-3.5" />
                      車両含む
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ELEMENT_PRESETS.slice(0, 6).map((preset) => (
                      <Badge key={preset.id} variant="outline">
                        {preset.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* AI-DLC V2 & Allowlist Info Card */}
        <Card className="mt-3">
          <CardHeader className="pb-1.5">
            <CardTitle className="flex items-center gap-1.5 text-xs">
              <ShieldCheck className="h-4 w-4 text-primary" />
              開発基盤（Walking Skeleton）
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-[11px] text-foreground/75">
            <p>
              Cloudflare Workers + D1 + LINE LIFF（許可ID制・5案保存・デフォルト共有）の骨格が構成されています。
            </p>
            <p className="text-foreground/60">
              AI-DLC V2 (MVP 20ステージ) は Stage 1.1 から対話承認で進行できます。
            </p>
          </CardContent>
        </Card>

        {/* Sticky Bottom Action Bar (320px thumb-friendly) */}
        <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-outline-variant/60 bg-surface-container-low/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-3 py-2">
            <Button type="button" variant="outlined" size="sm" className="flex-1">
              <FolderOpen className="h-3.5 w-3.5" />
              保存一覧 (0/5)
            </Button>
            <Button type="button" variant="filled" size="sm" className="flex-1">
              <Share2 className="h-3.5 w-3.5" />
              共有URLコピー
            </Button>
          </div>
        </footer>
      </div>
    </div>
  );
}
