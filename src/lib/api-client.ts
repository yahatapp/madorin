import type { LineMiniAppState } from "@/lib/line-mini-app/client";
import type {
  FloorPlanDetail,
  FloorPlanDocument,
  FloorPlanSummary,
} from "@/types/floor-plan";

export interface ApiError {
  status: number;
  message: string;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export interface ListPlansResponse {
  user: {
    lineUserId: string;
    displayName: string;
    pictureUrl: string | null;
    authMode?: "web_preview" | "line_mini_app";
    isMock: boolean;
  };
  maxPlans: number;
  plans: FloorPlanSummary[];
}

export interface CreatePlanResponse {
  id: string;
  title: string;
  shareToken: string;
  isShared: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SharedPlanResponse {
  id: string;
  title: string;
  shareToken: string;
  ownerDisplayName: string;
  isOwner: boolean;
  planData: FloorPlanDocument;
  updatedAt: string;
}

function buildAuthHeaders(session: LineMiniAppState): HeadersInit {
  const headers: Record<string, string> = {};
  if (session.isWebPreview) {
    if (session.userId) {
      headers["x-web-preview-user-id"] = session.userId;
    }
    if (session.displayName) {
      headers["x-web-preview-name"] = encodeURIComponent(session.displayName);
    }
    return headers;
  }
  if (session.idToken) {
    headers["Authorization"] = `Bearer ${session.idToken}`;
  }
  return headers;
}

async function requestJson<T>(
  url: string,
  session: LineMiniAppState,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        ...buildAuthHeaders(session),
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });

    const payload = (await response.json().catch(() => null)) as
      | (T & { error?: string })
      | null;

    if (!response.ok) {
      return {
        ok: false,
        error: {
          status: response.status,
          message:
            payload?.error ||
            `通信エラーが発生しました（HTTP ${response.status}）。`,
        },
      };
    }

    return { ok: true, data: payload as T };
  } catch (error) {
    return {
      ok: false,
      error: {
        status: 0,
        message:
          error instanceof Error
            ? `ネットワークエラー: ${error.message}`
            : "ネットワークエラーが発生しました。",
      },
    };
  }
}

export function listPlans(session: LineMiniAppState): Promise<ApiResult<ListPlansResponse>> {
  return requestJson<ListPlansResponse>("/api/plans", session);
}

export function getPlan(session: LineMiniAppState, id: string): Promise<ApiResult<FloorPlanDetail>> {
  return requestJson<FloorPlanDetail>(`/api/plans/${encodeURIComponent(id)}`, session);
}

export function createPlan(
  session: LineMiniAppState,
  input: { title: string; isShared: boolean; planData: FloorPlanDocument },
): Promise<ApiResult<CreatePlanResponse>> {
  return requestJson<CreatePlanResponse>("/api/plans", session, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updatePlan(
  session: LineMiniAppState,
  id: string,
  input: { title?: string; isShared?: boolean; planData?: FloorPlanDocument },
): Promise<ApiResult<FloorPlanDetail>> {
  return requestJson<FloorPlanDetail>(`/api/plans/${encodeURIComponent(id)}`, session, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function deletePlan(
  session: LineMiniAppState,
  id: string,
): Promise<ApiResult<{ deleted: boolean; id: string }>> {
  return requestJson<{ deleted: boolean; id: string }>(
    `/api/plans/${encodeURIComponent(id)}`,
    session,
    { method: "DELETE" },
  );
}

export function getSharedPlan(
  session: LineMiniAppState,
  token: string,
): Promise<ApiResult<SharedPlanResponse>> {
  return requestJson<SharedPlanResponse>(`/api/share/${encodeURIComponent(token)}`, session);
}

export function cloneSharedPlan(
  session: LineMiniAppState,
  token: string,
  title?: string,
): Promise<ApiResult<CreatePlanResponse>> {
  return requestJson<CreatePlanResponse>(
    `/api/share/${encodeURIComponent(token)}/clone`,
    session,
    {
      method: "POST",
      body: JSON.stringify(title ? { title } : {}),
    },
  );
}
