---
name: tokens-sync
description: Regenerate a Lumos for Astro site's CSS Tokens from Pierre's Figma variables export. Use when tokens/ changed, when Pierre says he re-exported his UI kit, or when `npm run tokens` reports questions.
---

# Tokens sync

The Figma export in `tokens/` is the only source of design values. `src/styles/tokens.css` is generated: never edit it.

1. Check the export layout: one folder per Figma collection (`Primitives/`, `Color/`, `Spacing/`, `Typography/`, `Grid/`, `Radius/`, `Stroke/`), one `<Mode>.tokens.json` per Mode. Modes are exactly `Light`/`Dark`/`Brand` or `Desktop`/`Mobile` (Tablet is ignored), or a single Mode.
2. Run `npm run tokens` (it calls `npx site-tooling tokens`).
3. If it fails:
   - **Errors** (bad layout, foreign library alias, unknown unit): quote them to Pierre in French and tell him what to fix in Figma or in the export. Don't fix them by editing the export.
   - **Questions**: ask Pierre all of them at once, numbered. Write each answer into `tokens.mapping.site.json` (this site only) or `tokens.mapping.json` (the reference kit, every future site): a `Collection/path` string, `Collection/path@Mobile|@Desktop` for a Lumos `-min`/`-max` pair, or `{ "value": "...", "source": "what Pierre said" }`.
   - Never answer a question yourself, never snap to a "close" Token, never guess a Mobile value.
4. Re-run until it prints the generated Themes, then `npm run build`.

Done when `npm run tokens -- --check` passes, the build succeeds, and every value added to a mapping file has a source Pierre gave.
