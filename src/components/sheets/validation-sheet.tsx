"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, ChevronRight } from "lucide-react";
import { BottomSheet, BottomSheetContent } from "@/components/ui/bottom-sheet";
import type { ValidationIssue } from "@/lib/plan-validation";

export interface ValidationSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  issues: ReadonlyArray<ValidationIssue>;
  onFocusIssue?: (issue: ValidationIssue) => void;
}

export function ValidationSheet({
  open,
  onOpenChange,
  issues,
  onFocusIssue,
}: ValidationSheetProps) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent
        title={`整合性チェック (${issues.length}件)`}
        description="重なり・はみ出し・セットバック・共用部分・階段連動の注意項目を確認できます"
      >
        {issues.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-primary-container/25 py-8 text-center">
            <CheckCircle2 className="h-7 w-7 text-primary" />
            <p className="text-xs font-bold text-primary">
              整合性の問題はありません
            </p>
            <p className="text-[11px] text-foreground/70">
              建物・部屋・車両・セットバックの配置はすべて良好です。
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {issues.map((issue) => (
              <button
                key={issue.id}
                type="button"
                onClick={() => {
                  onFocusIssue?.(issue);
                  onOpenChange(false);
                }}
                className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                  issue.severity === "error"
                    ? "border-error/50 bg-error-container/45 text-on-error-container"
                    : "border-amber-500/50 bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100"
                }`}
              >
                <div className="flex min-w-0 items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-snug">
                      {issue.message}
                    </p>
                    <p className="text-[10px] opacity-75">
                      対象タブ:{" "}
                      {issue.floor === "lot" ? "敷地・車" : `${issue.floor}階`}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
              </button>
            ))}
          </div>
        )}
      </BottomSheetContent>
    </BottomSheet>
  );
}
