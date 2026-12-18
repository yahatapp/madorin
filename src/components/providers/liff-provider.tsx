"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { initLiffSession, type LiffAuthState } from "@/lib/liff/client";

const initialState: LiffAuthState = {
  status: "loading",
  isMock: false,
  isInClient: false,
  userId: null,
  displayName: null,
  pictureUrl: null,
  idToken: null,
  errorMessage: null,
};

const LiffContext = createContext<LiffAuthState>(initialState);

export function LiffProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LiffAuthState>(initialState);

  useEffect(() => {
    let cancelled = false;

    initLiffSession()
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
              : "LIFFの初期化に失敗しました。";
          setState({
            ...initialState,
            status: "error",
            errorMessage: message,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return <LiffContext.Provider value={state}>{children}</LiffContext.Provider>;
}

export function useLiff(): LiffAuthState {
  return useContext(LiffContext);
}
