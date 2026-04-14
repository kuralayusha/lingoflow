"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

type AppChromeContextValue = {
  suppressTopBarSearch: boolean;
  setSuppressTopBarSearch: Dispatch<SetStateAction<boolean>>;
};

const AppChromeContext = createContext<AppChromeContextValue | null>(null);

export function AppChromeProvider({ children }: { children: ReactNode }) {
  const [suppressTopBarSearch, setSuppressTopBarSearch] = useState(false);
  const value = useMemo(
    () => ({ suppressTopBarSearch, setSuppressTopBarSearch }),
    [suppressTopBarSearch],
  );
  return (
    <AppChromeContext.Provider value={value}>{children}</AppChromeContext.Provider>
  );
}

export function useAppChrome(): AppChromeContextValue {
  const ctx = useContext(AppChromeContext);
  if (!ctx) {
    throw new Error("useAppChrome must be used within AppChromeProvider");
  }
  return ctx;
}
