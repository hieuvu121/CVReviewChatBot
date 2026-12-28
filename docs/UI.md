# UI

Look: a recruiter's marked-up paper — warm paper, dark ink, a red editing pen.
Tokens: `apps/web/src/global.css`. Figma: TBD.

## Colour tokens

| Token | Value | Use | Contrast (WCAG) |
| --- | --- | --- | --- |
| `--paper` | `#f6f1e7` | Page background | — |
| `--card` | `#fffdf8` | Cards, composer | — |
| `--ink` | `#1f1b16` | Body text | 15.21:1 on paper, 16.84:1 on card |
| `--ink-soft` | `#5a5146` | Secondary text | 6.91:1 on paper, 7.65:1 on card |
| `--pen` | `#a8261b` | Accent, primary button, titles | 6.31:1 on paper; white on pen 7.10:1 |
| `--pen-dark` | `#7f1c14` | Hover, error text | 8.17:1 on `--pen-wash`; white on it 10.10:1 |
| `--pen-wash` | `#f7e3dc` | Error and fix backgrounds | ink on it 13.84:1 |
| `--ok` / `--ok-wash` | `#2f6b3a` / `#e3efe2` | Strength markers | 5.39:1 |
| `--focus` | `#1d4ed8` | 3 px focus outline | 5.95:1 on paper (≥ 3:1 needed) |
| `--rule` | `#d9cfbf` | Borders only, never text | 1.52:1 (decorative) |

All text pairs pass 4.5:1. Ratios computed with the WCAG 2.x relative-luminance formula.

## Typography

| Role | Font | Size |
| --- | --- | --- |
| Headings | `--font-display`: Iowan Old Style, Palatino, Georgia (system serif) | `--text-xl` 1.44 rem, `--text-2xl` clamp 1.7–2.5 rem |
| Body, UI | `--font-body`: system-ui stack | `--text-md` 1 rem, `--text-sm` 0.875 rem |

No web fonts are downloaded.

## Layout

| Rule | Value |
| --- | --- |
| Widths | 360 px phone to wide desktop; never horizontal scroll |
| Content column | `min(100%, 46rem)`; one breakpoint at 40 rem |
| Chat | Full-height grid (top bar, conversation, composer); only the conversation scrolls |
| Messages | User bubbles `max-width: min(85%, 34rem)` |
| Spacing | `--space-1`…`--space-7` (0.25–3 rem) |
| Touch targets | `--touch` 44 px minimum |

## Motion

| Element | Motion |
| --- | --- |
| Typing indicator | Three dots, 1.2 s loop |
| Review skeleton | Sweep, 1.4 s loop |
| Buttons, dropzone | 150 ms colour / border transitions |
| Reduced motion | `prefers-reduced-motion: reduce` turns all of it off |

## States

| View | States |
| --- | --- |
| Upload | idle, drag-over, uploading (percent), reading, error with message |
| Review | loading (skeleton), ready, error with Try again |
| Chat reply | streaming (typing indicator, then text), complete, stopped, truncated ("Ask to continue"), interrupted, failed (error + Try again) |
| Composer | disabled until the review is ready, counter from 80 % of 500 chars, Stop while streaming |
| Errors | `rate_limited`, `ai_unavailable` with a "try again in about N" hint, `cv_unsafe`, upload errors |

Keyboard: Enter sends, Shift+Enter adds a line, Escape stops a reply; every control shows a
visible focus ring. Checked with Playwright at 360 px and 1280 px.
