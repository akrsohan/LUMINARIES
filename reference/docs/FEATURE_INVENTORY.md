# Verified Feature Inventory

Status is based on source review and the limited live checks described in `REFERENCE_ANALYSIS.md`. “Works locally” means the code implements a browser-local interaction; it does not imply a secure or persistent backend service.

| Feature | Source evidence / observed behavior | Status | Rebuild need |
|---|---|---|---|
| Dashboard greeting and hero prompt | `#heroEyebrow`, `#heroTitle1`, `#heroTitle2`, `#homePromptForm`; greeting uses local clock and active display name | Implemented UI; prompt routes to chat | Keep visual structure; persist chats and use server AI |
| Sidebar, recent chats, search, new chat | `.nav-item`, `renderSideConversations`, `sideChatSearch` input, `createNewChat` | Works against local `appState`; six recent items shown | Persist in Supabase; query/search owner-scoped records |
| Eight Explore categories | `data-mode` cards at `../original/index.html:1209–1258`: Writing→Writing, Research→Research, Coding→Coding, Study→Study, Business→Chat, Creativity→Writing, Productivity→Tools, Image Studio→Image Studio | Card navigation works; labels do not each map to distinct AI modes | Preserve exact route behavior; only add task-specific prompts where appropriate and approved |
| Chat history and messages | `createNewChat`, `openChatWorkspace`, `renderChatWorkspace`, `sendChatMessage` | Local history, seeded sample chats, copy and save response; no conversation deletion control found in chat UI | Conversations/messages tables, delete/edit title, server error/stream states |
| AI response generation | `askAI` calls custom HTTPS endpoint then Pollinations; no timeout/retry; catches and ignores errors | External requests exist but were not tested; fake offline response makes failures look like replies | Edge Functions, configured providers, explicit safe errors, rate limits and usage logs |
| PDF Summarizer | `TOOLS_CATALOG` entry; `openToolDetail` generates one textarea for every tool; live check found no file input | Paste-text prompt can be sent to AI; PDF upload/extraction is absent | Private upload, file validation, PDF text extraction, processing limits |
| Writing Assistant | AI Run plus `runLocalTool('writing-assistant')` word count | Local check only counts words; rewrite depends on unverified external AI request | AI writing service plus useful local validation |
| Code Debugger | Catalog entry; generic AI tool runner | UI and request wiring exist; no provider success verified | Structured debugging prompt/output and reliable server handler |
| Translator | Catalog description names English, Bengali, Spanish, French, Arabic | Generic textarea and AI runner only; language is inferred from user text | Explicit language controls, provider handling and verification |
| Text Summarizer | Catalog entry; generic AI runner | UI/request wiring only; no long-input handling | Input limits/chunking and server-side handling as needed |
| Quiz & Flashcard Maker | Catalog entry; generic AI runner | Does not validate structured quiz/flashcard output or render interactive study cards | Typed output schema, validation, interactive review UI and persistence |
| JSON Converter | `runLocalTool('text-converter')` parses JSON or splits `key: value` lines | Basic formatting/conversion works; fallback treats lines heuristically and does not validate advertised conversions beyond JSON parse | Deterministic parser/converter and clear validation errors |
| Math Helper | `runLocalTool('math-helper')` rewrites `sqrt(` and `^`, checks characters, then uses `Function` | Simple expressions can calculate locally; no symbolic steps, and unverified edge cases | Safe parser/calculator for exact arithmetic plus AI explanation via server |
| Image Studio | Seeded chats and `navigateTo('Image Studio')` shared chat route | Text welcome/chat only; no image generation | Server-side image provider adapter and image result/file handling |
| Personal Library | `addToLibrary`, `renderLibraryList`, `#newLibraryItemForm`, search/filter listeners | Local create, copy, delete, category filtering and search work; no edit/bookmark/upload | Owner-scoped library table, CRUD and private Storage |
| Analytics charts | `openAnalyticsWorkspace`, `renderAnalyticsCharts`, Chart.js CDN | Local KPIs and two charts render; KPIs can include seeded chats; no historical activity model | Derive charts from real events and user-owned records |
| CSV/JSON profiler | `parseTabularInput`, `runDataProfileBtn`, `convertCsvJsonBtn`, `downloadCleanedBtn` | Sample dataset verified: 5 rows -> 4 unique, duplicate removed, min/max/mean produced; parser has CSV limitations | Robust parser, schema/type checks, safe file-size caps, local processing by default |
| Workspace export and clear | `exportWorkspaceJSON`, `exportWorkspaceCSV`, `govWipeBtn` | Local JSON/CSV download and immediate local clear are wired; downloads not independently opened/validated | Export/delete owner’s cloud data with clear confirmation and complete scope |
| Profile edit and avatar | `openEditProfileModal`, `editProfileForm`, `avatarFileInput` | Name/plan/avatar data URL stored locally; no upload constraints or backend; plan editable by user | Supabase profile fields and private avatar storage |
| Login, signup, guest | `loginPanel`, `signupPanel`, `.js-guest-login`; `getUsers`/`saveUsers`/`saveSession` | Local-only accounts; guest works locally; no server identity or protected data | Supabase Auth and session-aware protected routes |
| Password reset | `forgotPanel` submit listener | Fake success message only; no email is sent | Supabase reset flow and redirect handling |
| Theme | `ThemeManager`, `#themeToggleBtn`, `#mobileThemeBtn`, `themeChoiceLight/Dark` | Light/dark applies and localStorage persists; verified controls present | Preserve tokens and persist `user_preferences` |
| Language | `LANG_STRINGS`, `applyLanguage`, `#langSelect` | Five dictionaries; only a subset of the UI is translated | Full UI string coverage and RTL/Bengali direction verification |
| Responsive navigation | `.mobile-header`, `.left-sidebar.mobile-open`, drawer listeners, breakpoints | Mobile drawer opened successfully; responsive stylesheet has 768/1024/1180 breakpoints | Recreate and verify desktop/tablet/mobile at controlled viewport sizes |
| Settings/provider config | `serverConfigForm`, `testServerBtn`, `resetServerBtn` | Stores endpoint/model locally and token in sessionStorage; browser sends token directly | Public model preferences may be stored in DB; secrets only in Edge Function secrets |
| Help/support | `#helpModalBackdrop`, `acctHelpBtn` | Modal and content are present; no support integration identified | Preserve content; add destination only if confirmed in existing source/product requirements |

## Not found in source

No Supabase client, authentication SDK, database calls, RLS, migrations, upload storage, bookmarks, server logs, API usage/cost tracking, streaming, configurable provider catalogue, actual PDF parsing, or functional image-generation handler was found. UI labels and placeholder text are not counted as implementations.
