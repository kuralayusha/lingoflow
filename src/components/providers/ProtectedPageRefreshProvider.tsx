"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

type Ctx = {
  /** Increments when the same tab is clicked again; data pages use it as a dependency. */
  refreshNonce: number;
  /** No full reload: nonce for RSC refresh + client refetch. */
  triggerPageRefresh: () => void;
};

const ProtectedPageRefreshContext = createContext<Ctx | null>(null);

export function ProtectedPageRefreshProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [refreshNonce, setRefreshNonce] = useState(0);

  const triggerPageRefresh = useCallback(() => {
    setRefreshNonce((n) => n + 1);
    router.refresh();
  }, [router]);

  return (
    <ProtectedPageRefreshContext.Provider
      value={{ refreshNonce, triggerPageRefresh }}
    >
      {children}
    </ProtectedPageRefreshContext.Provider>
  );
}

export function useProtectedPageRefresh(): Ctx {
  const ctx = useContext(ProtectedPageRefreshContext);
  if (!ctx) {
    throw new Error(
      "useProtectedPageRefresh can only be used inside ProtectedPageRefreshProvider.",
    );
  }
  return ctx;
}
