import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig(({ mode, isPreview }) => {
  const isWebPreview =
    Boolean(isPreview) || mode === "development" || mode === "preview";

  return {
    worker: defineWorker({
      name: "madorin",
      entrypoint: "vinext/server/fetch-handler",
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat", "global_fetch_strictly_public"],
      observability: {
        enabled: true,
      },
      domains: [
        {
          hostname: "madorin.yahatapp.dev",
          production: true,
          previews: true,
        },
      ],
      workersDev: true,
      previewUrls: true,
      assets: {
        htmlHandling: "none",
        notFoundHandling: "none",
        runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
      },
      env: {
        ASSETS: bindings.assets(),
        DB: bindings.d1({
          id: "93fc51f8-6786-48d4-b4bd-c44149e10fa4",
          name: "madorin-db",
        }),
        APP_RUNTIME_MODE: bindings.text(
          isWebPreview ? "web_preview" : "line_mini_app",
        ),
        LINE_MINI_APP_LIFF_ID: bindings.text(
          process.env.LINE_MINI_APP_LIFF_ID ??
            process.env.NEXT_PUBLIC_LINE_MINI_APP_LIFF_ID ??
            process.env.NEXT_PUBLIC_LIFF_ID ??
            "",
        ),
        LINE_MINI_APP_CHANNEL_ID: bindings.text(
          process.env.LINE_MINI_APP_CHANNEL_ID ??
            process.env.LINE_CHANNEL_ID ??
            "",
        ),
        ALLOWED_LINE_USER_IDS: bindings.text(
          isWebPreview ? "*" : (process.env.ALLOWED_LINE_USER_IDS ?? ""),
        ),
        MAX_PLANS_PER_USER: bindings.text(
          process.env.MAX_PLANS_PER_USER ?? "5",
        ),
      },
    }),
  };
});
