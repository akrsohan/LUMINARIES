# LUMINARIES AI Study Assistance — Frontend Milestone

React + TypeScript + Vite reconstruction of the supplied LUMINARIES interface. The original source remains preserved under `reference/original/`; its CSS was carried forward into `src/styles/source.css` as the primary visual baseline.

## Run locally

```powershell
npm install
npm run dev
```

Vite prints the local URL (usually `http://localhost:5173`). Nested URLs are supported by Vite's SPA fallback during development and preview.

```powershell
npm run build
npm run preview
```

## Routes

- `/dashboard`, `/explore`
- `/chat`, `/chat/:conversationId`
- `/writing`, `/research`, `/image-studio`
- `/tools`
- `/tools/writing-assistant`, `/tools/pdf-summarizer`, `/tools/code-debugger`, `/tools/translator`, `/tools/text-summarizer`, `/tools/quiz-flashcards`, `/tools/json-converter`, `/tools/math-helper`
- `/analytics`, `/library`, `/profile`, `/settings`
- `/login`, `/signup`
- `*` displays the branded 404 page; `/` redirects to `/dashboard`.

## Supabase setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from **Project Settings → API**. The frontend accepts the project's public anon or publishable key. Never put a `service_role` key in this file.
3. Apply `supabase/migrations/202612060001_initial_backend.sql` to the project (for example, paste it into the Supabase SQL Editor and run it).
4. In **Authentication → URL Configuration**, set the local Site URL to `http://localhost:5173` and add that URL plus your deployed app URL to the redirect allow list. Use your actual production URL.
5. In **Authentication → Providers**, enable Email. Configure email delivery and confirmation/reset templates for the intended production behavior. For local testing, allow `http://localhost:5173/login?reset=1` as a redirect.
6. Restart Vite after editing `.env`.

The migration creates the owner-scoped tables, RLS policies, profile initialization trigger, and private `documents` and `avatars` buckets. All workspace routes require a Supabase session. Legacy browser data keys are retained and are not imported or removed automatically; Settings can export or explicitly clear the preserved chat/library data.

This milestone deliberately has no AI provider integration. JSON formatting, basic math evaluation, writing word count, and CSV/JSON profiling still run locally. PDF files can be stored privately, but extraction, translation, AI writing/debugging/summarization, and image generation are not implemented.

The current original hosting URL is GitHub Pages. Path-based nested-route refresh on a production deployment requires a compatible fallback strategy or a host with SPA rewrites; local Vite development/preview refresh was verified in this milestone.
