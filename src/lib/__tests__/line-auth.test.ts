import { describe, expect, it } from "vitest";
import { parseAllowedLineUserIds, verifyLineRequest } from "../auth/line-auth";

describe("LINE Mini App allowlist and web preview auth", () => {
  it("parses comma-separated LINE user IDs", () => {
    const ids = parseAllowedLineUserIds("U111, U222 , ,U333");
    expect(ids.has("U111")).toBe(true);
    expect(ids.has("U222")).toBe(true);
    expect(ids.has("U333")).toBe(true);
    expect(ids.size).toBe(3);
  });

  it("allows normal web preview requests without LINE token when APP_RUNTIME_MODE=web_preview", async () => {
    const req = new Request("http://localhost/api/plans", {
      headers: {
        "x-web-preview-user-id": "web-preview-user",
        "x-web-preview-name": encodeURIComponent("Webプレビュー"),
      },
    });
    const result = await verifyLineRequest(
      req,
      {
        APP_RUNTIME_MODE: "web_preview",
        ALLOWED_LINE_USER_IDS: "*",
      },
      null,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.user.lineUserId).toBe("web-preview-user");
      expect(result.user.displayName).toBe("Webプレビュー");
      expect(result.user.authMode).toBe("web_preview");
      expect(result.user.isMock).toBe(true);
    }
  });

  it("allows mock user when listed in ALLOWED_LINE_USER_IDS", async () => {
    const req = new Request("http://localhost/api/plans", {
      headers: {
        authorization: "Bearer mock-id-token",
        "x-mock-line-user-id": "Uallowed123",
      },
    });
    const result = await verifyLineRequest(
      req,
      {
        NEXT_PUBLIC_LIFF_MOCK: "true",
        ALLOWED_LINE_USER_IDS: "Uallowed123",
      },
      null,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.user.lineUserId).toBe("Uallowed123");
      expect(result.user.isMock).toBe(true);
    }
  });

  it("rejects mock user not on allowlist with 403", async () => {
    const req = new Request("http://localhost/api/plans", {
      headers: {
        authorization: "Bearer mock-id-token",
        "x-mock-line-user-id": "Ublocked999",
      },
    });
    const result = await verifyLineRequest(
      req,
      {
        NEXT_PUBLIC_LIFF_MOCK: "true",
        ALLOWED_LINE_USER_IDS: "Uallowed123",
      },
      null,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(403);
    }
  });

  it("enforces bearer ID token and LINE_MINI_APP_CHANNEL_ID in line_mini_app mode", async () => {
    const noTokenReq = new Request("http://localhost/api/plans");
    const noTokenRes = await verifyLineRequest(
      noTokenReq,
      {
        APP_RUNTIME_MODE: "line_mini_app",
        LINE_MINI_APP_CHANNEL_ID: "2000000001",
        ALLOWED_LINE_USER_IDS: "Uowner",
      },
      null,
    );
    expect(noTokenRes.ok).toBe(false);
    if (!noTokenRes.ok) {
      expect(noTokenRes.status).toBe(401);
    }

    const withTokenReq = new Request("http://localhost/api/plans", {
      headers: {
        authorization: "Bearer fake-token",
      },
    });
    const noChannelRes = await verifyLineRequest(
      withTokenReq,
      {
        APP_RUNTIME_MODE: "line_mini_app",
        ALLOWED_LINE_USER_IDS: "Uowner",
      },
      null,
    );
    expect(noChannelRes.ok).toBe(false);
    if (!noChannelRes.ok) {
      expect(noChannelRes.status).toBe(500);
    }
  });
});
