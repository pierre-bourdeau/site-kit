# site-kit, la Couche Claude

Plugin Claude Code partagé par tous les sites clients Lumos for Astro de Pierre Bourdeau : skills, agents de revue, hooks qualité et serveurs MCP. Les permissions (ce que Claude a le droit de faire) ne peuvent pas être livrées par un plugin : elles restent dans le `.claude/settings.json` de chaque site, copié depuis le Template.

## Installation (une fois par machine)

```bash
claude plugin marketplace add pierre-bourdeau/site-kit
claude plugin install site-kit@pierre-bourdeau
```

Puis, dans Claude Code : `/plugin` → Marketplaces → `pierre-bourdeau` → activer la mise à jour automatique. Sans ça, `claude plugin update site-kit@pierre-bourdeau` met à jour à la main.

## Contenu

**Skills** : `tokens-sync`, `build-from-figma`, `seo`, `rgaa`, `migration`, `contact-form`, `pre-launch`, `monitoring`, `handover`. Elles appellent l'outillage `npx site-tooling <commande>` (paquet `@pierre-bourdeau/site-tooling`, dossier `tooling/` de ce repo).

**Agents de revue indépendants** : `a11y-reviewer` (RGAA 4.1.2 / WCAG 2.2 AA), `seo-reviewer` (SEO, données structurées, recherche par IA), `security-reviewer` (CSP, en-têtes, secrets, RGPD zéro requête tierce). Ils lisent seulement, ne modifient rien.

**Hooks** (actifs uniquement dans un dossier qui contient `astro.config.mjs`) :
- avant une édition : refus de modifier les fichiers générés (`src/styles/tokens.css`, `dist/`, `.astro/`, `tests/fixtures/`), et refus d'une valeur en dur (couleur hex, `rgb()`, `hsl()`, px) dans le CSS de `src/` ;
- après une édition : Prettier, puis stylelint et eslint en `--fix`. Les erreurs restantes sont renvoyées à Claude ;
- avant de rendre la main : si le site a des modifications, `npm run check` doit passer.

**Serveurs MCP** : Figma (distant, connexion OAuth au premier usage), Chrome DevTools, Playwright, Context7. Si Figma ou Context7 sont déjà connectés comme connecteurs claude.ai, tu les verras en double : désactive l'une des deux copies dans `/mcp`.

## Tests

```bash
node --test plugin/hooks/test/hooks.test.mjs
claude plugin validate plugin
```
