# Final Preparation Report

This is a planning and validation deliverable only. No React project was initialized, no Supabase project/configuration was touched, and no feature code was implemented.

## Source and evidence

The supplied ZIP has been extracted to `reference/original/`. It contains only the project folder, `README.md` (89 bytes), and `index.html` (167,875 bytes). Root `index.html` SHA-256: `1B194990FE74988C00279BE522E1EB67365A387021F8C5FD1D696FD26B7B6991`. The extracted source and root copy were compared and matched. The source copy is primary for UI/behavior analysis; GitHub Pages remains the live visual reference. The ZIP has no Git commit metadata and network egress prevented comparison with current remote main, so archive-to-branch correspondence is unverified. No remote source was changed.

## Audit of the six prior documents

| Document | Audit outcome / correction |
|---|---|
| `REFERENCE_ANALYSIS.md` | Retrieval note was stale after ZIP arrived; now records local source, archive provenance, checksum, source line anchors, and verified card routing. |
| `FEATURE_INVENTORY.md` | Route summary was too broad; now states exact `data-mode` mappings for all eight Explore cards. Remaining statuses distinguish UI/local behavior from real backend/provider behavior. |
| `DESIGN_SYSTEM.md` | Clarifies `.right-sidebar` is an unused CSS rule with no corresponding active HTML element. Includes local selector/line anchors and desktop comparison caveat. |
| `PAGE_STRUCTURE.md` | Clarifies sidebar routes vs Explore-card routes and maps Business/Creativity/Productivity exactly. |
| `BACKEND_REQUIREMENTS.md` | Avoids default tables unsupported by source (`bookmarks`, `user_activity`, provider-config table); secrets stay outside DB. |
| `IMPLEMENTATION_PLAN.md` | Source acquisition is no longer a future blocker; exact live desktop/tablet visual comparison remains a baseline gate. |

No other contradiction was found in the six documents during this review. Source behavior that was not exercised with real credentials remains labeled untested. The mapping document records the earlier explicit master-brief asks that extend beyond visible source controls (notably chat deletion and library editing) so they are not mistaken for existing features.

## A. Final verified feature inventory

- **Dashboard:** greeting, hero prompt, five quick chips, eight Explore cards, sidebar navigation, new chat, recent conversation search, account/profile controls.
- **Explore route behavior:** Writing→Writing, Research→Research, Coding→Coding, Study→Study, Business→Chat, Creativity→Writing, Productivity→Tools, Image Studio→Image Studio. Sidebar Coding opens Code Debugger; sidebar Study opens Quiz & Flashcard Maker.
- **Chat:** local conversation records, seeded sample conversations, text messages, shared generic AI request, “Thinking…” placeholder, copy/save AI response. No conversation deletion control was rendered in the source.
- **Tools:** all eight catalog/detail interfaces exist. PDF tool accepts pasted text in its detail screen but has no PDF file picker or extraction. Writing local run is a word count; JSON conversion and simple math have local code; other tools use shared generic AI request. Quiz output is not schema-validated/rendered as flashcards.
- **Library:** local new note, search/category filter, copy, delete, and save AI responses; no edit/bookmark/file-upload behavior.
- **Analytics/data:** local KPI counts, two Chart.js charts, JSON/CSV workspace export, local clear, CSV/JSON/TXT input, sample dataset, dedupe and numeric summary, CSV↔JSON conversion, cleaned JSON download. CSV parser is a simple comma split.
- **Account/settings:** local-only signup/login/guest, local password-reset message, profile/avatar editing, theme and partial five-language localization, arbitrary endpoint/model config and browser-supplied Bearer token.
- **Not implemented:** Supabase, server identity, database, RLS, cloud storage, actual PDF parsing, configurable provider registry, secure server-side AI secrets, usage accounting, or image generation.

For the full row-by-row requirements and tests, see `FEATURE_IMPLEMENTATION_MAPPING.md` and `FEATURE_INVENTORY.md`.

## B. Feature-to-implementation mapping

See `FEATURE_IMPLEMENTATION_MAPPING.md`. It maps each visible shell/control, all eight category cards, all five quick actions, chat, each of the eight tool details, Library, Analytics/profiler, authentication, profile, settings, theme/language, export/clear, Help, and responsive drawer. Each row specifies the original UI location/behavior, preservation targets, rebuild scope, Supabase pieces, AI API and tests.

## C. Design preservation checklist

