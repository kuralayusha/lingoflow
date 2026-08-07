# Extension TTS (Gemini speech)

Side panel çeviri sonuçlarında orijinal + birincil çeviri için seslendirme.

## API

`POST /api/tts` (auth required, CORS extension-friendly)

```json
{ "text": "…", "lang": "en" }
```

- `text`: zorunlu, max **2000** karakter
- `lang`: opsiyonel ISO (source veya target); `speechConfig.languageCode` + prompt’a eklenir
- Başarı: `audio/wav` binary (`X-TTS-Cache: HIT|MISS`)
- Hata JSON: `{ ok: false, error, fallback?: "web_speech" }`
- Rate limit: kullanıcı başına ~30 istek / 60 sn (process-local)
- Memory cache: `sha256(lang|voice|text)`, TTL 15 dk, in-flight dedupe

## Model

- Varsayılan: `gemini-2.5-flash-preview-tts` (`@google/genai` `generateContent` + `responseModalities: AUDIO`)
- Env override: `GEMINI_TTS_MODEL`, `GEMINI_TTS_VOICE` (varsayılan ses: `Kore`)
- PCM → WAV (24 kHz s16le) sunucuda paketlenir

## Extension UI

- İkonlar: source hero / paragraf satırı + translation card value satırı (`.tts-btn`)
- `aria-label` Play/Stop (`ttsPlayLabel` / `ttsStopLabel` in `extension-ui.ts`) — native `title` yok
- Playback: `src/extension/tts-playback.ts` (tek aktif audio; panel paint’te reset)
- Fallback: API fail → `speechSynthesis`

## Kapsam dışı (MVP)

- Breakdown segment TTS
- Page-translate hover tip TTS
- Multi-agent pipeline
