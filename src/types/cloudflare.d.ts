/// <reference types="@cloudflare/workers-types" />

declare global {
  interface CloudflareEnv {
    DB?: D1Database;
    NEXT_PUBLIC_LIFF_ID?: string;
    NEXT_PUBLIC_LIFF_MOCK?: string;
    LINE_CHANNEL_ID?: string;
    ALLOWED_LINE_USER_IDS?: string;
    MAX_PLANS_PER_USER?: string;
  }
}

export {};
