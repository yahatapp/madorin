"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  FolderOpen,
  Layers,
  Plus,
  Save,
  Share2,
  Sun,
} from "lucide-react";
import { FloorPlanCanvas } from "@/components/canvas/floor-plan-canvas";
import { useLineMiniApp } from "@/components/providers/line-mini-app-provider";
import { AddElementSheet } from "@/components/sheets/add-element-sheet";
import { EditElementSheet } from "@/components/sheets/edit-element-sheet";
import { EditWindowSheet } from "@/components/sheets/edit-window-sheet";
import { PlansDrawerSheet } from "@/components/sheets/plans-drawer-sheet";
import { SavePlanSheet } from "@/components/sheets/save-plan-sheet";
import { SiteBuildingSheet } from "@/components/sheets/site-building-sheet";
import { ValidationSheet } from "@/components/sheets/validation-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createDefaultFloorPlan,
  getDefaultParamsForPreset,
  WINDOW_PRESETS,
} from "@/config/presets";
import {
  createPlan,
  deletePlan,
  getPlan,
  listPlans,
  updatePlan,
} from "@/lib/api-client";
import { computePlanMetrics } from "@/lib/floor-plan-geometry";
import {
  buildPlanShareUrl,
  sharePlanViaLineMiniApp,
} from "@/lib/line-mini-app/client";
import { normalizeFloorPlanDocument } from "@/lib/plan-schema";
import {
  deleteElementWithSync,
  upsertElementWithSync,
  validateFloorPlan,
  type ValidationIssue,
} from "@/lib/plan-validation";
import { computeRoomIllumination, getSolarPosition } from "@/lib/sunlight";
import {
  MAX_PLANS_PER_USER,
  type FloorLevel,
  type FloorPlanDocument,
  type FloorPlanSummary,
  type PlacedElement,
  type PlacedWindow,
  type PlacementFloor,
  type PresetDefinition,
  type SunlightSeason,
  type SunlightTimeSlot,
  type WindowType,
} from "@/types/floor-plan";

const DRAFT_STORAGE_KEY = "madorin:draft:v1";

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

const DIR_LABELS = { N: "北", E: "東", S: "南", W: "西" } as const;

interface StoredDraft {
  planId: string | null;
  title: string;
  isShared: boolean;
  shareToken: string | null;
  planData: FloorPlanDocument;
}

