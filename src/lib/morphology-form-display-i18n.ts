import type { VerbAspectTag } from "@/lib/translate-prompts/grammar-contract";

/**
 * Çekim tablosu (Forms) satırındaki üst bilgi: canonical kodlar + Slavic aspect + düzensizlik.
 * Modelden NOM_SG / ACC_SG / PAST_PART gibi sabit kodlar bekleriz; UI burada hedef dile mapler.
 * Şimdilik yalnızca `en` ve `tr`; ileride aynı sözlük yapısı JSON/API ile beslenebilir.
 */

export type MorphologyFormUiLocale = "en" | "tr";

/** İleride i18n paketi veya DB overrides ile genişletilecek sözlük gövdesi */
export type MorphologyFormUiDictionary = {
  irregularParenthetical: string;
  aspect: Partial<Record<VerbAspectTag, string>>;
  /** Tam eşleşme: normalize edilmiş büyük harf etiket (örn. PAST_PART) */
  fullLabels: Record<string, string>;
  /** Bileşik etiket parçaları (NOM, SG, PAST …) — bilinmeyen parça olduğu gibi bırakılır */
  tokens: Record<string, string>;
};

const SEP = " · ";

function normalizeInflectionLabelKey(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_");
}

/** Görünüm dilini BCP 47 kodundan çöz (şimdilik yalnızca tr ayrı; diğerleri İngilizce). */
export function resolveMorphologyFormUiLocale(targetLang: string): MorphologyFormUiLocale {
  const base = targetLang.trim().toLowerCase().split(/[-_]/)[0] ?? "en";
  return base === "tr" ? "tr" : "en";
}

const EN_DICT: MorphologyFormUiDictionary = {
  irregularParenthetical: "irregular",
  aspect: {
    PERFECTIVE: "Perfective",
    IMPERFECTIVE: "Imperfective",
    BIASPECTUAL: "Biaspectual",
  },
  fullLabels: {
    // Fiil / fiilimsi
    INF: "infinitive",
    INFINITIVE: "infinitive",
    PRES: "present",
    PRESENT: "present",
    PAST: "past",
    FUT: "future",
    FUTURE: "future",
    PRES_PART: "present participle",
    PRESENT_PARTICIPLE: "present participle",
    PAST_PART: "past participle",
    PAST_PARTICIPLE: "past participle",
    GER: "gerund",
    GERUND: "gerund",
    IMP: "imperative",
    IMPERATIVE: "imperative",
    SUBJ: "subjunctive",
    SUBJUNCTIVE: "subjunctive",
    COND: "conditional",
    CONDITIONAL: "conditional",
    // Örnek tam paradigma satırları (İngilizce kaynak için yaygın)
    PRES_3SG: "present · 3rd person singular",
    PRES_3: "present · 3rd person singular",
    // İsim / sıfat — killi
    NOM: "nominative",
    GEN: "genitive",
    DAT: "dative",
    ACC: "accusative",
    INS: "instrumental",
    ABL: "ablative",
    LOC: "locative",
    VOC: "vocative",
    NOM_SG: "nominative · singular",
    NOM_PL: "nominative · plural",
    GEN_SG: "genitive · singular",
    GEN_PL: "genitive · plural",
    DAT_SG: "dative · singular",
    DAT_PL: "dative · plural",
    ACC_SG: "accusative · singular",
    ACC_PL: "accusative · plural",
    INS_SG: "instrumental · singular",
    INS_PL: "instrumental · plural",
    ABL_SG: "ablative · singular",
    ABL_PL: "ablative · plural",
    LOC_SG: "locative · singular",
    LOC_PL: "locative · plural",
    VOC_SG: "vocative · singular",
    VOC_PL: "vocative · plural",
    // Diğer
    PRINCIPAL: "principal part",
    LEMMA: "lemma",
    FORM: "form",
  },
  tokens: {
    NOM: "nom.",
    GEN: "gen.",
    DAT: "dat.",
    ACC: "acc.",
    VOC: "voc.",
    LOC: "loc.",
    INS: "ins.",
    ABL: "abl.",
    SG: "sg.",
    DU: "du.",
    PL: "pl.",
    PAST: "past",
    PRES: "pres.",
    PART: "part.",
    FUT: "fut.",
    INF: "inf.",
    GER: "ger.",
    IMP: "imp.",
    SUBJ: "subj.",
    POS: "pos.",
    COMP: "comp.",
    SUPER: "super.",
  },
};

