import { describe, expect, it } from "vitest";
import { parseAllowedLineUserIds, verifyLineRequest } from "../auth/line-auth";

describe("LINE allowlist and mock auth", () => {
  it("parses comma-separated LINE user IDs", () => {
    const ids = parseAllowedLineUserIds("U111, U222 , ,U333");
    expect(ids.has("U111")).toBe(true);
    expect(ids.has("U222")).toBe(true);
    expect(ids.has("U333")).toBe(true);
    expect(ids.size).toBe(3);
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
});
