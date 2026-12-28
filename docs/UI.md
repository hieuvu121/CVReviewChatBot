# UI

Look: calm and clinical. White and pale grey-green surfaces, dark green-black text and one teal
accent. Tokens are in `apps/web/src/global.css`. Figma file: "CV Feedback – UI (Teal)". Its
pages are Foundations (tokens), Components (parts) and Screens (33 states).

## Colour tokens

| Token | Value | Use | Contrast (WCAG) |
| --- | --- | --- | --- |
| `--color-bg` / `--color-surface` | `#ffffff` | Chat page, cards | — |
| `--color-bg-subtle` | `#f8faf9` | Upload page, bullet rows | — |
| `--color-surface-muted` | `#f1f5f4` | Info notes, disabled fields, skeleton | — |
| `--color-text` | `#0f1f1c` | Body text | 17.03:1 on white, 16.25:1 on bg-subtle |
| `--color-text-secondary` | `#4b5e5a` | Secondary text | 6.89:1 on white, 6.27:1 on surface-muted |
| `--color-accent` | `#0f766e` | Primary button, links, icons | 5.47:1 on white; white on it 5.47:1 |
| `--color-accent-hover` | `#115e59` | Hover, text on tint | 6.71:1 on accent-tint |
| `--color-accent-tint` | `#e6f4f1` | Question bubbles, number badges | — |
| `--color-danger` / `--color-danger-bg` | `#b42318` / `#fef3f2` | Final errors, counter over the limit | 6.05:1 on danger-bg, 6.57:1 on white |
| `--color-focus` | `#2563eb` | 2 px focus outline, 2 px offset | 5.17:1 on white (≥ 3:1 needed) |
| `--color-border-strong` | `#6b7c78` | Field borders | 4.39:1 on white (≥ 3:1 needed) |
| `--color-border` | `#e2e8e6` | Card borders only, never text | 1.24:1 (decorative) |

All text pairs pass 4.5:1. Ratios are computed with the WCAG 2.x relative-luminance formula.

## Typography

| Role | Font | Size / weight / line height |
| --- | --- | --- |
| Display (upload title) | IBM Plex Sans | 28 px (24 px on a phone) / 600 / 1.3 |
| Title, review verdict | IBM Plex Sans | 20 px / 600 or 400 / 1.4–1.5 |
| Body | IBM Plex Sans | 16 px / 400 / 1.6 |
| Small, caption | IBM Plex Sans | 14 px, 13 px |
| Code in replies | IBM Plex Mono | 14 px |

Fonts are self-hosted from `apps/web/src/assets/fonts/` under the SIL Open Font License, so no
font CDN sees the user's IP address. Icons are the Figma SVGs in `apps/web/src/assets/icons/`.

## Layout

| Rule | Value |
| --- | --- |
| Widths | 360 px phone to wide desktop; never horizontal scroll |
| Columns | Upload 640 px, chat 720 px, centred |
| Chat | Full-height grid (56 px top bar, conversation, composer); only the conversation scrolls |
| Top bar | The file name and "Stays in this tab" show only from 48 rem |
| Messages | Question bubbles `max-width: min(85%, 35rem)`; replies are full width, without a bubble |
| Spacing | `--space-xs`…`--space-2xl` (4, 8, 16, 24, 32, 48 px) |
| Shape | Radius 8 / 12 px / full; touch targets at least 44 px |

## Motion

| Element | Motion |
| --- | --- |
| Screens, alerts | Fade in with an 8 px rise: 250 ms for a screen, 180 ms for a new message |
| Typing dots | Three dots, 1.2 s loop with a 0.15 s stagger |
| Review skeleton | Pulse, 1.4 s loop |
| Reduced motion | `prefers-reduced-motion: reduce` turns all of it off |

## States

| View | States |
| --- | --- |
| Upload | empty (different wording for pointer and touch), drag-over, busy (steps Upload → Read → Review, progress bar), error by kind |
| Review | skeleton, ready, error with Try again |
| Review order | Verdict, Fix these first, Rewritten bullet points (with Copy), What already works (collapsed on a phone) |
| Chat reply | typing dots, streaming, complete, stopped, cut off ("ask to continue"), cut short by a reload, failed |
| Composer | closed until the review is ready, for good after a final review error (`cv_unsafe`, `not_a_cv`), or until tomorrow after the daily limit, with a one-line reason; counter from 400 of 500 characters; round Send / Stop button |
| Errors | One alert with five kinds: error (red, `role=alert`), offline, wait (countdown on Try again), daily limit, temporary; each with a hint |
| Start over | Native modal dialog; focus starts on Cancel; Escape or Cancel gives the focus back |

Keyboard: Enter sends, Shift+Enter adds a line, Escape stops a reply. Every control shows a
visible focus ring. Checked with Playwright at 360 px (touch) and 1280 px.
