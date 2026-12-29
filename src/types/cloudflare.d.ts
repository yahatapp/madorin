/// <reference types="@cloudflare/workers-types" />

export type AppRuntimeMode = "web_preview" | "line_mini_app";

declare global {
  interface CloudflareEnv {
    ASSETS?: Fetcher;
    DB?: D1Database;
    APP_RUNTIME_MODE?: AppRuntimeMode | string;
    LINE_MINI_APP_LIFF_ID?: string;
    LINE_MINI_APP_CHANNEL_ID?: string;
    NEXT_PUBLIC_LIFF_ID?: string;
    NEXT_PUBLIC_LIFF_MOCK?: string;
    LINE_CHANNEL_ID?: string;
    ALLOWED_LINE_USER_IDS?: string;
    MAX_PLANS_PER_USER?: string;
  }
}

export {};