const TR_DICT: MorphologyFormUiDictionary = {
  irregularParenthetical: "düzensiz",
  aspect: {
    PERFECTIVE: "Tamamlayıcı",
    IMPERFECTIVE: "Sürekli",
    BIASPECTUAL: "Çift görünüşlü",
  },
  fullLabels: {
    INF: "mastar",
    INFINITIVE: "mastar",
    PRES: "geniş zaman",
    PRESENT: "geniş zaman",
    PAST: "geçmiş zaman",
    FUT: "gelecek zaman",
    FUTURE: "gelecek zaman",
    PRES_PART: "şimdiki ortaç",
    PRESENT_PARTICIPLE: "şimdiki ortaç",
    PAST_PART: "geçmiş ortaç",
    PAST_PARTICIPLE: "geçmiş ortaç",
    GER: "isim-fiil",
    GERUND: "isim-fiil",
    IMP: "emir kipi",
    IMPERATIVE: "emir kipi",
    SUBJ: "dilek kipi",
    SUBJUNCTIVE: "dilek kipi",
    COND: "şart kipi",
    CONDITIONAL: "şart kipi",
    PRES_3SG: "geniş zaman · 3. tekil",
    PRES_3: "geniş zaman · 3. tekil",
    NOM: "yalın",
    GEN: "genitif",
    DAT: "yönelme",
    ACC: "belirtme",
    INS: "birliktelik",
    ABL: "ayrılma",
    LOC: "bulunma",
    VOC: "seslenme",
    NOM_SG: "yalın · tekil",
    NOM_PL: "yalın · çoğul",
    GEN_SG: "genitif (iyelik) · tekil",
    GEN_PL: "genitif (iyelik) · çoğul",
    DAT_SG: "yönelme · tekil",
    DAT_PL: "yönelme · çoğul",
    ACC_SG: "belirtme · tekil",
    ACC_PL: "belirtme · çoğul",
    INS_SG: "birliktelik · tekil",
    INS_PL: "birliktelik · çoğul",
    ABL_SG: "ayrılma · tekil",
    ABL_PL: "ayrılma · çoğul",
    LOC_SG: "bulunma · tekil",
    LOC_PL: "bulunma · çoğul",
    VOC_SG: "seslenme · tekil",
    VOC_PL: "seslenme · çoğul",
    PRINCIPAL: "ana çekim",
    LEMMA: "başlık",
    FORM: "biçim",
  },
  tokens: {
    NOM: "yalın",
    GEN: "genitif",
    DAT: "yönelme",
    ACC: "belirtme",
    VOC: "seslenme",
    LOC: "bulunma",
    INS: "birliktelik",
    ABL: "ayrılma",
    SG: "tekil",
    DU: "ikil",
    PL: "çoğul",
    PAST: "geçmiş",
    PRES: "geniş",
    PART: "ortaç",
    FUT: "gelecek",
    INF: "mastar",
    GER: "isim-fiil",
    IMP: "emir",
    SUBJ: "dilek",
    POS: "olumlu",
    COMP: "üstünlük",
    SUPER: "en üstünlük",
  },
};

/** Sunucu veya istemci overrides için birleştirme (ileride) */
export function mergeMorphologyFormUiDictionary(
  base: MorphologyFormUiDictionary,
  overrides: Partial<MorphologyFormUiDictionary> | null | undefined,
): MorphologyFormUiDictionary {
  if (!overrides) return base;
  return {
    irregularParenthetical:
      typeof overrides.irregularParenthetical === "string" &&
      overrides.irregularParenthetical.length > 0
        ? overrides.irregularParenthetical
        : base.irregularParenthetical,
    aspect: { ...base.aspect, ...overrides.aspect },
    fullLabels: { ...base.fullLabels, ...overrides.fullLabels },
    tokens: { ...base.tokens, ...overrides.tokens },
  };
}

export const MORPHOLOGY_FORM_UI_BY_LOCALE: Record<
  MorphologyFormUiLocale,
  MorphologyFormUiDictionary
> = {
  en: EN_DICT,
  tr: TR_DICT,
};

export function getMorphologyFormUiDictionary(
  locale: MorphologyFormUiLocale,
): MorphologyFormUiDictionary {
  return MORPHOLOGY_FORM_UI_BY_LOCALE[locale] ?? EN_DICT;
}

function isLikelyUdStyleCode(normalizedKey: string): boolean {
  if (normalizedKey.length < 2) return false;
  return /^[A-Z][A-Z0-9_]*$/.test(normalizedKey);
}

function formatCodeKey(key: string, dict: MorphologyFormUiDictionary): string {
  const direct = dict.fullLabels[key];
  if (direct) return direct;

  const segments = key.split("_").filter(Boolean);
  if (segments.length <= 1) {
    return dict.fullLabels[key] ?? mapToken(key, dict);
  }

  return segments.map((s) => mapToken(s, dict)).join(SEP);
}

function legacyGrammarNoteAlias(raw: string): string {
  const key = raw
    .trim()
    .replace(/[()]/g, "")
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("tr");
  const aliases: Record<string, string> = {
    "yalın": "NOM",
    "yalın hal": "NOM",
    "yalın hali": "NOM",
    "çoğul yalın": "NOM_PL",
    "çoğul yalın hal": "NOM_PL",
    "çoğul yalın hali": "NOM_PL",
    "belirtme": "ACC",
    "belirtme hal": "ACC",
    "belirtme hali": "ACC",
    "yönelme": "DAT",
    "yönelme hal": "DAT",
    "yönelme hali": "DAT",
    "ayrılma": "ABL",
    "ayrılma hal": "ABL",
    "ayrılma hali": "ABL",
    "bulunma": "LOC",
    "bulunma hal": "LOC",
    "bulunma hali": "LOC",
    "tamlayan": "GEN",
    "tamlayan hal": "GEN",
    "tamlayan hali": "GEN",
    "ilgi": "GEN",
    "ilgi hal": "GEN",
    "ilgi hali": "GEN",
  };
  return aliases[key] ?? "";
}

