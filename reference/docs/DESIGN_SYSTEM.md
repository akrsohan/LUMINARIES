# Design System Reference

Measurements below are the declared CSS values in `reference/original/index.html` (167,875 bytes; SHA-256 recorded in `REFERENCE_ANALYSIS.md`), unless identified as an observation. This is a source specification, not a pixel-diff report. A live mobile screenshot was observed at approximately 414 CSS px; the user supplied a 1920×1080 desktop screenshot. A live desktop-sized comparison remains outstanding.

## Typography and assets

- Main UI stack: `Inter`, then `Noto Sans Bengali`, then system sans fonts (`html, body`). Google Fonts import requests Inter weights 400–800, Noto Sans Bengali 400–800, and Cinzel 600/700.
- Wordmark: `Cinzel`, Georgia/Times fallback, weight 700, letter spacing `0.14em` (`.brand-serif`). Sidebar brand is 16px; auth wordmark 20px; mobile wordmark 15px.
- No icon package is used; interface icons are inline SVG paths, circles, and lines. Chart.js 4.4.1 is loaded from jsDelivr.
- Global reset: `* { box-sizing: border-box; margin: 0; padding: 0; }`; antialiasing enabled.

## Light theme tokens (`:root`)

| Token | Value |
|---|---|
| `--bg-page` | `#f4f8f6` |
| `--bg-sidebar` | `#edf3f0` |
| `--bg-card` | `#ffffff` |
| `--bg-card-subtle` | `#f5f9f7` |
| `--bg-input` | `#ffffff` |
| `--bg-mint-soft` | `#d7f5e8` |
| `--bg-mint-active` | `#b7f1d9` |
| `--bg-promo` | `#e1f6ed` |
| `--border` | `#dfe9e4` |
| `--border-strong` | `#cddbd4` |
| `--accent` | `#00b876` |
| `--accent-bright` | `#00c987` |
| `--accent-hover` | `#00a368` |
| `--accent-text` | `#008c5a` |
| `--text-primary` | `#111827` |
| `--text-secondary` | `#4b5c55` |
| `--text-muted` | `#768880` |
| `--error` / `--warn` | `#ef5d60` / `#f5b942` |
| `--shadow-card` | `0 2px 10px rgba(14, 34, 26, 0.04)` |
| `--shadow-hover` | `0 8px 22px rgba(0, 184, 118, 0.11)` |
| `--shadow-pop` | `0 14px 36px rgba(15, 23, 42, 0.14)` |
| `--transition` | `0.22s cubic-bezier(0.22, 1, 0.36, 1)` |

## Dark theme tokens (`body.dark-theme`)

`--bg-page #111827`, `--bg-sidebar #0B1220`, `--bg-card #1F2937`, `--bg-card-subtle #161f2e`, `--bg-input #161f2e`, mint soft `rgba(0, 201, 135, 0.14)`, mint active `rgba(0, 201, 135, 0.2)`, promo `rgba(0, 201, 135, 0.1)`, border `#263244`, strong border `#374151`, accent/bright/text `#00C987`, hover `#10dba0`, primary white, secondary `#9ca3af`, muted `#6b7280`. Dark shadows are `0 4px 18px rgba(0,0,0,.28)`, `0 10px 26px rgba(0,201,135,.14)`, and `0 18px 44px rgba(0,0,0,.55)`.

## Layout and dimensions

- `.dashboard-shell`: two columns `256px minmax(0, 1fr)`, full-width, minimum viewport height. The current HTML comment calls this “3-column,” but the declared grid is two columns and the screenshot shows no third/right sidebar.
- `.left-sidebar`: sticky full viewport height, 14px/12px/12px padding, column flex, hidden overflow; sidebar nav scrolls internally. Mobile drawer is 280px wide, capped at 85vw.
- `.center-main`: `36px 42px 48px` padding, independent vertical scrolling. Hero max width 820px; hero title `clamp(34px, 4.2vw, 48px)`, weight 800, line-height 1.08, letter spacing `-0.03em`.
- Main prompt `.prompt-bar`: 1.5px accent border, pill radius, padding `8px 9px 8px 20px`; send button 40×40px.
- Explore grid: 4 equal columns, 14px gap; card min-height 148px, radius 16px, padding `18px 16px 14px`. Icon tile 36×36px, radius 10px.
- Sidebar action `.btn-new-chat-side`: 12px radius. Navigation `.nav-item`: 10px radius and padding `8px 11px`. Search input 10px radius.
- Workspaces are full-screen fixed overlays (`z-index:70`); dialog variants use centered overlay, up to 560px width, 88vh max height, 20px radius. Chat body uses a 260px history pane at wide widths.
- Chat bubbles max at 78% width with 16px radius; user/AI bubbles have asymmetric lower corners.
- Cards generally use white surfaces, 1px variable border, 16px radius, subtle shadow; hover raises 2px and uses accent border/shadow.

## Responsive behavior

- `max-width:1180px`: Explore grid switches from four to two columns.
- `max-width:1024px`: shell sidebar column becomes 230px; an unused `.right-sidebar` CSS rule is hidden (no matching element is present in the current HTML); center padding becomes `28px 24px`.
- `max-width:768px`: sticky mobile header appears; shell is one column; left sidebar becomes a fixed drawer; center padding becomes `22px 16px 36px`; Explore grid becomes one column; chat history sidebar is hidden.
- Source includes no separate tablet-specific breakpoint between 768px and 1024px. Browser viewport emulation/screenshot comparison beyond the observed ~414px view was unavailable in this run.

## Motion and state

Theme/color transitions are ~0.22s; drawer uses 0.25s cubic-bezier; card hover lifts; buttons subtly lift/scale. `.hidden` uses `display:none !important`. Theme and language are stored in localStorage. Modal/workspace layers are shown/hidden via classes; toast uses opacity and translate transitions.

## Preservation notes

Keep green/mint/charcoal colors, serif uppercase wordmark, rounded controls, thin borders, generous hero area, sidebar proportions, card density, inline SVG icon meanings, and full-screen workspace treatment. Source comments indicate the right-side illustration was removed and the center hero intentionally reorganized; follow the current source/screenshot rather than restoring earlier comments’ former arrangement.

## Source selectors for implementation

CSS landmarks in the local reference: token sets `:root` and `body.dark-theme` (lines 13–57); shell `.dashboard-shell` (221), sidebar `.left-sidebar` (297), main `.center-main` (578), hero `.hero-title` (598), prompt `.prompt-bar` (617), cards `.explore-grid`/`.explore-card` (664–686), overlays/workspaces (746 onward), and responsive media queries (857–888). Use `DESIGN_PRESERVATION_CHECKLIST.md` as the implementation sign-off list.
