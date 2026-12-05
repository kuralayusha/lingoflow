# LingoFlow

Learn a language from the pages and videos you already read and watch. LingoFlow
is a Next.js web app plus a Chrome extension: select text and get an explanation
that goes beyond translation (grammar, forms, idioms, examples), translate a whole
page, or show dual-language subtitles on YouTube.

## Features

- Select text for a word, phrase, sentence or paragraph analysis in the side panel
- Whole page translation with the original on hover
- Dual-language YouTube subtitles
- Translate text captured from a region of the screen
- Text-to-speech
- A personal word library with history
- Interface available in many languages

## Architecture

```
Chrome extension (MV3) ─┐
                        ├─► Next.js API routes ─► Gemini
Web app (Next.js) ──────┘            │
                                     └─► Supabase (Auth, Postgres with RLS)
```

| Path | Contents |
|---|---|
| `src/app/` | Web pages and API routes |
| `src/extension/` | Chrome extension: background worker, content script, side panel |
| `src/lib/translate-prompts/` | Prompts and JSON schemas |
| `src/lib/` | Auth, caching, library, cost logging |
| `supabase/migrations/` | Database schema and policies |
| `tests/` | Unit and API route tests |

Word analyses are cached and shared between users, so a word is not paid for twice.

## Setup

You need Node.js 22.3 or newer, a [Supabase](https://supabase.com) project and a
[Gemini API key](https://aistudio.google.com/apikey).

```bash
npm install
cp .env.example .env.local   # fill it in
```

Run every file in `supabase/migrations/` **in order** in the Supabase SQL editor,
then start the app:

```bash
npm run dev                  # http://localhost:3000
```

### Chrome extension

```bash
npm run build:extension
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked** and
select `public/extension/`. Sign in on the web app first. The extension calls
`NEXT_PUBLIC_APP_URL` as it was at build time (default `http://localhost:3000`).

The extension asks for access to all sites because selection and page translation
work on any page. It talks to your LingoFlow server and, for subtitles, to YouTube.
It contains no analytics. The key starting with `AIza` in the subtitle code is
YouTube's public web player key, not a private credential.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm test` | Tests |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint (some known findings remain) |
| `npm run build:extension` | Build the extension |

## What gets stored and logged

Know this before you run it for other people:

- **Server console logs** include the selected or extracted text, the full prompts
  sent to the model and token costs.
- **The database** keeps a token and cost record per AI call, including the
  selected or extracted text (`translate_ai_token_consumption_log`).
- **Page and subtitle translations** are cached in the database.
- Selected text, page text and captured images are sent to the Gemini API.

## Limitations

This is a working prototype, not a hardened service.

- Every request spends your Gemini credits. Apart from a basic limit on
  text-to-speech there are no quotas or rate limits. Disable open sign-up or add
  limits before exposing it.
- The privacy and terms pages are examples. Adapt them to your own deployment.
- The pricing section on the landing page is a design mock; there is no billing.

## License

[MIT](LICENSE)
