# Team-Level Rules

> This team's affirmed practices and corrections. Loaded after `org.md` as
> strict-additive guidance.

## Way of Working

- Use AWS AI-DLC V2 (`mvp` scope for Cycle 1) with human approval gates respected at every active stage.
- Work on feature branches per Unit/task when collaborating; keep commits scoped and traceable to `<intent>` and `<unit>`.

## Walking Skeleton

- Cycle 1 starts with the Next.js + OpenNext + Cloudflare D1 + LIFF Mock + MD3 320px shell verified end-to-end before adding complex editors.

## Testing Posture

- Write Vitest unit tests for pure domain math (grid snapping, area/tsubo/jo conversion, road setback, simplified sunlight vectors, LINE allowlist logic) alongside feature implementation.
- Required verification before every Unit checkpoint or PR: `pnpm typecheck && pnpm lint && pnpm test`.

## Guard Policy

Mode: off

## Deployment

- Target runtime is Cloudflare Workers via `@opennextjs/cloudflare` (`pnpm cf:build` must succeed without Node-only runtime errors).

## Code Style

- TypeScript `strict: true` — avoid `any` and non-null assertions without explicit guards.
- Mobile-first `320px` UI using Material Design 3 tonal palette (`globals.css`), Tailwind CSS v4, and shadcn/ui primitives (`src/components/ui/`).

## Forbidden

- NEVER introduce horizontal overflow (`scrollWidth > clientWidth`) on a `320px` viewport.
- NEVER store raw secrets (`LINE_CHANNEL_ID`, real tokens) in committed files; use `.dev.vars` / Cloudflare Worker secrets.
- NEVER mark an AI-DLC approval gate `[x]` without explicit human confirmation.

## Mandated

- ALWAYS keep interactive touch targets at least `44x44px` (`min-h-11` / `h-11`).
- ALWAYS preserve Japanese domain terminology (`坪`, `帖`, `尺モジュール`, `セットバック`, `共用部分`) in user-facing UI.

## Corrections

<!-- Self-learning loop appends here. -->
