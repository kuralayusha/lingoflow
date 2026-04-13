import { FlashcardSessionView } from "@/components/app/FlashcardSessionView";
import { Suspense } from "react";

export default function FlashcardSessionPage() {
  return (
    <Suspense
      fallback={
        <div className="text-on-surface-variant flex min-h-[40vh] items-center justify-center">
          Yükleniyor…
        </div>
      }
    >
      <FlashcardSessionView />
    </Suspense>
  );
}
