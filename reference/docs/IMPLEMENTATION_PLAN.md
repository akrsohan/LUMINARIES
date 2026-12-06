# Recommended Implementation Plan

The rebuild is intentionally not started in this milestone. The roadmap preserves the existing layout and reuses verified interactions while replacing local-only behavior. Review/approval is required before implementation, as requested.

## Stage 1 — Freeze the reference baseline

1. Keep the GitHub project read-only. The user-supplied ZIP has now been copied unchanged to `reference/original/index.html` and `README.md`; verify against the recorded SHA-256 if the source is moved.
2. Capture controlled 1920×1080, tablet, and 390–414px screenshots of the live site, plus light/dark and representative modal states. The user-provided desktop image and prior live mobile screenshot are the current available baselines.
3. Record page/card/modal measurements from rendered bounding boxes before changing the UI. Exact rendered desktop/tablet comparisons remain a gate before declaring visual fidelity.

## Stage 2 — New application foundation

4. Establish React, TypeScript, Vite, router, lint/typecheck/build scripts, and modular folders. Do not copy the whole monolith into one component.
5. Translate source tokens and components into CSS variables/components; preserve the two-column shell, sidebar widths, hero, cards, dialogs, typography and responsive breakpoints.
6. Build all current page/workspace shells and semantic navigation before backend wiring; compare desktop/tablet/mobile screenshots and correct visual drift.

### Required routing foundation within Stage 2 (planning only)

- Centralize route definitions using React Router; do not encode page selection as conditional content inside one route.
- Use `AppLayout` with the shared sidebar/header and `<Outlet>` for dashboard, explore, chat/modes, tool catalog/details, analytics, library, profile, and settings. Keep auth routes in a public layout that preserves the source auth card. Build each page/workspace as a separate component/file and include a branded `*` 404.
- Route list: `/dashboard`, `/explore`, `/chat`, `/chat/:conversationId`, `/writing`, `/research`, `/image-studio`, `/tools`, `/tools/writing-assistant`, `/tools/pdf-summarizer`, `/tools/code-debugger`, `/tools/translator`, `/tools/text-summarizer`, `/tools/quiz-flashcards`, `/tools/json-converter`, `/tools/math-helper`, `/analytics`, `/library`, `/profile`, `/settings`, `/login`, `/signup`, and `*`; `/` redirects to `/dashboard`.
- Preserve exact source navigation mappings in `FEATURE_IMPLEMENTATION_MAPPING.md`. Use router links/actions, history-compatible back/forward and direct-route refresh. Store active/draft conversation state above route components and persist by conversation ID so route transitions do not discard it.
- Guard authenticated pages, preserve return-to URL through login, and enforce row ownership. Decide the source guest flow (Supabase anonymous user with persistence or local-only guest access) before auth implementation; never imply local guest data is cloud-saved.
- Select/configure a host that rewrites nested app URLs to the SPA entry. Validate direct entry and refresh for every route on that host; GitHub Pages requires a deliberate fallback workaround for path-based routes.
- Capture baseline screenshots before the overlay-to-route conversion. Source workspace overlays currently cover the sidebar, while new shared-shell routes must keep the shell visible; retain original components/styles but adapt content placement. Auth is standalone in source and should retain a standalone public layout unless that design decision is changed.

## Stage 3 — Supabase foundation and identity

7. Add Supabase client using only public URL/anon config; add versioned schema, indexes, Auth settings, private buckets and RLS.
8. Add auth gate, registration, login, verification, reset, persistent sessions, protected routes, profile editing and avatar storage. Remove browser password records and claims of authentication.
9. Define safe guest behavior (anonymous auth or temporary workspace) and migration/import only if needed; do not treat current browser localStorage as authoritative multi-user data.

## Stage 4 — Persistent core features

10. Implement conversations/messages with ownership, history, title updates, copy/save/delete, empty/loading/error states.
11. Implement library CRUD, search/filter, response save, and private uploaded-file metadata.
12. Implement workspace export and clear semantics for authenticated cloud data.

## Stage 5 — AI and tools

13. Implement server-side AI provider interface and Edge Function routing. Configure credentials as Supabase secrets, rate limits, timeout, bounded retries, safe errors and usage logs. Enable only providers with configured credentials; do not fabricate offline AI content.
14. Implement task-specific tool prompts and validated result types; make quiz/flashcards render interactive structures.
15. Add actual PDF upload/text extraction; implement deterministic JSON conversion and safe math parsing; retain local data profiling where possible.
16. Implement image generation only with a configured provider; keep Image Studio visual shell consistent while its generation remains unavailable until credentials are set.

## Stage 6 — Analytics, settings, quality

17. Derive KPIs/charts from persisted records instead of seed data. Replace the CSV parser with a standards-compliant implementation and verify quote/multiline edge cases.
18. Complete translation coverage before advertising five languages; check Bengali script/font and RTL Arabic layout.
19. Verify keyboard/focus behavior, screen-reader names, file validation, API errors, data isolation, and responsive states. Run the requested type/build/tests/browser checks once implementation is authorized.
20. Document environment setup, Supabase deployment, migrations, provider secrets, storage policies, and production operations.
21. Verify the complete route matrix: sidebar/card/chip targets; direct entry; nested refresh; browser back/forward; protected-route redirect/return; unknown-path 404; selected conversation restoration; shell persistence; auth public layout; and mobile navigation. Verify deployed-host fallback, not only Vite dev-server fallback.

## Acceptance gates

- Visual comparison at desktop/tablet/mobile against the live source, with no unexplained layout/color/spacing drift.
- Auth and ownership verified against two distinct accounts and RLS-denied cross-user reads.
- Real file uploads and PDF extraction checked with valid and invalid files.
- AI success and failure states verified only with configured credentials; no fake success responses.
- Chat/library persistence, export/delete, analytics and conversion tested against real records.
- Responsive keyboard navigation, language switching, and dark mode verified at each target viewport.
- All documented route destinations render separate page components under the shared workspace shell; login/signup use the agreed public layout; direct links, reload, browser history and fallback behavior work in production hosting.