See `DESIGN_PRESERVATION_CHECKLIST.md`. It covers exact theme tokens, fonts, spacing/layout, sidebar, hero/dashboard, cards, icon identity, nav/routes, every tool interface, dialogs, motion, accessibility, all responsive breakpoints, light/dark views, screenshot baselines and acceptance sign-off.

## D. Final technical architecture

1. **Frontend:** React + TypeScript + Vite; React Router for protected routes; modular layouts/pages/components/hooks/services/types. Rebuild the current two-column shell and workspaces in components while keeping source CSS tokens and page information architecture. Use a styling approach that supports direct token/selector fidelity; no generic UI reskin.
2. **Supabase client:** frontend receives only public project URL and anon key. Use Supabase Auth session APIs, owner-scoped CRUD through RLS, private Storage signed access, and safe model/locale/theme preferences.
3. **Backend boundary:** Edge Functions authenticate the caller, authorize task/file access, validate payload/size/schema, apply rate and timeout limits, call AI providers with server-only secrets, normalize errors, and write trusted usage logs. The browser never calls provider APIs directly with a secret.
4. **File flow:** CSV/JSON profiling remains in-browser by default. PDF upload uses a private Storage bucket and metadata; an authenticated extraction function can read the object, extract text, return extraction status, and invoke text summarization. Avatar image uses a separate private bucket path with type/size validation.
5. **Provider layer:** a server-only provider adapter registry supports the approved models/providers while chat/tools call a stable task API. Provider fallback is opt-in and only to explicitly configured models.
6. **Deterministic tools:** JSON parsing/conversion and exact math use validated local libraries/parsers. AI is used only for writing/debugging/translation/summarization/explanation tasks; deterministic actions should not call an LLM unnecessarily.
7. **Visual behavior:** loading, error, empty, disabled and auth states use the existing component language and current control locations. No pretend data/replies or sample chat records in production.

## E. Database and storage requirements

| Record/bucket | Purpose | Owner/access model |
|---|---|---|
| `profiles` | Display name, avatar object path, timestamps; `id` references Auth user | User may read/update own profile; plan/role must be trusted, not self-selected |
| `conversations` | Title/category/timestamps | RLS owner CRUD; index `(user_id, updated_at desc)` |
| `messages` | Conversation ID, role, content, timestamps, optional nonsecret model metadata | RLS through parent conversation owner; index `(conversation_id, created_at)` |
| `library_items` | Notes/saved responses/category/source reference/timestamps | RLS owner CRUD; index `(user_id, category, updated_at)` |
| `uploaded_files` | Owner, bucket/object key, filename, MIME, bytes, processing state | RLS owner metadata; private object path scoped by user |
| `user_preferences` | Theme, locale, allowed model preference | RLS owner read/update; never store API secrets |
| `ai_usage_logs` | Task/provider/model/status/duration/tokens/cost if provider returns it | Insert only from trusted Edge Function; owner read only if user-facing history is needed |
| Private `documents` bucket | User PDFs and other approved private documents | No public access; signed URLs and owner path policy |
| Private `avatars` bucket | Profile image assets | No public listing; signed URL or explicit policy for avatar display |

No standalone `user_activity`, bookmarks, or provider-secret/config table is required by verified source behavior. Derive charts from conversations/library/usage data. Add tables only after a query/use case is confirmed. CSV/JSON profiler files should not be uploaded automatically. Version all schema, indexes, bucket policies, and RLS in migrations.

## F. AI provider integration plan

- Original source has only a user-specified HTTPS endpoint/model with optional browser Bearer token and a direct Pollinations text URL. No provider key or successful response was verified.
- Replace this with a shared Edge Function task API and server-only adapters. Provider credentials belong in Supabase Edge Function secrets (or approved secure secret manager); never in frontend env, user-readable tables, browser storage, or source control.
- Master brief names Gemini, OpenAI, Anthropic/Claude, compatible providers, and an image provider if configured. The integration should enable only providers/models whose credentials and terms/configuration are supplied. Keep provider selection limited to configured models.
- Add request validation, task-specific system instructions, output-schema validation, size caps, timeouts, bounded retries, safe errors, rate limits and usage logging. Do not fabricate a reply when upstream services fail.
- Keep PDF extraction separate from text generation. Extract/validate PDF content before summarization; report no-text/scanned-document failures honestly. If OCR is required, choose it as a separately configured capability.
- Image Studio currently has no image API. Enable image generation only after approving the provider, model, image storage/retention, and cost behavior; until then state it is unavailable rather than returning a text image prompt as though an image was generated.
- No credentials are requested or configured in this phase.

