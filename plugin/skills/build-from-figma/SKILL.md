---
name: build-from-figma
description: Build or update a page or component of a Lumos for Astro client site from Pierre's Figma mockups (Desktop 1440 and Mobile 320 frames). Use when Pierre shares a Figma link or asks to code a page from the design. Replaces lumos-import-figma for design values.
---

# Build from Figma

Claude never designs. Every value comes from the UI kit; a missing value is a question for Pierre.

1. Read `LUMOS.md` and `AGENTS.md` of the site, and follow their conventions.
2. Make sure the Tokens are current (skill `tokens-sync`).
3. For each page, take the Desktop (1440) and Mobile (320) frames:
   - `get_screenshot` of each frame, to see the design;
   - `get_design_context` for structure and the variables bound to each layer;
   - `get_variable_defs` when you need a variable's name.
4. Build from the site's existing components first (Section, ContentWrapper, Grid, Heading, Button…). Create a component only when it owns CSS or JS, as `LUMOS.md` says.
5. Use only Tokens (`var(--…)`). When a layer has a value not bound to a variable (raw colour, size, spacing), stop and ask Pierre which Token it should be. Don't copy the raw value, and don't pick the nearest Token.
6. Any animation or interaction: use the `motion-library` skill first (`pnpm add-anim` route only). Only write one by hand if the library has nothing, and say so to Pierre.
7. Write the correspondence file `tests/fidelity/<page>.json` while you build:

   ```json
   { "figma": { "fileKey": "…", "desktop": "<frame node id>", "mobile": "<frame node id>" },
     "elements": { "12:345": ".hero_wrap", "12:346": ".hero_title" } }
   ```

   Map each Figma layer that has a code counterpart, by node id. Layers that exist on one side only stay out. Pierre never renames his layers.
8. Run `npx site-tooling fidelity` and fix every element outside ±1 px at 1440 and 320. Show Pierre the visual report for the rest.
9. Intermediate widths (tablet) are not designed: check there is no horizontal overflow, then let Pierre judge them visually.

Done when the build, lint and `npm run check` pass, fidelity is within ±1 px at 1440 and 320, every unbound value was asked, and Pierre has the report link.
