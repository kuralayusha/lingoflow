-- Locale-specific extension side panel labels (JSON). English defaults also live in code.
create table if not exists public.extension_ui (
  locale text primary key,
  strings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Turkish demo row (override any key; omitted keys fall back to English in app code)
insert into public.extension_ui (locale, strings)
values (
  'tr',
  '{
    "pageTitle": "Öğrenme notu",
    "sectionSelection": "Seçim",
    "sectionTranslation": "Çeviri",
    "sectionBreakdown": "Çözümleme",
    "breakdownSubhint": "Vurgulu bölümlerin üzerine gelin: rol, çeviri ve açıklama.",
    "sectionVariation": "Alternatif ifade",
    "sectionGrammar": "Dilbilgisi",
    "sectionMeaning": "Anlam",
    "sectionExamples": "Örnekler",
    "sectionSynonyms": "Eş anlamlılar",
    "sectionAntonyms": "Zıt anlamlılar",
    "sectionCollocations": "Birlikte kullanımlar",
    "quickGlossTitle": "Kısa karşılık",
    "loadingStatus": "İnceleniyor…",
    "badgeTitle": "Algılanan kaynak dil → öğrenilen dil",
    "inputTypeWord": "kelime",
    "inputTypeSentence": "cümle",
    "inputTypeMultiple": "parça",
    "idleHintBefore": "Sayfada metin seçin, ardından ",
    "idleHintStrong": "İncele",
    "idleHintMiddle": " düğmesine tıklayın veya ",
    "idleHintAfterKbd": " tuşlarına basın."
  }'::jsonb
)
on conflict (locale) do update set
  strings = excluded.strings,
  updated_at = now();
