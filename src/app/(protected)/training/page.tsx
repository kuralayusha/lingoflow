"use client";

import { TrainingPageContent } from "@/components/app/TrainingPageContent";
import { useProtectedPageRefresh } from "@/components/providers/ProtectedPageRefreshProvider";

export default function TrainingPage() {
  const { refreshNonce } = useProtectedPageRefresh();
  return (
    <div className="mx-auto min-w-0 max-w-6xl" key={refreshNonce}>
      <TrainingPageContent />
    </div>
  );
}
