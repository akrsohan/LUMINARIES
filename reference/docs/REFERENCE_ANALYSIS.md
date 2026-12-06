# LUMINARIES Reference Analysis

## Scope and retrieval

- Repository: [LUMINARIES-AI-STUDY-ASSISTANCE](https://github.com/nahinur369-glitch/LUMINARIES-AI-STUDY-ASSISTANCE)
- Deployed reference: [GitHub Pages site](https://nahinur369-glitch.github.io/LUMINARIES-AI-STUDY-ASSISTANCE/)
- `git --version` returned `2.56.0.windows.4`. The requested clone failed because the command environment could not connect to `github.com:443`. The user supplied `LUMINARIES-AI-STUDY-ASSISTANCE-main (1).zip`; it contains `index.html` (167,875 bytes) and `README.md` (89 bytes). Both were extracted and copied unchanged to `reference/original/`. SHA-256 for `index.html` is `1B194990FE74988C00279BE522E1EB67365A387021F8C5FD1D696FD26B7B6991`; the root copy and archive copy match. The complete HTML decodes to 165,546 characters, consistent with the earlier browser read. The archive has no Git commit metadata, and network restrictions prevented comparing it to the current remote branch; it is treated as the primary supplied reference. The remote repository remains untouched.
- The source is a single self-contained HTML document with inline CSS and JavaScript. It imports Google Fonts and Chart.js from CDNs. No separate CSS, JS, package manifest, backend, migrations, or tests are present in the repository root listing.

## What was inspected

The full local document was re-read and searched for HTML sections, CSS selectors/tokens/media queries, DOM IDs, functions, event listeners, persistence keys, and external requests. Source evidence below refers to line numbers in `reference/original/index.html`.

The live site loaded with title “LUMINARIES — Imagine more, do anything.” Its accessible UI showed the Explore dashboard and all eight category cards. The mobile drawer opened, the Tools workspace rendered eight catalog entries, Analytics rendered two Chart.js charts, and the sample CSV profiler returned the expected 5-row/4-unique-row result and numeric statistics. The PDF tool detail was opened and verified to have a textarea but no file input. Browser console inspection showed no errors during these observations.

The live browser viewport was approximately 414 CSS pixels wide. A desktop screenshot was supplied by the user (1920×1080); a separate controlled live desktop viewport comparison was not completed. No account was created, credentials entered, or AI prompt sent during inspection. Consequently, live end-to-end AI provider success and account flows were not tested with real credentials.

## Verified source architecture

- `index.html` contains the whole document: `AUTH GATE` (lines 893–1028), mobile header/drawer, dashboard shell (1030 onward), chat (1270), tools (1298), library (1314), analytics/profiler (1352), settings (1414), edit profile (1506), help (1543), and toast.
- The document has no URL router. `navigateTo(section, optToolId)` switches hidden overlays and views by DOM classes.
- A single inline script contains storage helpers, `ThemeManager`, `LANG_STRINGS`, auth logic, workspace navigation, `askAI`, chat/tool/library logic, exports, and the profiler.
- `TOOLS_CATALOG` defines eight tools. `runLocalTool` handles only JSON formatting/key-value conversion, constrained math-expression evaluation, and a writing word-count check. Other tool Run buttons share `askAI`.
- `renderAnalyticsCharts` uses Chart.js 4.4.1 (CDN) for a doughnut activity chart and a category bar chart.

### Key source landmarks

- Theme tokens and dark theme: lines 13–57; layout/component CSS: lines 221–855; responsive breakpoints: 857–888.
- Main dashboard and actions: lines 1160–1264. The eight card route targets are explicit in their `data-mode` attributes: Writing→Writing, Research→Research, Coding→Coding, Study→Study, Business→Chat, Creativity→Writing, Productivity→Tools, Image Studio→Image Studio.
- Local storage/session helpers and theme manager: lines 1580–1637; localization dictionaries and `applyLanguage`: 1639–1801.
- Local password hash and eight-tool catalog: 1815–1837.
- Auth submit handlers and reset placeholder: 2075–2125.
- Navigation and action dispatch: 2289–2336; AI transport and fake fallback: 2449–2480.
- Tool detail/local logic: 2607–2665; library: 2668–2737; export/analytics/profiler: 2744–2938.

## Confirmed critical gaps

1. **Authentication is browser-local, not authentication.** `getUsers`, `saveUsers`, `getSession`, `saveSession`, and `hashPassword` use browser storage. The password hash is SHA-256 with a fixed public prefix (`lum_salt_v1:`), with FNV fallback; it is not a server-side password scheme. There is no Supabase Auth, email verification, protected server route, or cross-device account.
2. **Password reset is a success-looking local message only.** The `forgotPanel` submit handler validates the email and displays “Reset instructions sent if an account exists…” without sending a reset request.
3. **AI requests are browser-to-provider requests.** `askAI` posts directly to a user-configured HTTPS URL (with an optional browser-supplied Bearer token) or calls `https://text.pollinations.ai/...`. Errors are swallowed. If both paths fail, it returns a fabricated “Luminaries offline fallback: received …” string. There is no provider registry, secure key vault, timeout, retry policy, rate limit, server-side usage accounting, or cost tracking.
4. **PDF Summarizer does not accept PDFs.** `openToolDetail` always creates a textarea; the live PDF detail had zero file inputs. Its prompt says paste PDF text or choose a file, but no PDF parser, upload, or extraction exists.
5. **Image Studio is not image generation.** The Image Studio route opens the shared text chat with a welcome message. There is no image provider request or generated-image display flow in `askAI`.
6. **Persistence and isolation are local only.** Chats/library/preferences/users are browser storage; there is no database or ownership enforcement. Private information does not sync or remain isolated across accounts.
7. **Library is a local notes list, not cloud storage.** It supports new note, copy, delete, category filters, search, and saving AI output. No edit operation, bookmarks, uploads, file storage, or sync was found.
8. **Profiler CSV parsing is simplistic.** `parseTabularInput` splits on commas/newlines and does not correctly handle quoted commas, escaped quotes, or multiline cells. It deduplicates by `JSON.stringify(row)`, computes count/min/max/mean for numeric values, and exports cleaned data as JSON only.
9. **Statistics are demo-like.** The initial `appState` seeds three sample conversations; when no persisted chats exist, the dashboard/analytics can report seeded chats. Chart fallbacks also use hard-coded category labels and values.
10. **Localization is partial.** `LANG_STRINGS` has English, Bengali, Spanish, French, and Arabic dictionaries, but `applyLanguage` only translates marked `[data-i18n]`/`[data-i18n-ph]` elements plus the hero subtitle/prompt placeholder. Tool labels and many workspace/modal/auth strings remain English. Bengali is configured `ltr`; Arabic is `rtl`.
11. **Explore cards are not one-to-one AI modes.** Source route targets explicitly map Business to the generic Chat mode, Creativity to Writing, and Productivity to the Tools dashboard. Preserve the current navigation until task-specific behavior is agreed; do not silently infer separate workflows from the card labels.

## Rebuild direction

Retain the document’s visible information architecture and styling as the reference. Replace browser-local identity and persistence with Supabase Auth, PostgreSQL, Storage, and RLS. Route AI, file parsing requiring server services, and provider credentials through Edge Functions. Preserve deterministic client-side calculations/conversions where safe, with real validation and clear error states. See `FEATURE_IMPLEMENTATION_MAPPING.md`, `DESIGN_PRESERVATION_CHECKLIST.md`, `BACKEND_REQUIREMENTS.md`, and `IMPLEMENTATION_PLAN.md`.
