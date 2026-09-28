# SalesOS Grants — Brand & UI Guide

> **Documentation status:** APPLIED
> **Reviewed:** 2026-09-28 — the console in `web/` now implements this guide: dark
> Ink/Graphite/Slate surfaces, Mist text, accent `#FFC857` for selection and key
> actions, `#7C9CFF` for secondary/links, the healthy/warning/critical status
> semantics, and Inter + JetBrains Mono. Palette and type come from
> `tokens/brand-tokens.json` via `web/styles.css` (UX-002 / C-6 convergence).

**Tagline:** Find. Qualify. Win.

A focused grants workspace for discovery, qualification, applications and pipeline control.

## Ecosystem rule
Use the shared SalesOS ecosystem shell and component language. Product identity comes from accent, iconography and content—not a completely different shell.

## Palette
- Ink `#0B0F14`
- Graphite `#141A22`
- Slate `#27313D`
- Mist `#E8EEF5`
- Primary accent `#FFC857`
- Secondary accent `#7C9CFF`

## Typography
- UI/body/display: Inter
- Technical IDs/code: JetBrains Mono
- Do not commit font binaries.

## UI direction
Use a compact premium B2B application shell:
- persistent sidebar
- compact topbar
- command/search
- contextual navigation
- permission-aware visibility
- dense tables, structured panels and activity timelines
- responsive drawer on mobile

Avoid oversized launcher cards, heavy gradients, glassmorphism and neon/cyberpunk styling.

## Status semantics
- Healthy: `#63E6BE`
- Warning: `#FFB86B`
- Critical: `#FF6B6B`
- Product active state: `#FFC857`

## Agent instruction
Treat this guide and `tokens/brand-tokens.json` as authoritative. Reuse supplied assets instead of redrawing them unless explicitly requested.
