import type { TranslateContentType } from "@/lib/translate-prompts/types";
import type { TranslateSkillId } from "./skills";
import { formatSkillUiSectionLogLabels } from "./ui-sections";

const PREFIX = "[multi_agent]";

function skillSectionsLabel(
  skill: TranslateSkillId,
  contentType: TranslateContentType,
): string {
  const labels = formatSkillUiSectionLogLabels(skill, contentType);
  return labels.length > 0 ? labels.join(", ") : "—";
}

function formatAgentWithSections(
  skill: TranslateSkillId,
  contentType: TranslateContentType,
): string {
  return `${skill} (${skillSectionsLabel(skill, contentType)})`;
}

/** Chef finished: classify / skill plan (no UI sections). */
export function logMultiAgentChefPlan(args: {
  contentType: TranslateContentType;
  sourceLang: string;
  skills: readonly TranslateSkillId[];
  path?: "text" | "photo";
}): void {
  const path = args.path ?? "text";
  console.info(
    `${PREFIX} chef (classify / content_type / skills plan) path=${path} content_type=${args.contentType} source_lang=${args.sourceLang}`,
  );
  console.info(
    `${PREFIX} plan skills=[${args.skills.join(", ")}] → ${args.skills
      .map((s) => formatAgentWithSections(s, args.contentType))
      .join("; ")}`,
  );
  for (const skill of args.skills) {
    const sections = formatSkillUiSectionLogLabels(skill, args.contentType);
    console.info(
      `${PREFIX} skill=${skill} sections=[${sections.join(", ")}]`,
    );
  }
}

export function logMultiAgentSkillStart(
  skill: TranslateSkillId,
  contentType: TranslateContentType,
): void {
  const sections = formatSkillUiSectionLogLabels(skill, contentType);
  console.info(
    `${PREFIX} skill_start skill=${skill} sections=[${sections.join(", ")}]`,
  );
}

export function logMultiAgentSkillResult(
  skill: TranslateSkillId,
  contentType: TranslateContentType,
  ok: boolean,
  error?: string,
): void {
  const sections = formatSkillUiSectionLogLabels(skill, contentType);
  const err = !ok && error ? ` error=${error}` : "";
  console.info(
    `${PREFIX} skill_result skill=${skill} ok=${ok} sections=[${sections.join(", ")}]${err}`,
  );
}

/** End-of-request summary: agents called with their UI sections. */
export function logMultiAgentAgentsSummary(args: {
  contentType: TranslateContentType;
  skills: readonly TranslateSkillId[];
  skillOk?: Record<string, boolean>;
  path?: "text" | "photo";
  extractedLen?: number;
}): void {
  const path = args.path ?? "text";
  const agents = args.skills
    .map((s) => formatAgentWithSections(s, args.contentType))
    .join(", ");
  console.info(`${PREFIX} agents: ${agents}`);
  console.info(
    JSON.stringify({
      event:
        path === "photo"
          ? "translate_multi_agent_photo"
          : "translate_multi_agent",
      content_type: args.contentType,
      skills: [...args.skills],
      agents: args.skills.map((skill) => ({
        skill,
        sections: formatSkillUiSectionLogLabels(skill, args.contentType),
        ...(args.skillOk ? { ok: args.skillOk[skill] ?? false } : {}),
      })),
      ...(args.skillOk ? { skill_ok: args.skillOk } : {}),
      ...(typeof args.extractedLen === "number"
        ? { extracted_len: args.extractedLen }
        : {}),
    }),
  );
}
