# site-kit

Outils partagés par les sites vitrines de Pierre Bourdeau, construits sur [Lumos for Astro](https://github.com/lumosframework/lumos-for-astro) et hébergés sur Cloudflare. Claude Code écrit l'essentiel du code ; ce dépôt fournit ce qui le guide et ce qui le vérifie.

Ce dépôt ne contient pas de site. Chaque site part du Template `site-base`, qui installe ces outils.

## Contenu

| Dossier | Quoi | Distribution |
|---|---|---|
| [`plugin/`](plugin/) | La Couche Claude : skills, agents de revue, hooks qualité, serveurs MCP | Plugin Claude Code, marketplace `pierre-bourdeau` |
| [`tooling/`](tooling/) | `site-tooling`, les générateurs et contrôles appelés par `npm run check` et la CI | Paquet npm `@pierre-bourdeau/site-tooling` |

## Le plugin

```bash
claude plugin marketplace add pierre-bourdeau/site-kit
claude plugin install site-kit@pierre-bourdeau
```

Détails (skills, hooks, MCP, mises à jour) : [plugin/README.md](plugin/README.md).

## L'outillage

Installé par le Template en dépendance de développement, puis lancé avec `npx site-tooling <commande>` :

| Commande | Rôle |
|---|---|
| `tokens` | Convertit l'export de variables Figma (DTCG) en `src/styles/tokens.css` via `tokens.mapping.json`. N'invente aucune valeur : ce qui manque devient une question. `--check` vérifie que le fichier est à jour. |
| `fidelity` | Compare les pages construites aux frames Figma, à 1440 et 320 px, à ±1 px près. |
| `overflow` | Cherche les débordements horizontaux sur toute la plage de largeurs. |
| `migrate` | Inventaire des anciennes URL, puis vérification des redirections 301. |
| `check-legal` | Vérifie que `site.config.json` contient les informations légales obligatoires et que l'audit RGAA est renseigné. |
| `check-external` | Vérifie que le site construit ne charge aucune ressource tierce. |

Node 22.12 ou plus récent.

## Développement

```bash
cd tooling && npm install && npm test
node --test plugin/hooks/test/hooks.test.mjs
claude plugin validate plugin
```

## État

Version 0.1.0. Le paquet n'est pas encore publié sur npm : en attendant, le Template le référence en `file:../site-kit/tooling`.

## Licence

[MIT](LICENSE). Lumos for Astro, dont s'inspirent les sites, est sous licence MIT de Timothy Ricks.
