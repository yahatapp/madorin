# Project-Level Rules

> Project-specific specialisation and corrections. Loaded after `org.md` and
> `team.md` as strict-additive guidance.

## Way of Working

- Project: LINE LIFF 間取り検討アプリ (`madori-liff`).
- Cycle 1 targets the full MVP scope (`mvp` profile, 20/30 stages, Standard depth) in `/home/antigravity/madori-liff`.

## Walking Skeleton

- Initial Walking Skeleton includes `src/types/floor-plan.ts`, `src/config/presets.ts`, `src/lib/sunlight.ts`, `src/db/schema.ts`, `src/lib/auth/line-auth.ts`, `src/app/api/plans/route.ts`, and `src/components/madori-shell.tsx`.

## Testing Posture

- Pure geometry/domain helpers in `src/lib/` and `src/config/` must have deterministic Vitest unit tests.
- Workers compatibility verified via `pnpm build && pnpm cf:build`.

## Guard Policy

<!-- Inherited from team.md / active intent scope. -->

## Deployment

- Host on Cloudflare Workers using OpenNext (`wrangler.jsonc`, `open-next.config.ts`).
- Database: Cloudflare D1 (`DB` binding) managed via Drizzle ORM (`drizzle/migrations/`).

## Code Style

- Represent all physical dimensions internally as integer millimeters (`mm`) in `FloorPlanDocument` to avoid floating-point drift when snapping to `455mm` / `910mm` modules.
- UI follows Material Design 3 tonal surfaces (`--surface-container-*`) + Tailwind v4 + shadcn/ui.

## Tech Stack

- Frontend: Next.js 16 (App Router, client-centric SPA workflow), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), Lucide icons, `@line/liff`.
- Backend/Edge: Next.js Route Handlers compiled by `@opennextjs/cloudflare` running on Cloudflare Workers (`nodejs_compat`).
- Database: Cloudflare D1 + Drizzle ORM (`users`, `allowed_users`, `floor_plans`).

## Decided

- DECIDED: Use Cloudflare D1 + Drizzle ORM instead of Supabase for single-platform Workers deployment (User choice, Pre-Cycle 1, 2026-12-14).
- DECIDED: Use `@opennextjs/cloudflare` for Next.js Route Handlers + SPA on Cloudflare Workers with Tailwind v4 + shadcn/ui MD3 theme (User choice, Pre-Cycle 1, 2026-12-14).
- DECIDED: Enforce LINE account ID allowlist (`ALLOWED_LINE_USER_IDS` + D1 `allowed_users`) and limit each user to 5 saved plans with `isShared = true` by default (MVP requirement, 2026-12-14).

## Forbidden

- NEVER use Node-only filesystem or native binary modules inside Next.js runtime routes that Cloudflare Workers `nodejs_compat` cannot bundle.
- NEVER exceed `MAX_PLANS_PER_USER = 5` saved plans per `ownerLineUserId`.
- NEVER default newly created plans to `isShared = false` (default must remain `true`).

## Mandated

- ALWAYS run `verifyLineRequest()` (ID token verification + allowlist check) on authenticated plan mutation/list endpoints.
- ALWAYS support `NEXT_PUBLIC_LIFF_MOCK=true` so local 320px UI testing works without the LINE client.

## Corrections

<!-- Project-specific corrections from human feedback. -->
