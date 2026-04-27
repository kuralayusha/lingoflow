import { QuizSessionView } from "@/components/app/QuizSessionView";
import { I18nLoadingFallback } from "@/components/app/I18nLoadingFallback";
import { Suspense } from "react";

export default function QuizSessionPage() {
  return (
    <Suspense fallback={<I18nLoadingFallback />}>
      <QuizSessionView />
    </Suspense>
  );
}
