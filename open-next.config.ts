import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({
  // MVP uses standard Cloudflare Workers runtime + D1 via getCloudflareContext.
  // Add R2 incremental cache override here when scaling ISR/static caching.
});
