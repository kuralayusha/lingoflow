# Extension UI Locale SQL Playbook

Bu doküman, yeni bir dil eklendiğinde `extension_ui` tablosuna hangi alanlarla nasıl kayıt atılacağını standartlaştırır.

## 1) Kapsam

`extension_ui` tablosu, browser extension side panel metinlerini locale bazında saklar.

Tablo şeması:

```sql
create table if not exists public.extension_ui (
  locale text primary key,
  strings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
```

## 2) Zorunlu anahtarlar

`strings` JSON içinde aşağıdaki anahtarlar kullanılmalıdır (uygulamadaki canonical key set):

- `pageTitle`
- `sectionSelection`
- `sectionTranslation`
- `sectionBreakdown`
- `breakdownSubhint`
- `sectionVariation`
- `sectionGrammar`
- `sectionMeaning`
- `sectionExamples`
- `sectionSynonyms`
- `sectionAntonyms`
- `sectionCollocations`
- `sectionPronunciation`
- `quickGlossTitle`
- `loadingStatus`
- `badgeTitle`
- `inputTypeWord`
- `inputTypeSentence`
- `inputTypeMultiple`
- `idleHintBefore`
- `idleHintStrong`
- `idleHintMiddle`
- `idleHintAfterKbd`
- `idleLoggedOutHint`
- `refreshAnalyze`
- `refreshAnalyzeTitle`

> Not: Uygulama kodu eksik anahtarları İngilizce varsayılandan doldurur; yine de veri bütünlüğü için tüm anahtarları insert etmek önerilir.

## 3) Yeni locale insert/upsert şablonu

`<LOCALE_CODE>` ve `<TRANSLATED_JSON_OBJECT>` kısımlarını doldurun:

```sql
insert into public.extension_ui (locale, strings)
values (
  '<LOCALE_CODE>',
  '<TRANSLATED_JSON_OBJECT>'::jsonb
)
on conflict (locale) do update set
  strings = excluded.strings,
  updated_at = now();
```

## 4) Örnek (de)

```sql
insert into public.extension_ui (locale, strings)
values (
  'de',
  '{
    "pageTitle": "Lernnotiz",
    "sectionSelection": "Auswahl",
    "sectionTranslation": "Übersetzung",
    "sectionBreakdown": "Aufschlüsselung",
    "breakdownSubhint": "Fahre mit der Maus über markierte Segmente für Rolle, Übersetzung und Erklärung.",
    "sectionVariation": "Variation",
    "sectionGrammar": "Grammatik",
    "sectionMeaning": "Bedeutung",
    "sectionExamples": "Beispiele",
    "sectionSynonyms": "Synonyme",
    "sectionAntonyms": "Antonyme",
    "sectionCollocations": "Kollokationen",
    "sectionPronunciation": "Aussprache",
    "quickGlossTitle": "Kurzbedeutung",
    "loadingStatus": "Wird analysiert…",
    "badgeTitle": "Erkannte Ausgangssprache → Lernsprache",
    "inputTypeWord": "Wort",
    "inputTypeSentence": "Satz",
    "inputTypeMultiple": "Mehrfach",
    "idleHintBefore": "Markiere Text auf der Seite und klicke dann auf ",
    "idleHintStrong": "Analysieren",
    "idleHintMiddle": " oder drücke ",
    "idleHintAfterKbd": ".",
    "idleLoggedOutHint": "Melde dich in dieser Browser-Sitzung in der Translate-Web-App an, um die Erweiterung zu verwenden. Die Analyse bleibt deaktiviert, bis du angemeldet bist.",
    "refreshAnalyze": "Analyse aktualisieren",
    "refreshAnalyzeTitle": "Führt eine neue KI-Analyse aus und speichert sie als Premium-Version"
  }'::jsonb
)
on conflict (locale) do update set
  strings = excluded.strings,
  updated_at = now();
```

## 5) Önerilen ekleme akışı

1. UI locale dosyasını ekle (`src/lib/i18n/locales/<code>.json`).
2. `SUPPORTED_UI_LOCALES` ve `resources` map’ine locale’i ekle.
3. Bu dokümandaki şablonla `extension_ui` için SQL hazırlayıp migration veya manuel SQL çalıştır.
4. Son kontrol:
   - Settings dropdown code mevcut mu?
   - Locale JSON dosyası mevcut mu?
   - `extension_ui` tablosunda locale satırı var mı?