/** Tek parçayı sözlükten çöz; yoksa olduğu gibi (kısa kodlar küçük harfe) */
function mapToken(part: string, dict: MorphologyFormUiDictionary): string {
  const u = part.toUpperCase();
  const t = dict.tokens[u];
  if (t) return t;
  if (part.length <= 4 && /^[A-Z]+$/i.test(part)) return part.toLowerCase();
  return part;
}

/**
 * Kaynak dilde gelen serbest etiket (legacy sözlük satırı) için: kod gibi görünmüyorsa dokunma.
 */
function formatInflectionLabel(raw: string, dict: MorphologyFormUiDictionary): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const key = normalizeInflectionLabelKey(trimmed);
  const direct = formatCodeKey(key, dict);
  if (dict.fullLabels[key]) return direct;

  const alias = legacyGrammarNoteAlias(trimmed);
  if (alias) return formatCodeKey(alias, dict);

  if (!isLikelyUdStyleCode(key)) {
    return trimmed;
  }

  return direct;
}

function formatAspect(
  aspectRaw: string | null | undefined,
  dict: MorphologyFormUiDictionary,
): string {
  const u = String(aspectRaw ?? "")
    .trim()
    .toUpperCase();
  if (u !== "PERFECTIVE" && u !== "IMPERFECTIVE" && u !== "BIASPECTUAL") return "";
  return dict.aspect[u as VerbAspectTag] ?? u;
}

function irregularDisplay(dict: MorphologyFormUiDictionary): string {
  return `(${dict.irregularParenthetical})`;
}

/** Model zaten düzensizlik belirtmişse parantezi tekrar ekleme */
function noteAlreadyMentionsIrregular(note: string): boolean {
  return /(\birregular\b|\bdüzensiz\b|\bunregelm\w*\b)/i.test(note);
}

/**
 * Çekim satırı parantez metni: önce canonical `label` kodu,
 * yoksa legacy `grammarNoteSource` + yerelleştirilmiş aspect / düzensizlik.
 *
 * `grammarNoteSource` eski/serbest metin fallback'i olarak kalır; yeni analizlerde model
 * NOM_SG / ACC_SG gibi `label` kodları üretir, UI da hedef dile burada mapler.
 */
export function resolveUniversalInflectionGrammarDisplay(input: {
  label: string;
  grammarNoteSource?: string | null;
  aspect?: string | null;
  isIrregular: boolean;
  targetLang: string;
  dictionary?: Partial<MorphologyFormUiDictionary> | null;
}): string {
  const locale = resolveMorphologyFormUiLocale(input.targetLang);
  const base = getMorphologyFormUiDictionary(locale);
  const dict = mergeMorphologyFormUiDictionary(base, input.dictionary);

  const labelDisplay = formatInflectionLabel(input.label, dict);
  if (labelDisplay) {
    const parts: string[] = [];
    const asp = formatAspect(input.aspect, dict);
    if (asp) parts.push(asp);
    parts.push(labelDisplay);
    if (input.isIrregular) {
      parts.push(irregularDisplay(dict));
    }
    return parts.filter((p) => p.length > 0).join(SEP);
  }

  const note = String(input.grammarNoteSource ?? "").trim();
  if (note.length > 0) {
    const parts: string[] = [];
    const asp = formatAspect(input.aspect, dict);
    if (asp) parts.push(asp);
    parts.push(note);
    if (input.isIrregular && !noteAlreadyMentionsIrregular(note)) {
      parts.push(irregularDisplay(dict));
    }
    return parts.filter((p) => p.length > 0).join(SEP);
  }

  return formatUniversalInflectionGrammarNote({
    label: input.label,
    aspect: input.aspect,
    isIrregular: input.isIrregular,
    targetLang: input.targetLang,
    dictionary: input.dictionary,
  });
}

/**
 * Only UD `label` + aspect + irregularity (when there is no model note).
 *
 * Inflection row of the universal word contract, like `PERFECTIVE · PAST_PART · (irregular)`,
 * as one string localized to the learner (UI) language.
 */
export function formatUniversalInflectionGrammarNote(input: {
  label: string;
  aspect?: string | null;
  isIrregular: boolean;
  targetLang: string;
  /** İleride API’den gelecek overrides */
  dictionary?: Partial<MorphologyFormUiDictionary> | null;
}): string {
  const locale = resolveMorphologyFormUiLocale(input.targetLang);
  const base = getMorphologyFormUiDictionary(locale);
  const dict = mergeMorphologyFormUiDictionary(base, input.dictionary);

  const parts: string[] = [];
  const asp = formatAspect(input.aspect, dict);
  if (asp) parts.push(asp);

  const lab = formatInflectionLabel(input.label, dict);
  if (lab) parts.push(lab);

  if (input.isIrregular) {
    parts.push(irregularDisplay(dict));
  }

  return parts.filter((p) => p.length > 0).join(SEP);
}
