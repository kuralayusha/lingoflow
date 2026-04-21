import type { LearnerAnalysisJson } from "@/lib/learner-analysis";

/** v1 önbellek satırı — yeniden AI analizi ile v2 grammarContract üretilebilir */
export function learnerNeedsGrammarUpgrade(
  analysis: LearnerAnalysisJson,
): boolean {
  if (analysis.inputType !== "word") return false;
  const ext = analysis as LearnerAnalysisJson & {
    grammarSchemaVersion?: number;
    grammarContract?: unknown;
  };
  if (ext.grammarContract) return false;
  if (ext.grammarSchemaVersion === 2) return false;
  return true;
}
