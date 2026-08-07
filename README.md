# Translate (Next.js + Supabase + Gemini + Chrome extension)

## Setup

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and fill in values.
3. Run the SQL in [supabase/migrations/001_app_settings.sql](supabase/migrations/001_app_settings.sql) on your Supabase project (single table, row `id = 1`).
4. Run [supabase/migrations/002_extension_ui.sql](supabase/migrations/002_extension_ui.sql) — creates `extension_ui` (`locale` PK, `strings` jsonb) for translated extension side-panel labels. Keys match [src/lib/extension-ui.ts](src/lib/extension-ui.ts) (`pageTitle`, `sectionSelection`, …). Missing locales or keys fall back to English from code. Add a row per language, e.g. `insert into public.extension_ui (locale, strings) values ('de', '{"pageTitle":"Lernnotiz",...}'::jsonb) on conflict (locale) do update set strings = excluded.strings, updated_at = now();`
5. Dev server: `npm run dev` → open [http://localhost:3000](http://localhost:3000), pick a target language, and save.

### Environment variables

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (server-side) |
| `GEMINI_API_KEY` | Google AI / Gemini API key |
| `GEMINI_MODEL` | e.g. `gemini-2.5-flash-lite` |
| `GEMINI_TTS_MODEL` | Optional; default `gemini-2.5-flash-preview-tts` |
| `GEMINI_TTS_VOICE` | Optional prebuilt voice; default `Kore` |
| `EXTENSION_ALLOWED_ORIGINS` | Optional CORS; use `*` in development |
| `NEXT_PUBLIC_APP_URL` | Optional; default `http://localhost:3000` |

## Chrome extension

1. Build: `npm run build:extension`
2. In Chrome: **Extensions** → **Developer mode** → **Load unpacked**
3. Choose the **`public/extension`** folder (created after the build).

The extension calls `http://localhost:3000` by default. You can set `apiOrigin` in `chrome.storage.local` for another URL (an options page may be added later).

**Usage:** Select text on any page → click the **Analyze** chip or press **Alt+Shift+T**. Results appear in the side panel.

## API

- `GET` / `PATCH` `/api/settings` — `GET` returns `{ ok, targetLanguage, extensionUi }`: `extensionUi` is a flat map of side-panel strings for `targetLanguage` (merged from [src/lib/extension-ui.ts](src/lib/extension-ui.ts) defaults + `extension_ui` row if present). `PATCH` body still `{ targetLanguage }` only.
- `POST` `/api/translate` — body: `{ "text": "..." }`, response: `{ ok, data }` where `data` is the Language Tutor JSON: `inputType`, `original`, `targetLanguage` (ISO code from settings), `sourceLanguageName` and `targetLanguageName` (human-readable language names, e.g. `English` → `Türkçe`), nested `analysis` (…), `translation`, `examples`. Sentences: `analysis.breakdown` is `{ parts: [{ label, span, segmentTranslation, gloss }] }`.
- `POST` `/api/tts` — body: `{ "text": "...", "lang?": "en" }` (auth required). Gemini TTS → `audio/wav`. See [docs/EXTENSION_TTS.md](docs/EXTENSION_TTS.md).