## G. Milestone-by-milestone implementation roadmap

1. **Baseline:** source copy/checksum fixed; capture controlled desktop/tablet/mobile and light/dark/workspace screenshots; record rendered measurements and unresolved visual differences.
2. **Frontend shell:** scaffold React/TypeScript/Vite only after approval; recreate token system, shell, auth gate, dashboard, responsive drawer and all workspace visual shells; compare screenshots before wiring backend.
3. **Supabase foundation:** project config, migrations, profiles/conversations/messages/library/preferences, private buckets, indexes, RLS; validate cross-user denial.
4. **Authentication/profile:** register/login/reset/verification/logout, safe guest policy, protected routes, profile/avatar storage and session persistence.
5. **Core persistence:** chat history/messages, library CRUD/saves, owner-scoped search, export and clear semantics. Resolve requested chat deletion/library editing scope before adding controls.
6. **AI service:** Edge Function auth/validation, provider adapters/secrets, model routing, error/timeout/rate handling, usage tracking; verify only with configured credentials.
7. **Tools:** PDF upload/extraction; tool-specific outputs; safe JSON/math; language translation; quiz/flashcard validation; image generation only if approved/configured.
8. **Analytics/settings:** chart data from real records, robust client CSV/JSON profiler, full translations for supported languages, theme preference persistence, safe provider/model preference controls.
9. **Verification:** typecheck/build/unit/integration/browser checks, auth+RLS isolation, file controls, AI failure/success, responsive keyboard paths, screenshot comparison, deployment documentation.

Each milestone should meet its acceptance checks before the next begins. No implementation has started.

## H. Remaining risks and unknowns

- **Provider-key ownership:** choose platform-managed shared keys (recommended initial design) or per-user BYOK. BYOK requires a separate secure encrypted credential design; do not put it in `user_preferences` or browser storage.
- **Image Studio:** source is text chat despite image-generation labels. Confirm whether actual image generation is expected and which provider, model, quota/cost, and storage/retention rules apply.
- **Research:** source has no web search. Confirm whether Research means AI knowledge response only or live web search with sources.
- **Guest access:** source allows local Guest. Recommended equivalent is Supabase anonymous auth with explicit upgrade/linking behavior; confirm whether guests may persist chats or must sign up first.
- **Prior brief vs source UI:** earlier master brief asked for conversation deletion and library editing; current source has no conversation delete control and no library edit control. Confirm whether these requested features stay in scope and how to expose them without disrupting existing visuals.
- **Existing local data:** confirm whether to offer an import path for old localStorage chats/library. No migration is currently specified; the supplied ZIP contains source only.
- **Profile plan:** source lets the user choose Free/Pro locally. Confirm whether plans are just a visual label or backed by subscriptions/entitlements. Default architecture must not let users grant themselves a paid plan.
- **Files:** set PDF/avatar maximum sizes and permitted PDF handling/OCR. Profiler files remain client-local unless user explicitly saves them.
- **Languages:** source advertises English, Bengali, Spanish, French and Arabic but translates only part of the UI. Confirm whether all five must be fully translated at first release.
- **Supabase/provider credentials and deployment domain:** required for integration verification later; intentionally not requested/configured now.
- **Visual verification:** the supplied desktop screenshot is available and a live mobile view was observed, but controlled live desktop/tablet screenshots and pixel comparisons are still outstanding.
- **Archive revision:** the ZIP is the supplied primary source, but its originating commit cannot be identified or checked against the current public branch in this environment.

## Routing architecture review (additional mandatory requirement)

This is a planning/documentation update only. The original files remain unchanged; no React application, Supabase project, route configuration, or hosting configuration has been created.

### Final route list and page mapping

