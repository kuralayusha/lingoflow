import { FlashcardSessionView } from "@/components/app/FlashcardSessionView";
import { I18nLoadingFallback } from "@/components/app/I18nLoadingFallback";
import { Suspense } from "react";

export default function FlashcardSessionPage() {
  return (
    <Suspense fallback={<I18nLoadingFallback />}>
      <FlashcardSessionView />
    </Suspense>
  );
}
