# UI design guidelines

These guidelines cover the simulator (`src/index.html` and `src/style.css`), the public research notes (`src/notes/`) and the walking comparison (`docs/media/walk.html`).

## 1. Typography and languages

[src/language.js](../src/language.js) sets `<html lang>` to the resolved display language, even in Auto mode. [src/style.css](../src/style.css) uses `:lang()` to choose `--font-sans`. Each language option has its own `lang` so its native name can use the appropriate script even when the rest of the interface is in another language.

| Language | Local families in order, followed by `sans-serif` |
| --- | --- |
| English, French, Spanish, German and Russian (`en`, `fr`, `es`, `de`, `ru`) | `system-ui` |
| Japanese (`ja`) | `Noto Sans JP`, `Hiragino Sans`, `Yu Gothic UI`, `Noto Sans CJK JP` |
| Korean (`ko`) | `Apple SD Gothic Neo`, `Malgun Gothic`, `Noto Sans CJK KR` |
| Simplified Chinese (`zh-CN`) | `PingFang SC`, `Microsoft YaHei`, `Noto Sans CJK SC` |
| Traditional Chinese (`zh-Hant`) | `PingFang TC`, `Microsoft JhengHei`, `Noto Sans CJK TC` |

The English research notes and walking comparison use `system-ui, sans-serif`. All three pages rely on installed fonts. Keep `dist/nekomu.html` self-contained and avoid external font imports. The actual face depends on the operating system, installed fonts and glyph coverage. When checking a new language, inspect the rendered glyphs as well as the CSS family list. Check both Chinese scripts separately. Korean text keeps words together where possible and can break long strings to fit.

- Use `--font-mono` (`'Cascadia Mono', Consolas, ui-monospace, monospace`) for commit IDs and other fixed-width text.
- Set an explicit line height to keep controls aligned across fonts. Use `1.45` for the simulator body, `1.2` for its buttons and `1.8` for the notes page.
- Apply `font-variant-numeric: tabular-nums` to changing values such as the cat count (`#number`), time and weather, playback time (`#demoTime`) and angles (`#hindReadout`).

## 2. Colors and surfaces

### Simulator (`src/style.css`)

Use soft, legible colors that complement the warm wood and cream tones of the room.

| Element | Treatment |
| --- | --- |
| Glass panels (`.glass`) | `#fffaf0eb`, `border: 1px solid #fffaf4bd` and `backdrop-filter: blur(13px)` |
| Text | `#493526` with `#725a47` or `#77563d` for secondary text |
| Selected or active controls | Terracotta or brown (`#af5027`, `#914623`, `#61402a`) with white text (`#fff`) |
| Inactive panel buttons | `#f5e6d1` background, `#63351b` text and `#ebc199` on hover |

### Research notes (`src/notes/notes.css`)

Use a quiet, paper-like palette for long reading sessions. Set `--paper` to `#fcfaf5` and `--ink` to `#233e36` for text and headings. The accents are `--green: #146658`, `--mint: #e4efe7` and `--rust: #aa522d`.

## 3. Keeping the layout stable

### Button width and alignment

- **Let labels determine the minimum width.** Avoid combining `flex: 1` (`flex-basis: 0%`) with `min-width: 0` on buttons with different label lengths. Equal shares can push a longer translation of “Auto” through the right padding. Use `flex: 1 0 auto` to preserve the text width and both sides of the padding.
- **Use CSS Grid for two or three equal columns.** The clock controls use `.sky > div:first-of-type { display: grid; grid-template-columns: 1fr 1fr; }`.
- **Center content explicitly.** Use `display: grid; place-content: center; place-items: center;` on shared buttons and `display: inline-flex; align-items: center; justify-content: center;` on wide text pills in `#reviewTop` and `#reviewBar`. Avoid relying on implicit centering with `display: block`.
- **Size `white-space: nowrap` elements for the longest translation.** Full-width kana can be wider in Noto Sans JP than in Yu Gothic UI. Check fixed widths and `clamp()` with labels for grooming, leaving the box, Replay and Auto. Leave padding on both sides.

### Popovers and containers

Cap popovers such as `.options` and `.sky` relative to the viewport, for example with `width: min(352px, 95vw)`. Use `env(safe-area-inset-bottom)` for fixed controls at the bottom.

## 4. Responsive design and accessibility

Check desktop at 1280×800, tablets and breakpoints at 960×800 and 780×800, portrait phones at 390×844 and 360×640, and short landscape screens at 667×375.

Keep `aria-pressed` and `aria-selected` in sync with the CSS selectors that show state. Give every icon-only button an `aria-label` and a `title`. Preserve `:focus-visible` styles for keyboard users.

## 5. Checklist for UI changes

1. Run `npm test`. Verify that the standalone file contains no external resource tags.
2. Run `npm run test:browser` offline. Check language switching, the native language names and font selection in [test/i18n.mjs](../test/i18n.mjs).
3. At each viewport above, inspect the room, all `#extras` menus (Climb, Relax, Toys and Sky) and Replay. Check for clipped, off-center or unexpectedly wrapped labels.
4. On first load the bottom row should fit on one line, including More. The upper-right chevron should open with ‹ and close with ›, while the bottom More button should open with › and close with ‹. Check all four combinations for overlap and persistence after reload. Reduced motion should skip the transitions.
5. On small screens, check that the count controls still fit at 40 cats and that Replay and Notes fit in How to play. Long-press the upper-right control or press `H` to hide everything except ‹. Restoring the UI should bring back the previous view. Repeat in Replay with the upper-right › and `H`.
