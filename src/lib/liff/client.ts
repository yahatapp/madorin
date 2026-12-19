export interface LiffAuthState {
  status: "loading" | "ready" | "error";
  isMock: boolean;
  isInClient: boolean;
  userId: string | null;
  displayName: string | null;
  pictureUrl: string | null;
  idToken: string | null;
  errorMessage: string | null;
}

export const MOCK_LINE_USER_ID =
  process.env.NEXT_PUBLIC_LIFF_MOCK_USER_ID || "U0000000000000000000000000000mock";

export const MOCK_LINE_DISPLAY_NAME =
  process.env.NEXT_PUBLIC_LIFF_MOCK_NAME || "テスト施主";

export function isLiffMockMode(): boolean {
  if (process.env.NEXT_PUBLIC_LIFF_MOCK === "true") {
    return true;
  }
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID;
  return !liffId || liffId.trim().length === 0;
}

export async function initLiffSession(): Promise<LiffAuthState> {
  if (isLiffMockMode()) {
    return {
      status: "ready",
      isMock: true,
      isInClient: false,
      userId: MOCK_LINE_USER_ID,
      displayName: MOCK_LINE_DISPLAY_NAME,
      pictureUrl: null,
      idToken: "mock-id-token",
      errorMessage: null,
    };
  }

  const liffId = process.env.NEXT_PUBLIC_LIFF_ID!;
  const liffModule = await import("@line/liff");
  const liff = liffModule.default;

  await liff.init({ liffId });

  if (!liff.isLoggedIn()) {
    liff.login();
    return {
      status: "loading",
      isMock: false,
      isInClient: liff.isInClient(),
      userId: null,
      displayName: null,
      pictureUrl: null,
      idToken: null,
      errorMessage: null,
    };
  }

  const [profile, idToken] = await Promise.all([
    liff.getProfile(),
    Promise.resolve(liff.getIDToken()),
  ]);

  return {
    status: "ready",
    isMock: false,
    isInClient: liff.isInClient(),
    userId: profile.userId,
    displayName: profile.displayName,
    pictureUrl: profile.pictureUrl ?? null,
    idToken: idToken ?? null,
    errorMessage: null,
  };
}
