"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  initLineMiniAppSession,
  type LineMiniAppState,
} from "@/lib/line-mini-app/client";

const initialState: LineMiniAppState = {
  status: "loading",
  appMode: "web_preview",
  isWebPreview: true,
  isInLineClient: false,
  miniAppLiffId: "",
  userId: null,
  displayName: null,
  pictureUrl: null,
  idToken: null,
  errorMessage: null,
  login: async () => {},
};

const LineMiniAppContext = createContext<LineMiniAppState>(initialState);

export function LineMiniAppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LineMiniAppState>(initialState);

  useEffect(() => {
    let cancelled = false;

    initLineMiniAppSession()
      .then((nextState) => {
        if (!cancelled) {
          setState(nextState);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          const message =
            error instanceof Error
              ? error.message
              : "LINEミニアプリの初期化に失敗しました。";
          setState({
            ...initialState,
            status: "error",
            appMode: "line_mini_app",
            isWebPreview: false,
            errorMessage: message,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <LineMiniAppContext.Provider value={state}>
      {children}
    </LineMiniAppContext.Provider>
  );
}

export function useLineMiniApp(): LineMiniAppState {
  return useContext(LineMiniAppContext);
}
