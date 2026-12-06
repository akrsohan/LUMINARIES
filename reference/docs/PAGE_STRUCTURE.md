# Page and Interaction Structure

There is one local HTML document at `reference/original/index.html` and no route library. All “pages” are in-document workspaces and dialogs managed by `navigateTo`, `open*Workspace`, and `.hidden` classes.

## Document map

1. **`<head>`** — title, responsive viewport, Google Fonts links, Chart.js CDN, centralized CSS tokens and all component/responsive styles.
2. **Authentication gate (`#authGate`)** — login/signup tabs; email/password fields, keep-logged-in checkbox, password visibility toggle, password strength UI, guest action, and separate forgot-password form. Hidden on initial render.
3. **Mobile header (`#mobileHeader`) and drawer backdrop** — menu, login, theme toggle. Header appears at ≤768px; menu toggles fixed left drawer.
4. **Workspace shell (`#appShell`)**
   - **Left sidebar (`#leftSidebar`)**: logo, New Chat, chat search, Workspace navigation, recent-conversation list, account login button or account dock/popover.
   - **Center main (`.center-main`)**: top theme/profile controls, greeting, two-tone “Imagine more, do anything.” hero, descriptive line, prompt form, five quick-action chips, Explore heading and eight cards.
   - CSS for `.right-sidebar` exists, but the current shell declares two grid columns and no right-sidebar element was found in the HTML ID inventory. Do not assume a right-hand panel is a live page feature.
5. **Chat workspace (`#chatModalBackdrop`)** — full-screen modal with chat history, active messages, New Chat, composer, Copy and Save to Library on AI bubbles.
6. **Tools workspace (`#toolsWorkspaceBackdrop`)** — searchable catalog of eight tool cards; opening a card replaces the body with a single textarea, Run button, optional local run button for three tools, Save Result, and output box.
7. **Library workspace (`#libraryWorkspaceBackdrop`)** — category filter pills, search, New Note form, list with Copy/Delete actions.
8. **Analytics/profiler (`#analyticsWorkspaceBackdrop`)** — JSON/CSV export, KPI cards, doughnut and bar canvases, CSV/JSON file input, sample dataset, profiler textarea, analyze/deduplicate, convert, cleaned JSON download.
9. **Settings (`#settingsModalBackdrop`)** — account status/edit controls; Light/Dark choice cards; language selector; custom HTTPS server/model/Bearer token form; test/reset; export and clear local data.
10. **Edit profile (`#editProfileBackdrop`)** — display name, plan select, avatar file input/preview/remove.
11. **Help (`#helpModalBackdrop`)** — static help/support modal.
12. **Toast (`#toast`)** — transient status feedback.

## Navigation map

- Explore/Home closes workspaces and reveals the hero.
- Sidebar Writing and Research open shared chat modes. Sidebar Coding opens Tools at `code-debugger`; Study opens `quiz-flashcards`.
- Explore cards route by explicit `data-mode` (source lines 1209–1258): Writing→Writing, Research→Research, Coding→Coding, Study→Study, Business→Chat, Creativity→Writing, Productivity→Tools, Image Studio→Image Studio. Image Studio opens shared text chat, not a generated image workflow. Retain these mappings unless the owner approves a behavior change.
- Tools opens the tool catalog; Library, Analytics, Settings open corresponding full-screen modal/workspace.
- “View all” opens Tools. Quick chips are Write, Code, Research, Create Image, Upload File. Prompt submit opens a new Chat and immediately dispatches the entered text to `sendChatMessage`/`askAI`.

## Source landmarks

IDs of primary workspace roots: `authGate`, `mobileHeader`, `appShell`, `leftSidebar`, `homePromptForm`, `chatModalBackdrop`, `toolsWorkspaceBackdrop`, `libraryWorkspaceBackdrop`, `analyticsWorkspaceBackdrop`, `settingsModalBackdrop`, `editProfileBackdrop`, `helpModalBackdrop`, `toast`.

Navigation functions: `navigateTo`, `setActiveNav`, `closeAllModals`, `closeMobileDrawer`. Workspace functions: `openChatWorkspace`, `openToolsWorkspace`, `openLibraryWorkspace`, `openAnalyticsWorkspace`, `openSettingsSection`, `openEditProfileModal`. Rendering/data handlers: `renderChatWorkspace`, `renderToolsDashboard`, `openToolDetail`, `renderLibraryList`, `renderAnalyticsCharts`, `parseTabularInput`.

## Interaction limitations

- There are no actual page URLs or protected routes.
- The quick “Upload File” chip is not a PDF/document pipeline. The analytics profiler has a local CSV/JSON input; profile avatar has a separate file input.
- There are no app-level request-loading/error components beyond inline “Thinking…”/“Running…” strings and toasts; AI failures may appear as fake offline text.
- On mobile, the drawer and main screen stack, and Explore cards become single-column. Live desktop/tablet snapshots were not captured in this run.

## Source anchors

Local source line landmarks: auth gate 893; shell/navigation 1030; hero/chips/cards 1160–1264; chat 1270; tools 1298; library 1314; analytics/profiler 1352; settings 1414; profile 1506; help 1543. This anchor list supersedes earlier references that relied only on remote page inspection.

