import { Suspense } from "react";
import { MadoriShell } from "@/components/madori-shell";

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-xs text-foreground/70">
          間取りプランナーを読み込み中...
        </div>
      }
    >
      <MadoriShell />
    </Suspense>
  );
}
