"use client";

import React, { useState } from "react";
import { Save } from "lucide-react";
import { BottomSheet, BottomSheetContent } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";

export interface SavePlanSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPlanId: string | null;
  initialTitle: string;
  initialIsShared: boolean;
  planCount: number;
  maxPlans: number;
  saving: boolean;
  errorMessage: string | null;
  onSaveOverwrite: (title: string, isShared: boolean) => void;
  onSaveNew: (title: string, isShared: boolean) => void;
}

function SavePlanForm({
  currentPlanId,
  initialTitle,
  initialIsShared,
  planCount,
  maxPlans,
  saving,
  errorMessage,
  onSaveOverwrite,
  onSaveNew,
}: Omit<SavePlanSheetProps, "open" | "onOpenChange">) {
  const [title, setTitle] = useState(initialTitle);
  const [isShared, setIsShared] = useState(initialIsShared);

  const trimmedTitle = title.trim() || "新しい間取り案";
  const isAtLimit = planCount >= maxPlans;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <label
          htmlFor="plan-title-input"
          className="text-xs font-medium text-foreground/85"
        >
          プラン名
        </label>
        <input
          id="plan-title-input"
          type="text"
          value={title}
          maxLength={60}
          placeholder="例: 南玄関 LDK18帖プラン"
          onChange={(e) => setTitle(e.target.value)}
          className="min-h-11 w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm focus:border-primary focus:outline-none"
        />
      </div>

      <label className="flex min-h-11 items-center justify-between gap-2 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest px-3.5 py-2 cursor-pointer">
        <div>
          <p className="text-xs font-semibold">共有URLを有効にする</p>
          <p className="text-[10px] text-foreground/65">
            許可されたLINEアカウントのみ閲覧・コピー可能
          </p>
        </div>
        <input
          type="checkbox"
          checked={isShared}
          onChange={(e) => setIsShared(e.target.checked)}
          className="h-5 w-5 accent-primary"
        />
      </label>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-error/40 bg-error-container/60 p-3 text-xs text-on-error-container"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="space-y-2">
        {currentPlanId ? (
          <Button
            type="button"
            variant="filled"
            className="w-full"
            disabled={saving}
            onClick={() => onSaveOverwrite(trimmedTitle, isShared)}
          >
            <Save className="h-4 w-4" />
            {saving ? "保存中..." : "現在のプランに上書き保存"}
          </Button>
        ) : null}

        <Button
          type="button"
          variant={currentPlanId ? "tonal" : "filled"}
          className="w-full"
          disabled={saving || isAtLimit}
          onClick={() => onSaveNew(trimmedTitle, isShared)}
        >
          <Save className="h-4 w-4" />
          {saving
            ? "保存中..."
            : isAtLimit
              ? `新規保存（上限 ${maxPlans}件に達しています）`
              : `新規プランとして保存 (${planCount}/${maxPlans})`}
        </Button>
      </div>
    </div>
  );
}

export function SavePlanSheet({
  open,
  onOpenChange,
  ...rest
}: SavePlanSheetProps) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent
        title="間取りプランを保存"
        description={`保存上限: ${rest.planCount} / ${rest.maxPlans} 件（デフォルトで共有ON）`}
      >
        {open ? (
          <SavePlanForm
            key={`${rest.currentPlanId ?? "new"}-${rest.initialTitle}-${String(rest.initialIsShared)}`}
            {...rest}
          />
        ) : null}
      </BottomSheetContent>
    </BottomSheet>
  );
}
