---
name: rgaa
description: Accessibility of a Lumos for Astro client site against RGAA 4.1.2 / WCAG 2.2 AA, automated tests plus the manual checklist and the accessibility statement. Use when building UI, before launch, or when Pierre asks about accessibility or the déclaration d'accessibilité.
---

# RGAA 4.1.2 / WCAG 2.2 AA

1. Automated (blocking in `npm run check` and CI): axe-core through Playwright on every page, light and dark Themes, at 320 and 1440; keyboard tests (tab order, visible focus, no keyboard trap in nav and modals); the jsx-a11y lint rules.
2. Fix at the source: semantic HTML first, ARIA only when HTML can't express it. Contrast problems come from Tokens: tell Pierre which pair fails and its ratio, don't change a colour yourself.
3. Manual: the checklist `docs/rgaa-checklist.md` in the site lists only the criteria tools can't judge (relevance of alt text, reading order, link purpose, captions, consistent navigation…). Prepare it with your own findings, then Pierre ticks it. Never mark a criterion as passing on his behalf.
4. The accessibility statement page is generated from that checklist. The production build fails while the checklist has unanswered criteria.
5. Run the `a11y-reviewer` agent and fix its findings.

Done when axe reports zero violations on every page in both Themes and widths, keyboard tests pass, a11y-reviewer has no high finding, and the checklist is ready for Pierre.