| Route | Page / purpose | Authentication |
|---|---|---|
| `/` | Redirect to `/dashboard` | Public redirect |
| `/dashboard` | Existing full home composition: greeting, prompt, quick actions, Explore cards | Protected workspace; guest policy unresolved |
| `/explore` | Dedicated page reusing the source eight-card collection | Protected workspace; guest policy unresolved |
| `/chat` | New/generic chat | Protected workspace; guest policy unresolved |
| `/chat/:conversationId` | Existing conversation by stable ID | Protected; owner authorization |
| `/writing` | Writing chat mode | Protected workspace; guest policy unresolved |
| `/research` | Research chat mode (no source web search) | Protected workspace; guest policy unresolved |
| `/image-studio` | Existing Image Studio text-chat mode | Protected workspace; guest policy unresolved |
| `/tools` | Searchable eight-tool catalog | Protected workspace; guest policy unresolved |
| `/tools/writing-assistant` | Writing Assistant detail | Protected workspace; guest policy unresolved |
| `/tools/pdf-summarizer` | PDF Summarizer detail | Protected; private file authorization |
| `/tools/code-debugger` | Code Debugger detail | Protected workspace; guest policy unresolved |
| `/tools/translator` | Translator detail | Protected workspace; guest policy unresolved |
| `/tools/text-summarizer` | Text Summarizer detail | Protected workspace; guest policy unresolved |
| `/tools/quiz-flashcards` | Quiz & Flashcard Maker detail | Protected workspace; guest policy unresolved |
| `/tools/json-converter` | JSON Converter detail | Protected workspace or local-only guest; decision pending |
| `/tools/math-helper` | Math Helper detail | Protected workspace or local-only guest; decision pending |
| `/analytics` | Analytics and local data profiler | Protected workspace |
| `/library` | Saved notes and responses | Protected; owner-scoped records |
| `/profile` | Profile/avatar editor | Protected; own profile |
| `/settings` | Preferences and account settings | Protected workspace |
| `/login` | Login form using source auth-card design | Public |
| `/signup` | Signup form using source auth-card design | Public |
| `*` | Branded 404 | Public fallback |

Use centralized React Router configuration; a shared `AppLayout` and `<Outlet>` for workspace routes; independently implemented page components; a public auth layout; a `*` route; and a root redirect. Keep the selected conversation/draft in shared state and persist it by ID. Direct entry, refresh, browser back/forward, route guards, and return-to-destination after login are acceptance requirements. Production hosting must rewrite application paths to the SPA entry. Use a host with native rewrites or a deliberate GitHub Pages fallback; the dev server alone does not prove deployed nested URLs work.

Navigation targets preserve the source behavior: sidebar Explore→`/explore`, Writing→`/writing`, Research→`/research`, Coding→`/tools/code-debugger`, Study→`/tools/quiz-flashcards`, Image Generation→`/image-studio`, Tools→`/tools`, Library→`/library`, Analytics→`/analytics`, Settings→`/settings`; profile editor→`/profile`. Explore cards: Writing→`/writing`; Research→`/research`; Coding→debugger; Study→quiz/flashcards; Business→generic `/chat`; Creativity→`/writing`; Productivity→`/tools`; Image Studio→`/image-studio` in the existing text-chat behavior. Dashboard chips: Write→`/writing`; Code→debugger; Research→`/research`; Create Image→`/image-studio`; Upload File→PDF Summarizer. “View all”→`/tools`. Full mappings and access notes are in `FEATURE_IMPLEMENTATION_MAPPING.md`.

### Conflicts with source behavior and required decisions

1. Original navigation does not change URL: every workspace is a full-screen overlay over the one dashboard document. React Router paths are a requested architecture change; preserve source destinations and mode semantics, since there is no URL/history behavior to retain.
2. The requested shared visible shell conflicts with full-screen source overlays that cover the sidebar. Keep the source shell, tokens, components and workspace content but render each workspace inside the shared route shell. This necessarily changes overlay composition; baseline comparisons should quantify the change.
3. Source authentication is a standalone full-screen dark gate without sidebar. Recommended route design keeps `/login` and `/signup` on a public auth layout using the same card. A literal shared sidebar on auth routes would conflict with source design.
4. Source dashboard combines hero and Explore cards. Separate `/dashboard` and `/explore` URLs require reusing the exact eight-card collection on Explore; recommended design keeps the full dashboard composition and exposes the same unchanged cards on `/explore`.
5. Source guest is local-only. Protected cloud routes require an explicit anonymous-auth/persistence policy or local-only guest boundary. Until resolved, do not promise guest cloud persistence.
6. Current public deployment is GitHub Pages. Path refresh on nested routes needs a compatible fallback strategy or a hosting change; validate chosen production host before release.

No original source feature is changed by this documentation requirement. This route plan is not yet approved as implementation authorization; implementation remains paused pending the user’s approval and the guest/auth-shell/hosting decisions described above.
