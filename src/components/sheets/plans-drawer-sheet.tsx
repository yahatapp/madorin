"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  FilePlus2,
  FolderOpen,
  Lock,
  Share2,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BottomSheet, BottomSheetContent } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import type { FloorPlanSummary } from "@/types/floor-plan";

export interface PlansDrawerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plans: FloorPlanSummary[];
  maxPlans: number;
  currentPlanId: string | null;
  loading: boolean;
  errorMessage: string | null;
  onSelectPlan: (planId: string) => void;
  onNewPlan: () => void;
  onToggleShare: (plan: FloorPlanSummary) => void;
  onCopyShareUrl: (plan: FloorPlanSummary) => void;
  onDeletePlan: (planId: string) => void;
}

export function PlansDrawerSheet({
  open,
  onOpenChange,
  plans,
  maxPlans,
  currentPlanId,
  loading,
  errorMessage,
  onSelectPlan,
  onNewPlan,
  onToggleShare,
  onCopyShareUrl,
  onDeletePlan,
}: PlansDrawerSheetProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setConfirmDeleteId(null);
        onOpenChange(next);
      }}
    >
      <BottomSheetContent
        title={`保存プラン一覧 (${plans.length}/${maxPlans})`}
        description="1ユーザーあたり最大5件まで保存できます。共有ONのプランはURLで共有できます。"
      >
        <div className="space-y-3">
          <Button
            type="button"
            variant="tonal"
            className="w-full"
            onClick={() => {
              onNewPlan();
              onOpenChange(false);
            }}
          >
            <FilePlus2 className="h-4 w-4" />
            新しい初期プランを作成
          </Button>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-2xl border border-error/40 bg-error-container/60 p-3 text-xs text-on-error-container"
            >
              {errorMessage}
            </div>
          ) : null}

          {loading ? (
            <p className="py-6 text-center text-xs text-foreground/65">
              プラン一覧を読み込み中...
            </p>
          ) : plans.length === 0 && !errorMessage ? (
            <div className="rounded-2xl border border-dashed border-outline-variant p-5 text-center text-xs text-foreground/70">
              保存済みのプランはまだありません。「保存」ボタンから最初のプランを保存できます。
            </div>
          ) : (
            <div className="space-y-2.5">
              {plans.map((p) => {
                const isCurrent = p.id === currentPlanId;
                const isConfirmingDelete = confirmDeleteId === p.id;
                const updatedLabel = new Date(p.updatedAt).toLocaleString("ja-JP", {
                  month: "numeric",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                });

                return (
                  <div
                    key={p.id}
                    className={`space-y-2 rounded-2xl border p-3 ${
                      isCurrent
                        ? "border-primary bg-primary-container/20"
                        : "border-outline-variant/60 bg-surface-container-lowest"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-bold">
                            {p.title}
                          </span>
                          {isCurrent ? (
                            <Badge variant="primary">編集中</Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[10px] text-foreground/60">
                          更新: {updatedLabel}
                        </p>
                      </div>
                      <Badge variant={p.isShared ? "primary" : "outline"}>
                        {p.isShared ? (
                          <>
                            <Share2 className="h-3 w-3" /> 共有ON
                          </>
                        ) : (
                          <>
                            <Lock className="h-3 w-3" /> 非公開
                          </>
                        )}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={isCurrent ? "tonal" : "filled"}
                        onClick={() => {
                          onSelectPlan(p.id);
                          onOpenChange(false);
                        }}
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        開く
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outlined"
                        onClick={() => onToggleShare(p)}
                      >
                        {p.isShared ? "非公開にする" : "共有ONにする"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outlined"
                        disabled={!p.isShared}
                        onClick={() => onCopyShareUrl(p)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        共有URL
                      </Button>
                      {isConfirmingDelete ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="filled"
                          className="bg-error text-error-foreground"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeletePlan(p.id);
                          }}
                        >
                          <Check className="h-3.5 w-3.5" />
                          削除確定
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="icon"
                          variant="outlined"
                          aria-label={`${p.title}を削除`}
                          className="border-error/60 text-error"
                          onClick={() => setConfirmDeleteId(p.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </BottomSheetContent>
    </BottomSheet>
  );
}
