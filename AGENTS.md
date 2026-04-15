<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

## Extension versioning rule

For every change made under `src/extension/`:
- Always bump the extension version in `src/extension/manifest.json`.
- Treat the extension description field as a mini commit log and append a short note describing what changed.