export function MadoriShell() {
  const liff = useLineMiniApp();
  const searchParams = useSearchParams();
  const initialPlanIdParam = searchParams.get("planId");

  const [plan, setPlan] = useState<FloorPlanDocument>(() => createDefaultFloorPlan());
  const [activeTab, setActiveTab] = useState<"1" | "2" | "lot">("1");
  const [currentPlanId, setCurrentPlanId] = useState<string | null>(null);
  const [currentTitle, setCurrentTitle] = useState<string>("新しい間取り案");
  const [currentIsShared, setCurrentIsShared] = useState<boolean>(true);
  const [currentShareToken, setCurrentShareToken] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);

  const [plans, setPlans] = useState<FloorPlanSummary[]>([]);
  const [maxPlans, setMaxPlans] = useState<number>(MAX_PLANS_PER_USER);
  const [plansLoading, setPlansLoading] = useState<boolean>(false);
  const [plansError, setPlansError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedWindowId, setSelectedWindowId] = useState<string | null>(null);

  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [editElementOpen, setEditElementOpen] = useState(false);
  const [editWindowOpen, setEditWindowOpen] = useState(false);
  const [siteSheetOpen, setSiteSheetOpen] = useState(false);
  const [plansDrawerOpen, setPlansDrawerOpen] = useState(false);
  const [saveSheetOpen, setSaveSheetOpen] = useState(false);
  const [validationOpen, setValidationOpen] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const hydratedDraftRef = useRef(false);
  const loadedQueryPlanRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Restore local draft on initial mount (only when no ?planId= query param)
  useEffect(() => {
    if (hydratedDraftRef.current) return;
    hydratedDraftRef.current = true;
    if (initialPlanIdParam) return;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as StoredDraft;
        if (parsed && parsed.planData) {
          setPlan(normalizeFloorPlanDocument(parsed.planData));
          setCurrentPlanId(parsed.planId ?? null);
          setCurrentTitle(parsed.title || "新しい間取り案");
          setCurrentIsShared(parsed.isShared ?? true);
          setCurrentShareToken(parsed.shareToken ?? null);
          setIsDirty(true);
        }
      } catch {
        // ignore invalid localStorage draft
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialPlanIdParam]);

  // Auto-persist draft to localStorage while dirty
  useEffect(() => {
    if (!hydratedDraftRef.current || !isDirty) return;
    try {
      const draft: StoredDraft = {
        planId: currentPlanId,
        title: currentTitle,
        isShared: currentIsShared,
        shareToken: currentShareToken,
        planData: plan,
      };
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore quota errors
    }
  }, [isDirty, currentPlanId, currentTitle, currentIsShared, currentShareToken, plan]);

  const clearDraft = useCallback(() => {
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const refreshPlans = useCallback(async () => {
    if (liff.status !== "ready") return;
    setPlansLoading(true);
    setPlansError(null);
    const res = await listPlans(liff);
    setPlansLoading(false);
    if (res.ok) {
      setPlans(res.data.plans);
      setMaxPlans(res.data.maxPlans);
    } else {
      setPlansError(res.error.message);
    }
  }, [liff]);

  useEffect(() => {
    if (liff.status !== "ready") return;
    let cancelled = false;
    listPlans(liff).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setPlans(res.data.plans);
        setMaxPlans(res.data.maxPlans);
        setPlansError(null);
      } else {
        setPlansError(res.error.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [liff]);

  const loadPlanById = useCallback(
    async (planId: string) => {
      if (liff.status !== "ready") return;
      const res = await getPlan(liff, planId);
      if (!res.ok) {
        showToast(res.error.message);
        return;
      }
      setPlan(normalizeFloorPlanDocument(res.data.planData));
      setCurrentPlanId(res.data.id);
      setCurrentTitle(res.data.title);
      setCurrentIsShared(res.data.isShared);
      setCurrentShareToken(res.data.shareToken);
      setIsDirty(false);
      clearDraft();
      showToast(`「${res.data.title}」を読み込みました`);
    },
    [liff, showToast, clearDraft],
  );

  useEffect(() => {
    if (
      liff.status !== "ready" ||
      !initialPlanIdParam ||
      loadedQueryPlanRef.current === initialPlanIdParam
    ) {
      return;
    }
    loadedQueryPlanRef.current = initialPlanIdParam;
    let cancelled = false;
    getPlan(liff, initialPlanIdParam).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        showToast(res.error.message);
        return;
      }
      setPlan(normalizeFloorPlanDocument(res.data.planData));
      setCurrentPlanId(res.data.id);
      setCurrentTitle(res.data.title);
      setCurrentIsShared(res.data.isShared);
      setCurrentShareToken(res.data.shareToken);
      setIsDirty(false);
      clearDraft();
      showToast(`「${res.data.title}」を読み込みました`);
    });
    return () => {
      cancelled = true;
    };
  }, [liff, initialPlanIdParam, clearDraft, showToast]);

  const applyPlanChange = useCallback((updater: (prev: FloorPlanDocument) => FloorPlanDocument) => {
    setPlan((prev) => updater(prev));
    setIsDirty(true);
  }, []);

  const metrics = useMemo(() => computePlanMetrics(plan), [plan]);
  const issues = useMemo(() => validateFloorPlan(plan), [plan]);

  const solar = useMemo(
    () =>
      getSolarPosition(
        plan.sunlight.season,
        plan.sunlight.timeSlot,
        plan.land.orientation.northAngleDeg,
      ),
    [
      plan.sunlight.season,
      plan.sunlight.timeSlot,
      plan.land.orientation.northAngleDeg,
    ],
  );

  const sunlitCount = useMemo(() => {
    if (!plan.sunlight.enabled || activeTab === "lot") return 0;
    const fc = plan.building.floors[activeTab === "2" ? 2 : 1];
    const illum = computeRoomIllumination(plan.elements, fc, plan.windows ?? [], solar);
    return Object.values(illum).filter((v) => v.isSunlit).length;
  }, [plan.sunlight.enabled, plan.elements, plan.building.floors, plan.windows, activeTab, solar]);

  const selectedElement = useMemo(
    () => plan.elements.find((e) => e.id === selectedElementId) ?? null,
    [plan.elements, selectedElementId],
  );

  const selectedWindow = useMemo(
    () => (plan.windows ?? []).find((w) => w.id === selectedWindowId) ?? null,
    [plan.windows, selectedWindowId],
  );

  const handleAddPreset = (preset: PresetDefinition, targetFloor: PlacementFloor) => {
    const newEl: PlacedElement = {
      id: `el-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      presetId: preset.id,
      label: preset.shortLabel,
      category: preset.category,
      floor: targetFloor,
      xMm: targetFloor === "lot" ? 910 : 0,
      yMm: targetFloor === "lot" ? Math.max(0, plan.land.depthMm - preset.defaultDepthMm - 600) : 0,
      widthMm: preset.defaultWidthMm,
      depthMm: preset.defaultDepthMm,
      rotationDeg: 0,
      params: getDefaultParamsForPreset(preset),
    };
    applyPlanChange((prev) => upsertElementWithSync(prev, newEl));
    setSelectedElementId(newEl.id);
    setSelectedWindowId(null);
    setEditElementOpen(true);
    showToast(`「${preset.name}」を追加しました`);
  };

  const handleAddWindow = (windowType: WindowType, targetFloor: FloorLevel) => {
    const spec =
      WINDOW_PRESETS.find((w) => w.type === windowType) ?? WINDOW_PRESETS[0];
    const fc = plan.building.floors[targetFloor];
    const newWin: PlacedWindow = {
      id: `win-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      floor: targetFloor,
      wallSide: "S",
      offsetAlongWallMm: Math.max(0, Math.round((fc.boundingWidthMm - spec.defaultWidthMm) / 2)),
      widthMm: Math.min(spec.defaultWidthMm, fc.boundingWidthMm),
      windowType,
      label: spec.shortLabel,
    };
    applyPlanChange((prev) => ({
      ...prev,
      windows: [...(prev.windows ?? []), newWin],
    }));
    setSelectedWindowId(newWin.id);
    setSelectedElementId(null);
    setEditWindowOpen(true);
    showToast(`「${spec.name}」を南壁に追加しました`);
  };

  const handleMoveElement = (elementId: string, nextXMm: number, nextYMm: number) => {
    applyPlanChange((prev) => {
      const target = prev.elements.find((e) => e.id === elementId);
      if (!target) return prev;
      if (target.xMm === nextXMm && target.yMm === nextYMm) return prev;
      return upsertElementWithSync(prev, {
        ...target,
        xMm: nextXMm,
        yMm: nextYMm,
      });
    });
  };

  const handleUpdateElement = (next: PlacedElement) => {
    applyPlanChange((prev) => upsertElementWithSync(prev, next));
  };

  const handleDeleteElement = (elementId: string) => {
    applyPlanChange((prev) => deleteElementWithSync(prev, elementId));
    setSelectedElementId(null);
    showToast("要素を削除しました");
  };

  const handleMoveWindow = (windowId: string, nextOffsetMm: number) => {
    applyPlanChange((prev) => ({
      ...prev,
      windows: (prev.windows ?? []).map((w) =>
        w.id === windowId ? { ...w, offsetAlongWallMm: nextOffsetMm } : w,
      ),
    }));
  };

  const handleUpdateWindow = (next: PlacedWindow) => {
    applyPlanChange((prev) => ({
      ...prev,
      windows: (prev.windows ?? []).map((w) => (w.id === next.id ? next : w)),
    }));
  };

  const handleDeleteWindow = (windowId: string) => {
    applyPlanChange((prev) => ({
      ...prev,
      windows: (prev.windows ?? []).filter((w) => w.id !== windowId),
    }));
    setSelectedWindowId(null);
    showToast("窓を削除しました");
  };

  const handleSaveOverwrite = async (title: string, isShared: boolean) => {
    if (!currentPlanId) return;
    setSaving(true);
    setSaveError(null);
    const res = await updatePlan(liff, currentPlanId, {
      title,
      isShared,
      planData: plan,
    });
    setSaving(false);
    if (!res.ok) {
      setSaveError(res.error.message);
      return;
    }
    setCurrentTitle(res.data.title);
    setCurrentIsShared(res.data.isShared);
    setCurrentShareToken(res.data.shareToken);
    setIsDirty(false);
    clearDraft();
    setSaveSheetOpen(false);
    showToast(`「${res.data.title}」を上書き保存しました`);
    refreshPlans();
  };

  const handleSaveNew = async (title: string, isShared: boolean) => {
    setSaving(true);
    setSaveError(null);
    const res = await createPlan(liff, {
      title,
      isShared,
      planData: plan,
    });
    setSaving(false);
    if (!res.ok) {
      setSaveError(res.error.message);
      return;
    }
    setCurrentPlanId(res.data.id);
    setCurrentTitle(res.data.title);
    setCurrentIsShared(res.data.isShared);
    setCurrentShareToken(res.data.shareToken);
    setIsDirty(false);
    clearDraft();
    setSaveSheetOpen(false);
    showToast(`「${res.data.title}」を新規保存しました`);
    refreshPlans();
  };

  const handleShareAction = async (token?: string | null, title?: string) => {
    const useToken = token ?? currentShareToken;
    const useTitle = title ?? currentTitle;
    if (!useToken) {
      setSaveError(null);
      setSaveSheetOpen(true);
      showToast("共有URLを発行するため先に保存してください");
      return;
    }
    const shareUrl = buildPlanShareUrl(useToken, liff);
    const liffShare = await sharePlanViaLineMiniApp(shareUrl, useTitle, liff);
    if (liffShare === "shared") {
      showToast("LINEトークへ共有しました");
      return;
    }
    if (liffShare === "cancelled") {
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("共有URLをコピーしました");
    } catch {
      window.prompt("以下の共有URLをコピーしてください", shareUrl);
    }
  };

  const handleTogglePlanShare = async (summary: FloorPlanSummary) => {
    const res = await updatePlan(liff, summary.id, { isShared: !summary.isShared });
    if (!res.ok) {
      showToast(res.error.message);
      return;
    }
    if (summary.id === currentPlanId) {
      setCurrentIsShared(res.data.isShared);
    }
    showToast(res.data.isShared ? "共有をONにしました" : "非公開にしました");
    refreshPlans();
  };

  const handleDeletePlan = async (planId: string) => {
    const res = await deletePlan(liff, planId);
    if (!res.ok) {
      showToast(res.error.message);
      return;
    }
    if (planId === currentPlanId) {
      setCurrentPlanId(null);
      setCurrentShareToken(null);
      setIsDirty(true);
    }
    showToast("プランを削除しました");
    refreshPlans();
  };

  const handleNewPlan = () => {
    setPlan(createDefaultFloorPlan());
    setCurrentPlanId(null);
    setCurrentTitle("新しい間取り案");
    setCurrentIsShared(true);
    setCurrentShareToken(null);
    setSelectedElementId(null);
    setSelectedWindowId(null);
    setIsDirty(false);
    clearDraft();
    showToast("新しい初期プランを作成しました");
  };

  const handleFocusIssue = (issue: ValidationIssue) => {
    const nextTab = issue.floor === "lot" ? "lot" : issue.floor === 2 ? "2" : "1";
    setActiveTab(nextTab);
    if (issue.elementIds.length > 0) {
      setSelectedElementId(issue.elementIds[0]);
      setEditElementOpen(true);
    }
  };

  const cycleSeason = () => {
    const order: SunlightSeason[] = [
      "winter_solstice",
      "equinox",
      "summer_solstice",
    ];
    const next = order[(order.indexOf(plan.sunlight.season) + 1) % order.length];
    applyPlanChange((prev) => ({
      ...prev,
      sunlight: { ...prev.sunlight, season: next },
    }));
  };

  const cycleTimeSlot = () => {
    const order: SunlightTimeSlot[] = ["morning", "noon", "afternoon"];
    const next = order[(order.indexOf(plan.sunlight.timeSlot) + 1) % order.length];
    applyPlanChange((prev) => ({
      ...prev,
      sunlight: { ...prev.sunlight, timeSlot: next },
    }));
  };

  const toggleSunlight = () => {
    applyPlanChange((prev) => ({
      ...prev,
      sunlight: { ...prev.sunlight, enabled: !prev.sunlight.enabled },
    }));
  };

  const activeFloorCfg = plan.building.floors[activeTab === "2" ? 2 : 1];

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-2.5 pt-2.5 pb-24">
        {/* Top App Bar */}
        <header className="mb-2.5 flex items-center justify-between gap-2 rounded-2xl border border-outline-variant/50 bg-surface-container-low px-3 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Layers className="h-4 w-4 shrink-0 text-primary" />
              <h1 className="truncate text-sm font-bold tracking-tight">
                {currentTitle}
              </h1>
              {isDirty ? (
                <Badge variant="tertiary" className="shrink-0">
                  未保存
                </Badge>
              ) : null}
            </div>
            <p className="truncate text-[10px] text-foreground/65">
              {liff.status === "ready"
                ? `${liff.displayName ?? "施主"} (${liff.isWebPreview ? "Webプレビュー・通常Web動作" : "LINEミニアプリ・未認証"})`
                : liff.status === "needs_login"
                  ? "LINEログインが必要です（外部ブラウザ）"
                  : liff.status === "error"
                    ? "LINEミニアプリ初期化エラー"
                    : "読み込み中..."}
            </p>
          </div>
          <Button
            type="button"
            variant="tonal"
            size="sm"
            onClick={() => setSiteSheetOpen(true)}
            className="shrink-0"
          >
            <Compass className="h-3.5 w-3.5" />
            敷地・形
          </Button>
        </header>

        {/* External Browser LINE Login Prompt (line_mini_app mode only) */}
        {liff.status === "needs_login" ? (
          <div className="mb-2.5 flex items-center justify-between gap-2 rounded-2xl border border-primary/40 bg-primary-container/35 px-3 py-2">
            <p className="text-[11px] font-medium text-on-primary-container">
              保存・共有を使うにはLINEアカウントでログインしてください。
            </p>
            <Button
              type="button"
              size="sm"
              variant="filled"
              onClick={() => void liff.login()}
              className="shrink-0"
            >
              LINEログイン
            </Button>
          </div>
        ) : null}

        {/* Auth / Allowlist / Init Error Banner */}
        {plansError || liff.errorMessage ? (
          <div
            role="alert"
            className="mb-2.5 rounded-2xl border border-error/40 bg-error-container/60 px-3 py-2 text-[11px] text-on-error-container"
          >
            {plansError ?? liff.errorMessage}
          </div>
        ) : null}

        {/* Area & Coverage Metrics Strip */}
        <section className="mb-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-xl border border-outline-variant/40 bg-surface-container px-2 py-1.5">
            <p className="text-[10px] text-foreground/65">延床面積</p>
            <p className="text-xs font-bold tabular-nums">
              {metrics.totalFloorAreaSqm}㎡
            </p>
            <p className="text-[10px] text-foreground/60 tabular-nums">
              {metrics.totalFloorAreaTsubo}坪
            </p>
          </div>
          <div className="rounded-xl border border-outline-variant/40 bg-surface-container px-2 py-1.5">
            <p className="text-[10px] text-foreground/65">建ぺい / 容積</p>
            <p className="text-xs font-bold tabular-nums">
              {metrics.buildingCoveragePct}% / {metrics.floorAreaRatioPct}%
            </p>
            <p className="text-[10px] text-foreground/60 tabular-nums">
              有効{metrics.effectiveSiteAreaSqm}㎡
            </p>
          </div>
          <button
            type="button"
            onClick={() => setValidationOpen(true)}
            className={`flex min-h-11 flex-col items-center justify-center rounded-xl border px-2 py-1.5 transition-colors cursor-pointer ${
              issues.length > 0
                ? "border-error/60 bg-error-container/50 text-on-error-container"
                : "border-primary/40 bg-primary-container/35 text-on-primary-container"
            }`}
          >
            <p className="text-[10px] opacity-80">整合チェック</p>
            <p className="inline-flex items-center gap-1 text-xs font-bold">
              {issues.length > 0 ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {issues.length}件
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  良好
                </>
              )}
            </p>
          </button>
        </section>

        {/* Sunlight Strip */}
        <section className="mb-2.5 flex flex-wrap items-center gap-1.5 rounded-2xl border border-outline-variant/40 bg-tertiary-container/40 p-2">
          <Button
            type="button"
            size="sm"
            variant={plan.sunlight.enabled ? "filled" : "outlined"}
            onClick={toggleSunlight}
            className="flex-1"
          >
            <Sun className="h-3.5 w-3.5" />
            日当たり{plan.sunlight.enabled ? "ON" : "OFF"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="tonal"
            onClick={cycleSeason}
            disabled={!plan.sunlight.enabled}
            className="flex-1"
          >
            {SEASON_LABELS[plan.sunlight.season]}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="tonal"
            onClick={cycleTimeSlot}
            disabled={!plan.sunlight.enabled}
            className="flex-1"
          >
            {TIME_LABELS[plan.sunlight.timeSlot]} {solar.altitudeDeg}°
          </Button>
          {plan.sunlight.enabled ? (
            <p className="w-full px-1 text-[10px] text-on-tertiary-container/85">
              {DIR_LABELS[plan.land.frontRoad.direction]}道路{" "}
              {(plan.land.frontRoad.widthMm / 1000).toFixed(1)}m / 後退{" "}
              {plan.land.frontRoad.setbackMm}mm ・ 北角{" "}
              {plan.land.orientation.northAngleDeg}°
              {activeTab !== "lot" ? ` ・ 日照室 ${sunlitCount}` : ""}
            </p>
          ) : null}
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
              <CardContent className="space-y-2.5 p-2.5">
                <FloorPlanCanvas
                  plan={plan}
                  activeTab={activeTab}
                  issues={issues}
                  selectedElementId={selectedElementId}
                  selectedWindowId={selectedWindowId}
                  onSelectElement={(el) => {
                    setSelectedElementId(el.id);
                    setSelectedWindowId(null);
                    setEditElementOpen(true);
                  }}
                  onMoveElement={handleMoveElement}
                  onSelectWindow={(win) => {
                    setSelectedWindowId(win.id);
                    setSelectedElementId(null);
                    setEditWindowOpen(true);
                  }}
                  onMoveWindow={handleMoveWindow}
                />

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="filled"
                    size="sm"
                    className="flex-1"
                    onClick={() => setAddSheetOpen(true)}
                  >
                    <Plus className="h-4 w-4" />
                    {activeTab === "lot" ? "車両を追加" : "部屋・設備・窓を追加"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Toast Notification */}
        {toastMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="fixed inset-x-0 bottom-20 z-50 mx-auto w-fit max-w-[90vw] rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background shadow-lg"
          >
            {toastMessage}
          </div>
        ) : null}

        {/* Sticky Bottom Action Bar */}
        <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-outline-variant/60 bg-surface-container-low/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-md items-center justify-between gap-1.5 px-2.5 py-2">
            <Button
              type="button"
              variant="outlined"
              size="sm"
              className="flex-1 px-2"
              onClick={() => {
                setPlansDrawerOpen(true);
                refreshPlans();
              }}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              一覧({plans.length}/{maxPlans})
            </Button>
            <Button
              type="button"
              variant="tonal"
              size="sm"
              className="flex-1 px-2"
              onClick={() => {
                setSaveError(null);
                setSaveSheetOpen(true);
              }}
            >
              <Save className="h-3.5 w-3.5" />
              保存
            </Button>
            <Button
              type="button"
              variant="filled"
              size="sm"
              className="flex-1 px-2"
              onClick={() => handleShareAction()}
            >
              <Share2 className="h-3.5 w-3.5" />
              共有
            </Button>
          </div>
        </footer>

        {/* Bottom Sheets */}
        <AddElementSheet
          open={addSheetOpen}
          onOpenChange={setAddSheetOpen}
          activeTab={activeTab}
          onAddPreset={handleAddPreset}
          onAddWindow={handleAddWindow}
        />

        <EditElementSheet
          open={editElementOpen}
          onOpenChange={setEditElementOpen}
          element={selectedElement}
          gridModuleMm={plan.gridModuleMm}
          onUpdate={handleUpdateElement}
          onDelete={handleDeleteElement}
        />

        <EditWindowSheet
          open={editWindowOpen}
          onOpenChange={setEditWindowOpen}
          windowItem={selectedWindow}
          floorConfig={activeFloorCfg}
          onUpdate={handleUpdateWindow}
          onDelete={handleDeleteWindow}
        />

        <SiteBuildingSheet
          open={siteSheetOpen}
          onOpenChange={setSiteSheetOpen}
          plan={plan}
          onChangePlan={(next) => applyPlanChange(() => next)}
        />

        <PlansDrawerSheet
          open={plansDrawerOpen}
          onOpenChange={setPlansDrawerOpen}
          plans={plans}
          maxPlans={maxPlans}
          currentPlanId={currentPlanId}
          loading={plansLoading}
          errorMessage={plansError}
          onSelectPlan={loadPlanById}
          onNewPlan={handleNewPlan}
          onToggleShare={handleTogglePlanShare}
          onCopyShareUrl={(p) => handleShareAction(p.shareToken, p.title)}
          onDeletePlan={handleDeletePlan}
        />

        <SavePlanSheet
          open={saveSheetOpen}
          onOpenChange={setSaveSheetOpen}
          currentPlanId={currentPlanId}
          initialTitle={currentTitle}
          initialIsShared={currentIsShared}
          planCount={plans.length}
          maxPlans={maxPlans}
          saving={saving}
          errorMessage={saveError}
          onSaveOverwrite={handleSaveOverwrite}
          onSaveNew={handleSaveNew}
        />

        <ValidationSheet
          open={validationOpen}
          onOpenChange={setValidationOpen}
          issues={issues}
          onFocusIssue={handleFocusIssue}
        />
      </div>
    </div>
  );
}
