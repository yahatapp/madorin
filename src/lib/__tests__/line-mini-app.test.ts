import { describe, expect, it } from "vitest";
import { buildPlanShareUrl } from "../line-mini-app/client";

describe("LINE Mini App share URL helper", () => {
  it("builds miniapp.line.me permanent link in line_mini_app mode", () => {
    const url = buildPlanShareUrl("abc123token", {
      appMode: "line_mini_app",
      miniAppLiffId: "2001234567-AbCdEfGh",
    });
    expect(url).toBe("https://miniapp.line.me/2001234567-AbCdEfGh/share/abc123token");
  });

  it("builds ordinary origin URL in web_preview mode", () => {
    const url = buildPlanShareUrl(
      "abc123token",
      {
        appMode: "web_preview",
        miniAppLiffId: "2001234567-AbCdEfGh",
      },
      "https://preview.madorin.workers.dev",
    );
    expect(url).toBe("https://preview.madorin.workers.dev/share/abc123token");
  });
});
