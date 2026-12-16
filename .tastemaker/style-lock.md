# Tastemaker Style Lock — CodeScribe AI (`v2`)

- **Lock Status**: `LOCKED` (Checkpoint 1 approved)
- **Mode**: `OVERHAUL`
- **Theme Synthesis**: Light = `Transit Atlas (A)` | Dark = `Night Control Room (B)` | Map Stage = `Blueprint (C)` drafting grid & zone ticks

## Color Contract (`oklch`)
- **Light (`[data-theme="light"]`)**:
  - `--cs-surface`: `oklch(0.982 0.006 85)` (warm paper canvas)
  - `--cs-surface-2`: `oklch(0.962 0.008 85)` (panel surface)
  - `--cs-text`: `oklch(0.185 0.015 255)` (primary ink, >= 12:1 on surface)
  - `--cs-text-muted`: `oklch(0.500 0.012 255)` (muted metadata, >= 4.8:1 on surface)
  - `--cs-accent`: `oklch(0.460 0.165 255)` (cobalt primary action)
  - `--cs-line-1..8`: `oklch(0.53 0.145 <H>)` at hues `250, 155, 45, 310, 195, 85, 25, 280`
- **Dark (`[data-theme="dark"]` & `@media (prefers-color-scheme: dark)`)**:
  - `--cs-surface`: `oklch(0.155 0.010 260)` (slate canvas)
  - `--cs-surface-2`: `oklch(0.190 0.011 260)` (panel surface)
  - `--cs-text`: `oklch(0.955 0.005 260)` (primary ink, >= 13:1 on surface)
  - `--cs-text-muted`: `oklch(0.640 0.010 260)` (muted metadata, >= 5.4:1 on surface)
  - `--cs-accent`: `oklch(0.735 0.145 245)` (sky primary action)
  - `--cs-line-1..8`: `oklch(0.74 0.145 <H>)` at hues `245, 155, 65, 310, 195, 95, 25, 280`

## Typography & Layout Contract
- **Sans**: `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans Devanagari', sans-serif`
- **Mono**: `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
- **Spacing**: 4-pt grid (`4px, 8px, 12px, 16px, 20px, 24px, 32px, 40px, 48px, 64px`)
- **Touch Target Floor**: `44px × 44px` minimum on interactive controls
- **CSP Rule**: Self-hosted WOFF2 only (`public/v2/fonts/`); zero external CDN font requests.
