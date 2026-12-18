// PreToolUse (Edit|Write|MultiEdit): no edits to generated files, no hard-coded design values.
import { pathToFileURL } from "node:url";
import { payload, siteRoot, rel, block } from "./site.mjs";

const GENERATED = [/^src\/styles\/tokens\.css$/, /^dist\//, /^\.astro\//, /^tests\/fixtures\//];
const VALUE_FILES = /^src\/.*\.(css|astro)$/;
const TOKEN_SOURCES = ["src/styles/tokens.css", "src/styles/base.css"];

/** CSS a piece of new text carries: the whole text for .css, style blocks and attributes for .astro. */
export function cssOf(file, text) {
  if (file.endsWith(".css")) return text;
  const blocks = [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  const attrs = [...text.matchAll(/\bstyle\s*=\s*["']([^"']*)["']/g)].map((m) => m[1]);
  return [...blocks, ...attrs].join("\n");
}

/** Hard-coded design values found in CSS. 0/1px hairlines are allowed, as in Lumos's stylelint config. */
export function hardValues(css) {
  const found = new Set();
  for (const m of css.matchAll(/#[0-9a-f]{3,8}\b/gi)) found.add(m[0]);
  for (const m of css.matchAll(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/gi)) found.add(m[0] + "…)");
  for (const m of css.matchAll(/(?<![\w.-])-?\d*\.?\d+px\b/g)) if (!/^-?[01]px$/.test(m[0])) found.add(m[0]);
  return [...found];
}

export function check({ tool_input: input = {} }) {
  const file = input.file_path;
  if (!file) return null;
  const root = siteRoot(file);
  if (!root) return null;
  const path = rel(root, file);
  if (GENERATED.some((re) => re.test(path)))
    return `${path} est un fichier généré : ne le modifie pas à la main. Pour les Tokens, change l'export Figma dans tokens/ puis lance \`npm run tokens\`.`;
  if (!VALUE_FILES.test(path) || TOKEN_SOURCES.includes(path)) return null;
  const text = [input.content, input.new_string, ...(input.edits ?? []).map((e) => e.new_string)].filter(Boolean).join("\n");
  const values = hardValues(cssOf(path, text));
  if (values.length)
    return `Valeur en dur dans ${path} (${values.join(", ")}) : utilise un Token. S'il manque, pose la question à Pierre au lieu d'inventer une valeur.`;
  return null;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const reason = check(payload());
  if (reason) block(reason);
}
