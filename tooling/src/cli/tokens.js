import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { generate } from "../tokens.js";

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

/** Base mapping, then the site's own mapping on top. */
export function loadMapping(files) {
  const mapping = { unitless: [], lengths: [], lumos: {} };
  for (const file of files) {
    if (!existsSync(file)) continue;
    const m = readJson(file);
    mapping.unitless.push(...(m.unitless ?? []));
    mapping.lengths.push(...(m.lengths ?? []));
    Object.assign(mapping.lumos, m.lumos ?? {});
  }
  return mapping;
}

export async function run(args) {
  const { values } = parseArgs({
    args,
    options: {
      tokens: { type: "string", default: "tokens" },
      mapping: { type: "string", multiple: true, default: ["tokens.mapping.json", "tokens.mapping.site.json"] },
      base: { type: "string", default: "src/styles/base.css" },
      out: { type: "string", default: "src/styles/tokens.css" },
      check: { type: "boolean", default: false },
    },
  });

  const hasExport = existsSync(values.tokens) && readdirSync(values.tokens).some((f) => !f.startsWith(".") && f !== "README.md");
  if (!hasExport) {
    console.warn(`Aucun export Figma dans ${values.tokens}/ : les valeurs par défaut de Lumos restent en place (Template uniquement).`);
    const css = "/* Généré par site-tooling tokens. Aucun export Figma : valeurs Lumos par défaut. */\n";
    return finish(values, css);
  }

  const result = generate({
    tokensDir: values.tokens,
    baseCss: readFileSync(values.base, "utf8"),
    mapping: loadMapping(values.mapping),
  });

  if (result.errors.length) {
    console.error(`\n${result.errors.length} erreur(s) dans l'export ou la correspondance :`);
    for (const e of result.errors) console.error(`  ✗ ${e}`);
  }
  if (result.questions.length) {
    console.error(`\n${result.questions.length} question(s) pour Pierre (le générateur n'invente aucune valeur) :`);
    result.questions.forEach((q, i) => console.error(`  ${i + 1}. ${q}`));
  }
  if (result.errors.length || result.questions.length) return 1;
  console.log(`Tokens générés : Thèmes ${result.themes.join(", ")}.`);
  return finish(values, result.css);
}

function finish(values, css) {
  if (values.check) {
    const current = existsSync(values.out) ? readFileSync(values.out, "utf8") : "";
    if (current !== css) {
      console.error(`${values.out} n'est pas à jour avec tokens/ : lance \`npm run tokens\`.`);
      return 1;
    }
    return 0;
  }
  writeFileSync(values.out, css);
  return 0;
}
