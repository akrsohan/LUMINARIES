# Design Preservation Checklist

Use this list for each page/workspace at desktop, tablet, and mobile. Check against `reference/original/index.html` and the supplied desktop screenshot. The current local source is the primary reference. Do not mark a section complete from a single first-impression screenshot.

## Global visual language

- [ ] Light tokens match exactly: page `#f4f8f6`, sidebar `#edf3f0`, card/input `#fff`, mint soft `#d7f5e8`, active mint `#b7f1d9`, accent `#00b876`, accent bright `#00c987`, primary text `#111827`, secondary `#4b5c55`, muted `#768880`, borders `#dfe9e4`/`#cddbd4`.
- [ ] Dark tokens match exactly: page `#111827`, sidebar `#0B1220`, card `#1F2937`, input/subtle `#161f2e`, border `#263244`/`#374151`, emerald `#00C987`, primary white, secondary `#9ca3af`, muted `#6b7280`.
- [ ] Typography preserves Inter (400–800), Noto Sans Bengali (400–800), and Cinzel wordmark (600/700). Match weight, letter spacing, line-height, text casing and wrapping.
- [ ] Preserve global reset, antialiasing, surface contrast, card/popover shadows, thin borders, radius system and 0.22s motion timing.
- [ ] Preserve inline SVG icons and their original semantic shape. Do not substitute an unrelated icon library glyph.

## Desktop shell and sidebar

- [ ] Main grid remains 256px sidebar + flexible content at wide screens; sidebar padding, sticky viewport height and internal scroll match.
- [ ] Keep brand/logo placement, New Chat width/height/color, search field position, section labels, divider, navigation item dimensions/selected state and account dock.
- [ ] Keep navigation order and exact labels; recent conversation title truncation and list spacing remain consistent.
- [ ] Do not add a right sidebar: `.right-sidebar` CSS is orphaned in the current source and no corresponding element is in the active markup.
- [ ] Sidebar collapse/restore behavior, tooltip/accessible labels and transition match desktop behavior.

## Dashboard and cards

- [ ] `.center-main` padding, hero max width, greeting, large title size/clamp, two-tone title color, subtitle width and whitespace match source.
- [ ] Prompt field retains pill border/radius, icon positions, internal padding, send button size and hover behavior.
- [ ] Preserve five quick-action chips, order, inline icons, labels, wrapping and active treatment.
- [ ] Preserve Explore heading and View All placement.
- [ ] Preserve eight cards, exact order/text/descriptions/icons, grid gap, card minimum height, padding, 16px radius, border, shadow and 2px hover lift.
- [ ] Preserve category route targets from source; do not redesign a category just because its underlying behavior will be improved.

## Workspaces, dialogs, tools

- [ ] Chat full-screen workspace: title/header, history pane width, message bubbles, asymmetrical corners, composer, Copy/Save placements and scroll behavior match.
- [ ] Tools dashboard: search placement, card grid/tags/descriptions, tool detail width, textarea/output styling, buttons and back navigation match.
- [ ] For **each of the eight tools** (PDF Summarizer, Writing Assistant, Code Debugger, Translator, Text Summarizer, Quiz & Flashcard Maker, JSON Converter, Math Helper), compare catalog and detail state. Keep the established generic tool-detail frame; add only controls required for the advertised behavior (e.g. PDF file chooser) in the same style.
- [ ] Library filters, New Note form, item rows, empty state, copy/delete controls and search match.
- [ ] Analytics title/actions/KPI cards/chart cards/profiler input/report and buttons match. Chart legends and colors must remain legible in both themes.
- [ ] Settings sections, theme cards, language selector, provider configuration card and governance buttons retain grouping and spacing. Never retain a browser API-secret input as a way to preserve appearance; replace its content safely within the same visual slot.
- [ ] Auth modal tabs/card width/dark background/field borders/error labels/strength bars/guest action match.
- [ ] Profile/avatar and Help dialogs retain dimensions, content hierarchy and close behavior.
- [ ] Loading/error/empty states use the same surface/border/type system and must not masquerade as a success result.

## Icons, controls, motion, accessibility

- [ ] Buttons preserve text, icon, icon-to-label gap, height, radius, hover/focus/active/disabled appearance.
- [ ] Inputs preserve labels, placeholders, focus border/glow and error treatment.
- [ ] Menus/popovers use original anchoring, width, radius, shadow, z-index and outside-click close behavior.
- [ ] Preserve sidebar drawer, card hover, button hover, theme color and toast transitions; avoid adding unmotivated animation.
- [ ] Semantic elements and visible focus may be improved without changing dimensions or the user's interaction flow.
- [ ] Keyboard order, Escape/outside click, focus return, screen-reader names and status announcements work for all retained controls.

## Responsive behavior

- [ ] At ≤1180px, card grid changes from four to two columns as source specifies.
- [ ] At ≤1024px, sidebar is 230px, center padding `28px 24px`; right-sidebar rule has no visible element to hide.
- [ ] At ≤768px, mobile header appears, drawer is 280px/85vw, center padding is `22px 16px 36px`, card grid is one column, chat history column hides.
- [ ] Verify at 1920×1080, 1366×768, 1024×768, 768×1024, 414×896, and 320×640. Check horizontal overflow, title/chip wrapping, drawer bounds, modal scrolling and keyboard use.
- [ ] Take matching light and dark screenshots of the dashboard, chat, tools, PDF detail, library, analytics, settings, auth and mobile drawer.

## Acceptance

- [ ] Screenshot comparison reviewed at all target sizes; every intentional visual difference is listed with a reason.
- [ ] No category, tool, card, field or modal disappeared during componentization.
- [ ] Backend failures, sign-in states and provider-unconfigured states remain visually coherent and clearly truthful.