## Rebuild URL architecture (React Router; not implemented)

The route set below satisfies the requested dedicated URLs and preserves source navigation relationships. A centralized route config should map these URLs to independent page components. Workspace pages use one reusable authenticated shell (`AppLayout`: sidebar + shared header + `<Outlet>`); auth pages use a dedicated public layout so the source dark auth card remains intact. The public root redirects to `/dashboard`.

| Route | Page | Notes / source relationship | Auth |
|---|---|---|---|
| `/dashboard` | Dashboard | Source home: hero, prompt, quick chips, eight category cards | Protected app route; guest policy TBD |
| `/explore` | Explore | Dedicated route reusing the exact source category cards; source currently embeds them on home | Protected app route; guest policy TBD |
| `/chat` | Chat | New chat / generic chat destination | Protected app route; guest policy TBD |
| `/chat/:conversationId` | Chat conversation | Selects an owner-authorized persisted conversation; safe direct refresh | Protected app route |
| `/writing` | Writing workspace | Source Writing chat mode | Protected app route; guest policy TBD |
| `/research` | Research workspace | Source Research chat mode; no web search currently | Protected app route; guest policy TBD |
| `/image-studio` | Image Studio | Source Image Studio text-chat mode, not image generation | Protected app route; guest policy TBD |
| `/tools` | Tools catalog | Source searchable eight-tool catalog; “View all” destination | Protected app route; guest policy TBD |
| `/tools/writing-assistant` | Writing Assistant | Dedicated tool detail | Protected app route; guest policy TBD |
| `/tools/pdf-summarizer` | PDF Summarizer | Dedicated tool detail; source lacks PDF picker/extraction | Protected app route; private file authorization |
| `/tools/code-debugger` | Code Debugger | Coding sidebar/card destination | Protected app route; guest policy TBD |
| `/tools/translator` | Translator | Dedicated tool detail | Protected app route; guest policy TBD |
| `/tools/text-summarizer` | Text Summarizer | Dedicated tool detail | Protected app route; guest policy TBD |
| `/tools/quiz-flashcards` | Quiz & Flashcards | Study sidebar/card destination | Protected app route; guest policy TBD |
| `/tools/json-converter` | JSON Converter | Deterministic local tool | Protected app route or local guest; decide policy |
| `/tools/math-helper` | Math Helper | Safe local arithmetic plus optional AI explanation | Protected app route or local guest; decide policy |
| `/analytics` | Analytics & Data | Charts, export and local profiler | Protected app route; profiler local by default |
| `/library` | Library | Saved notes and AI outputs | Protected app route; owner-scoped data |
| `/profile` | Profile | Source edit-profile modal as page content | Protected app route; own profile only |
| `/settings` | Settings | Theme/language/account/data settings | Protected app route; secret fields excluded |
| `/login` | Login | Source auth gate fields/tabs adapted to public route | Public |
| `/signup` | Signup | Source auth gate signup fields | Public |
| `*` | Not Found | Branded 404; optional shared shell is a layout decision | Public fallback |

### Required route transitions

- Sidebar: Explore→`/explore`; Writing→`/writing`; Research→`/research`; Coding→`/tools/code-debugger`; Study→`/tools/quiz-flashcards`; Image Generation→`/image-studio`; Tools→`/tools`; Library→`/library`; Analytics & Data→`/analytics`; Settings→`/settings`.
- Explore cards: Writing→`/writing`; Research→`/research`; Coding→`/tools/code-debugger`; Study→`/tools/quiz-flashcards`; Business→`/chat` (generic Chat); Creativity→`/writing`; Productivity→`/tools`; Image Studio→`/image-studio` (current text-chat behavior). Dashboard chips: Write→`/writing`; Code→`/tools/code-debugger`; Research→`/research`; Create Image→`/image-studio`; Upload File→`/tools/pdf-summarizer`. “View all”→`/tools`.
- Auth success should return to the originally requested protected URL. Login/signup stay separate URLs and direct links between them are available. Back/forward use browser history. Tool/detail back actions use history and fall back to `/tools` when there is no in-app prior route.
- Shared conversation state must outlive route component unmounts; persist selected conversation/messages and use `/chat/:conversationId` for stable restoration. Refresh/direct entry must load the owner’s record or show an honest not-found/unauthorized state.
- Configure production hosting to return the SPA entry for valid nested paths, while preserving real static asset 404s. Verify this on the chosen host. A conventional GitHub Pages deployment needs a fallback workaround or a host with native SPA rewrites.

### Fidelity conflict to resolve in layout implementation

Source chat, tools, library, analytics, settings, profile and help are fixed full-screen overlays that cover the sidebar. The new shared-shell requirement asks those destinations to show the shell. Keep the original colors, widths, typography, controls and workspace content, but move workspace roots into route content rather than retaining the full-screen covering backdrop. This changes composition; it is the least disruptive way to satisfy both requirements. Auth is a separate source full-screen dark gate with no sidebar; keep its auth-card layout under a public layout unless the owner explicitly requires workspace chrome on auth routes. `/dashboard` and `/explore` must be distinct URLs; recommended content is full source dashboard at `/dashboard` plus the unchanged eight-card grid on `/explore`.
