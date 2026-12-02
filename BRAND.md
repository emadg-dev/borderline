# Borderline brand guide

## Identity

- Name: Borderline
- Tagline (use sparingly): Learn the map by its edges.
- Personality: calm, precise, a little studious. Not playful-cartoon, not techy.
- Voice: plain, short, sentence case, no exclamation marks, no emoji.

## Mark and wordmark

The mark is a rounded square tile split by a single angular border line into two flat-colored pieces, like two neighboring countries meeting on a tile.

- Construction (`viewBox="0 0 512 512"`): rounded square `x=112 y=112 width=288 height=288 rx=44`, split from top to bottom along `(270,112) -> (238,200) -> (284,262) -> (246,330) -> (272,400)` with a `10px` transparent gap (`32px` on the small favicon variant so the split remains crisp at `16px`).
- Wordmark: live text `Borderline` set in the system UI font stack at weight `600` and letter-spacing `-0.01em`. Never render the wordmark as an image or in a custom font.

### Logo rules

- Clear space around the mark: at least `25%` of the mark width on all four sides.
- Minimum size: `16px`.
- Never recolor outside the palette tokens below.
- Never add outlines, drop shadows, gradients, filters, or glows.
- Never rotate, skew, or stretch the mark.

### Disallowed motifs

Do not use globes, map pins, compasses, flags, hexagons, sparkles, gradients, shine or glass effects, 3D, drop shadows, neon, emoji, or letter-in-a-circle monograms in any brand asset.

## Colors

Brand assets reuse the application's light and dark CSS tokens with no new colors introduced.

### Brand mark tokens

| Role | Light | Dark |
| --- | --- | --- |
| Background | `#F6F3EE` | `#1D1C1A` |
| Piece A (left) | `#5E7FA3` | `#8FADD1` |
| Piece B (right) | `#C5D2E1` | `#55677D` |

Monochrome variants use `currentColor` (`brand/mark-mono.svg`) or `#000000` (`brand/app-icon-monochrome.svg`, required for Android themed icons) with the border gap left transparent.

### Full UI palette tokens

| Token | Light | Dark |
| --- | --- | --- |
| `--bg` | `#F6F3EE` | `#1D1C1A` |
| `--surface` | `#FBF9F5` | `#252321` |
| `--surface-muted` | `#EFEAE1` | `#2E2B28` |
| `--text` | `#2B2A28` | `#ECE8E1` |
| `--text-muted` | `#7A766F` | `#9A958C` |
| `--border` | `#E3DED5` | `#36332F` |
| `--accent` | `#5E7FA3` | `#8FADD1` |
| `--accent-text` | `#FBF9F5` | `#1D1C1A` |
| `--tile-bg` | `#ECE7DD` | `#2E2C29` |
| `--map-shape` | `#A9BBD0` | `#6F86A3` |
| `--map-shape-alt` | `#C5D2E1` | `#55677D` |
| `--map-stroke` | `#FBF9F5` | `#252321` |
| `--state-correct` | `#8FB996` | `#5E8A66` |
| `--state-wrong` | `#D98C8C` | `#A66666` |

## Typography

- Font stack: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`
- Weights: `400` (regular) and `600` (semibold) only.
- Wordmark: `Borderline`, weight `600`, letter-spacing `-0.01em`.
- Numerals: `font-variant-numeric: tabular-nums` for scores, timers, and counts.

## Asset files

- `brand/mark.svg`: transparent background, light colors
- `brand/mark-dark.svg`: transparent background, dark colors
- `brand/mark-mono.svg`: single color via `currentColor`, border cut
- `brand/app-icon.svg`: `512x512` light background with centered `288px` mark
- `brand/app-icon-dark.svg`: `512x512` dark background with centered `288px` mark
- `brand/app-icon-maskable.svg`: `512x512` light background, mark scaled inside a centered `60%` safe-zone circle
- `brand/app-icon-monochrome.svg`: `#000000` silhouette on transparent, border cut preserved
- `public/favicon.svg`: adaptive light/dark SVG via `@media (prefers-color-scheme: dark)` with widened `32px` gap for `16px` legibility
