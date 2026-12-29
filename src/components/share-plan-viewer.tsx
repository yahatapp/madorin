"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CopyPlus,
  Layers,
  ShieldAlert,
  Sun,
} from "lucide-react";
import { FloorPlanCanvas } from "@/components/canvas/floor-plan-canvas";
import { useLineMiniApp } from "@/components/providers/line-mini-app-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cloneSharedPlan, getSharedPlan, type SharedPlanResponse } from "@/lib/api-client";
import { computePlanMetrics } from "@/lib/floor-plan-geometry";
import { validateFloorPlan } from "@/lib/plan-validation";
import { getSolarPosition } from "@/lib/sunlight";
import type {
  FloorPlanDocument,
  SunlightSeason,
  SunlightTimeSlot,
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

export function SharePlanViewer({ token }: { token: string }) {
  const liff = useLineMiniApp();
  const router = useRouter();
  const [shared, setShared] = useState<SharedPlanResponse | null>(null);
  const [plan, setPlan] = useState<FloorPlanDocument | null>(null);
  const [activeTab, setActiveTab] = useState<"1" | "2" | "lot">("1");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [cloning, setCloning] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);

  useEffect(() => {
    if (liff.status !== "ready") return;

    let cancelled = false;
    getSharedPlan(liff, token).then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (!res.ok) {
        setErrorStatus(res.error.status);
        setErrorMsg(res.error.message);
        return;
      }
      setErrorStatus(null);
      setErrorMsg(null);
      setShared(res.data);
      setPlan(res.data.planData);
    });
    return () => {
      cancelled = true;
    };
  }, [liff, token]);

  const effectiveLoading = liff.status === "loading" || (liff.status === "ready" && loading);
  const effectiveErrorMsg =
    liff.status === "error"
      ? (liff.errorMessage ?? "LINEミニアプリの初期化に失敗しました。")
      : errorMsg;

  const metrics = useMemo(() => (plan ? computePlanMetrics(plan) : null), [plan]);
  const issues = useMemo(() => (plan ? validateFloorPlan(plan) : []), [plan]);
  const solar = useMemo(
    () =>
      plan
        ? getSolarPosition(
            plan.sunlight.season,
            plan.sunlight.timeSlot,
            plan.land.orientation.northAngleDeg,
          )
        : null,
    [plan],
  );

  const cycleSeason = () => {
    if (!plan) return;
    const order: SunlightSeason[] = ["winter_solstice", "equinox", "summer_solstice"];
    const next = order[(order.indexOf(plan.sunlight.season) + 1) % order.length];
    setPlan({ ...plan, sunlight: { ...plan.sunlight, season: next } });
  };

  const cycleTimeSlot = () => {
    if (!plan) return;
    const order: SunlightTimeSlot[] = ["morning", "noon", "afternoon"];
    const next = order[(order.indexOf(plan.sunlight.timeSlot) + 1) % order.length];
    setPlan({ ...plan, sunlight: { ...plan.sunlight, timeSlot: next } });
  };

  const handleClone = async () => {
    setCloning(true);
    setCloneError(null);
    const res = await cloneSharedPlan(liff, token);
    setCloning(false);
    if (!res.ok) {
      setCloneError(res.error.message);
      return;
    }
    router.push(`/?planId=${encodeURIComponent(res.data.id)}`);
  };

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-2.5 pt-2.5 pb-24">
        <header className="mb-2.5 flex items-center justify-between gap-2 rounded-2xl border border-outline-variant/50 bg-surface-container-low px-3 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Layers className="h-4 w-4 shrink-0 text-primary" />
              <h1 className="truncate text-sm font-bold">
                {shared ? shared.title : "共有プラン閲覧"}
              </h1>
              <Badge variant="outline">閲覧専用</Badge>
            </div>
            <p className="truncate text-[10px] text-foreground/65">
              {shared
                ? `作成者: ${shared.ownerDisplayName}`
                : liff.isWebPreview
                  ? "Webプレビュー・通常Web動作"
                  : "LINEミニアプリ（未認証・許可アカウント専用）"}
            </p>
          </div>
          <Button asChild size="sm" variant="tonal" className="shrink-0">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" />
              編集へ
            </Link>
          </Button>
        </header>

        {liff.status === "needs_login" ? (
          <Card>
            <CardContent className="space-y-3 py-8 text-center">
              <p className="text-xs font-bold">LINEログインが必要です</p>
              <p className="text-[11px] text-foreground/70">
                共有プランの閲覧には、許可リストに登録されたLINEアカウントでのログインが必要です。
              </p>
              <Button
                type="button"
                variant="filled"
                onClick={() => void liff.login()}
              >
                LINEでログインして閲覧
              </Button>
            </CardContent>
          </Card>
        ) : effectiveLoading ? (
          <Card>
            <CardContent className="py-10 text-center text-xs text-foreground/70">
              共有プランを読み込み中...
            </CardContent>
          </Card>
        ) : effectiveErrorMsg ? (
          <Card className="border-error/40 bg-error-container/30">
            <CardContent className="space-y-2 py-6 text-center">
              <ShieldAlert className="mx-auto h-7 w-7 text-error" />
              <p className="text-xs font-bold text-on-error-container">
                {errorStatus === 403
                  ? "アクセス権限がありません"
                  : errorStatus === 404
                    ? "共有プランが見つかりません"
                    : "読み込みに失敗しました"}
              </p>
              <p className="text-[11px] text-on-error-container/85">{effectiveErrorMsg}</p>
            </CardContent>
          </Card>
        ) : plan && metrics && solar ? (
          <>
            {cloneError ? (
              <div
                role="alert"
                className="mb-2.5 rounded-2xl border border-error/40 bg-error-container/60 px-3 py-2 text-[11px] text-on-error-container"
              >
                {cloneError}
              </div>
            ) : null}

            <section className="mb-2.5 grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-xl border border-outline-variant/40 bg-surface-container px-2 py-1.5">
                <p className="text-[10px] text-foreground/65">延床面積</p>
                <p className="text-xs font-bold tabular-nums">{metrics.totalFloorAreaSqm}㎡</p>
                <p className="text-[10px] text-foreground/60 tabular-nums">
                  {metrics.totalFloorAreaTsubo}坪
                </p>
              </div>
              <div className="rounded-xl border border-outline-variant/40 bg-surface-container px-2 py-1.5">
                <p className="text-[10px] text-foreground/65">建ぺい / 容積</p>
                <p className="text-xs font-bold tabular-nums">
                  {metrics.buildingCoveragePct}% / {metrics.floorAreaRatioPct}%
                </p>
              </div>
              <div className="flex flex-col items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container px-2 py-1.5">
                <p className="text-[10px] text-foreground/65">整合状況</p>
                <p className="inline-flex items-center gap-1 text-xs font-bold">
                  {issues.length > 0 ? (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 text-error" />
                      {issues.length}件
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                      良好
                    </>
                  )}
                </p>
              </div>
            </section>

            <section className="mb-2.5 flex items-center gap-1.5 rounded-2xl border border-outline-variant/40 bg-tertiary-container/40 p-2">
              <Button
                type="button"
                size="sm"
                variant={plan.sunlight.enabled ? "filled" : "outlined"}
                onClick={() =>
                  setPlan({
                    ...plan,
                    sunlight: { ...plan.sunlight, enabled: !plan.sunlight.enabled },
                  })
                }
                className="flex-1"
              >
                <Sun className="h-3.5 w-3.5" />
                日当たり{plan.sunlight.enabled ? "ON" : "OFF"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="tonal"
                disabled={!plan.sunlight.enabled}
                onClick={cycleSeason}
                className="flex-1"
              >
                {SEASON_LABELS[plan.sunlight.season]}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="tonal"
                disabled={!plan.sunlight.enabled}
                onClick={cycleTimeSlot}
                className="flex-1"
              >
                {TIME_LABELS[plan.sunlight.timeSlot]} {solar.altitudeDeg}°
              </Button>
            </section>

            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as "1" | "2" | "lot")}
            >
              <TabsList>
                <TabsTrigger value="1">1階</TabsTrigger>
                <TabsTrigger value="2">2階</TabsTrigger>
                <TabsTrigger value="lot">敷地・車</TabsTrigger>
              </TabsList>
              <TabsContent value={activeTab}>
                <Card>
                  <CardContent className="p-2.5">
                    <FloorPlanCanvas
                      plan={plan}
                      activeTab={activeTab}
                      issues={issues}
                      readOnly
                    />
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>

            <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-outline-variant/60 bg-surface-container-low/95 backdrop-blur-sm">
              <div className="mx-auto flex max-w-md items-center gap-2 px-3 py-2">
                <Button asChild variant="outlined" size="sm" className="shrink-0">
                  <Link href="/">編集画面へ</Link>
                </Button>
                <Button
                  type="button"
                  variant="filled"
                  size="sm"
                  className="flex-1"
                  disabled={cloning}
                  onClick={handleClone}
                >
                  <CopyPlus className="h-4 w-4" />
                  {cloning ? "コピー保存中..." : "自分の案としてコピー保存"}
                </Button>
              </div>
            </footer>
          </>
        ) : null}
      </div>
    </div>
  );
}
