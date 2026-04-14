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
  /** Aynı sekmede tekrar tıklanınca artar; veri çeken sayfalar bunu bağımlılıkta kullanır. */
  refreshNonce: number;
  /** Tam sayfa yenileme yok: RSC yenileme + istemci yeniden fetch için nonce. */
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
      "useProtectedPageRefresh yalnızca ProtectedPageRefreshProvider içinde kullanılabilir.",
    );
  }
  return ctx;
}
