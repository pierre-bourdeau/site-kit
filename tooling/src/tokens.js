// Figma variables (native DTCG export) → CSS custom properties for a Lumos for Astro site.
// Never invents a value: anything it cannot place becomes an error or a question.
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, basename } from "node:path";

const THEMES = ["Light", "Dark", "Brand"];
const FORMATS = ["Desktop", "Mobile"];
const IGNORED_MODES = ["Tablet"];
const LENGTH_SCOPES = ["WIDTH_HEIGHT", "GAP", "CORNER_RADIUS", "FONT_SIZE", "STROKE_FLOAT"];
const PLAIN_SCOPES = ["FONT_STYLE", "FONT_WEIGHT", "OPACITY"];
const VIEWPORT_MIN = 320;
const VIEWPORT_MAX = 1440;

export const cssName = (collection, path) =>
  "--" +
  `${collection}/${path}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function* walk(node, path = []) {
  if (node && typeof node === "object" && "$value" in node) {
    yield [path.join("/"), node];
    return;
  }
  for (const [key, child] of Object.entries(node ?? {}))
    if (!key.startsWith("$")) yield* walk(child, [...path, key]);
}

/** Reads `<dir>/<Collection>/<Mode>.tokens.json`. Returns { collections, errors }. */
export function readExport(dir) {
  const errors = [];
  const collections = {};
  if (!existsSync(dir)) return { collections, errors: [`Dossier de Tokens introuvable : ${dir}`] };
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (entry.startsWith(".") || entry === "README.md") continue;
    if (!statSync(full).isDirectory()) {
      errors.push(
        `Fichier « ${entry} » à la racine de ${dir} : range chaque export dans un dossier nommé comme sa collection Figma (par exemple Primitives/, Radius/, Stroke/).`,
      );
      continue;
    }
    const modes = {};
    for (const file of readdirSync(full)) {
      if (file.startsWith(".")) continue;
      const mode = file.replace(/\.tokens\.json$/, "");
      if (mode === file || /\s\d+$/.test(mode)) {
        errors.push(`${entry}/${file} : nom de fichier inattendu, attendu « <Mode>.tokens.json ».`);
        continue;
      }
      if (IGNORED_MODES.includes(mode)) continue;
      modes[mode] = Object.fromEntries(walk(JSON.parse(readFileSync(join(full, file), "utf8"))));
    }
    const names = Object.keys(modes);
    let kind;
    if (names.length === 1) kind = "single";
    else if (names.every((m) => THEMES.includes(m)) && names.includes("Light")) kind = "theme";
    else if (FORMATS.every((m) => names.includes(m)) && names.length === 2) kind = "format";
    else {
      errors.push(
        `Collection ${entry} : Modes « ${names.join(", ")} » non reconnus. Attendu un seul Mode, ou Light/Dark/Brand, ou Desktop/Mobile.`,
      );
      continue;
    }
    collections[entry] = { kind, modes };
  }
  return { collections, errors };
}

const rem = (px) => `${+(px / 16).toFixed(4)}rem`;

/** Fluid value between the Mobile (320) and Desktop (1440) Formats, like Lumos's clamp. */
export function fluid(min, max) {
  if (min === max) return rem(min);
  const slope = (max - min) / (VIEWPORT_MAX - VIEWPORT_MIN);
  const intercept = min - slope * VIEWPORT_MIN;
  const [lo, hi] = min < max ? [min, max] : [max, min];
  return `clamp(${rem(lo)}, ${rem(intercept)} + ${+(slope * 100).toFixed(4)}vw, ${rem(hi)})`;
}

function hex({ hex, alpha }) {
  const base = hex.toLowerCase();
  if (alpha === undefined || alpha >= 0.999) return base;
  return base + Math.round(alpha * 255).toString(16).padStart(2, "0");
}

export function generate({ tokensDir, baseCss, mapping }) {
  const errors = [];
  const questions = [];
  const { collections, errors: readErrors } = readExport(tokensDir);
  errors.push(...readErrors);
  const unitlessList = mapping.unitless ?? [];
  const isUnitless = (id) => unitlessList.some((p) => (p.endsWith("/") ? id.startsWith(p) : id === p));
  // Primitives hidden from publishing have no Figma scope: their unit comes from the mapping.
  const lengths = mapping.lengths ?? [];
  const seen = new Map();

  const missing = new Set();
  const aliasOf = (token) => {
    const alias = token.$extensions?.["com.figma.aliasData"];
    if (!alias) return null;
    const target = alias.targetVariableSetName;
    if (!collections[target]) {
      if (missing.has(target)) return null;
      missing.add(target);
      errors.push(
        `Alias vers « ${target}/${alias.targetVariableName} » : la collection « ${target} » n'est pas dans l'export (bibliothèque externe ?). Exporte-la ou détache la variable.`,
      );
      return null;
    }
    return `var(${cssName(target, alias.targetVariableName)})`;
  };

  const render = (id, token) => {
    const { $type: type, $value: value } = token;
    if (type === "color") return hex(value);
    if (type === "string") return JSON.stringify(value);
    if (type === "number") {
      const scopes = token.$extensions?.["com.figma.scopes"] ?? [];
      if (isUnitless(id) || scopes.some((s) => PLAIN_SCOPES.includes(s))) return String(value);
      if (scopes.some((s) => LENGTH_SCOPES.includes(s)) || lengths.some((p) => id.startsWith(p))) return rem(value);
      errors.push(`${id} : unité inconnue (portées Figma ${scopes.join(", ") || "aucune"}). Ajoute-le à « unitless » ou donne-lui une portée.`);
      return null;
    }
    errors.push(`${id} : type « ${type} » non géré.`);
    return null;
  };

  // Figma variables, under their own names.
  const root = [];
  const themed = { Light: [], Dark: [], Brand: [] };
  for (const [collection, { kind, modes }] of Object.entries(collections)) {
    const first = Object.values(modes)[0];
    for (const path of Object.keys(first)) {
      const id = `${collection}/${path}`;
      const name = cssName(collection, path);
      if (seen.has(name)) errors.push(`${id} et ${seen.get(name)} donnent le même nom CSS ${name}.`);
      seen.set(name, id);
      if (kind === "theme") {
        for (const [mode, tokens] of Object.entries(modes)) {
          if (!tokens[path]) {
            errors.push(`${id} : absent du Mode ${mode}.`);
            continue;
          }
          const value = aliasOf(tokens[path]) ?? render(id, tokens[path]);
          if (value) themed[mode].push(`  ${name}: ${value};`);
        }
      } else if (kind === "format") {
        const d = modes.Desktop[path];
        const m = modes.Mobile[path];
        if (!d || !m) {
          errors.push(`${id} : il manque la valeur ${d ? "Mobile" : "Desktop"}.`);
          continue;
        }
        const scopes = d.$extensions?.["com.figma.scopes"] ?? [];
        const isLength = d.$type === "number" && !isUnitless(id) && scopes.some((s) => LENGTH_SCOPES.includes(s));
        if (isLength) root.push(`  ${name}: ${fluid(m.$value, d.$value)};`);
        else if (JSON.stringify(d.$value) === JSON.stringify(m.$value)) {
          const value = aliasOf(d) ?? render(id, d);
          if (value) root.push(`  ${name}: ${value};`);
        } else {
          const dv = render(id, d);
          const mv = render(id, m);
          root.push(`  ${name}: ${mv};`, `  ${name}--desktop: ${dv};`);
        }
      } else {
        const token = first[path];
        const value = aliasOf(token) ?? render(id, token);
        if (value) root.push(`  ${name}: ${value};`);
      }
    }
  }

  // Lumos tokens, pointed at the Figma variables.
  const lumos = parseLumos(baseCss);
  const entries = { ...(mapping.lumos ?? {}) };
  const lumosRoot = [];
  const lumosThemed = [];
  for (const [prop, { values, themedProp }] of lumos) {
    const entry = entries[prop];
    delete entries[prop];
    if (entry === undefined) {
      if (!isDerived(values)) questions.push(`${prop} (valeur Lumos : ${values[0]}) : à quoi le relier dans l'UI kit ?`);
      continue;
    }
    if (entry.keep) continue;
    if (entry.ask) {
      questions.push(`${prop} : ${entry.ask}`);
      continue;
    }
    let value;
    if (typeof entry === "string") value = resolveRef(entry, collections, errors);
    else if (entry.value !== undefined) value = entry.value;
    else errors.push(`${prop} : entrée de correspondance invalide ${JSON.stringify(entry)}.`);
    if (value == null) continue;
    (themedProp ? lumosThemed : lumosRoot).push(`  ${prop}: ${value};`);
  }
  for (const prop of Object.keys(entries)) errors.push(`${prop} : présent dans la correspondance mais absent de base.css.`);

  const themes = Object.keys(collections).length
    ? THEMES.filter((t) => Object.values(collections).some((c) => c.kind === "theme" && c.modes[t]))
    : [];
  const selectors = themeSelectors(baseCss);
  const blocks = [`:root {\n${[...root, ...lumosRoot].join("\n")}\n}`];
  for (const theme of themes)
    blocks.push(`${selectors[theme]} {\n${[...themed[theme], ...lumosThemed].join("\n")}\n}`);

  const css = `/* Généré par site-tooling tokens depuis tokens/. Ne pas modifier : relance \`npm run tokens\`. */\n\n${blocks.join("\n\n")}\n`;
  return { css, errors, questions, themes };
}

function resolveRef(ref, collections, errors) {
  const [id, format] = ref.split("@");
  const slash = id.indexOf("/");
  const collection = collections[id.slice(0, slash)];
  const path = id.slice(slash + 1);
  if (!collection || !Object.values(collection.modes)[0][path]) {
    errors.push(`Correspondance : « ${ref} » n'existe pas dans l'export.`);
    return null;
  }
  if (!format) return `var(${cssName(id.slice(0, slash), path)})`;
  if (collection.kind !== "format" || !FORMATS.includes(format)) {
    errors.push(`Correspondance : « ${ref} » demande un Format, mais la collection n'a pas les Modes Desktop/Mobile.`);
    return null;
  }
  return String(collection.modes[format][path].$value); // Lumos -min/-max are unitless px.
}

// A Lumos property that only combines other properties is mechanics, not a design value.
const FORMULA = /\/ 16 \* 1rem|\* 100vw|\* -1\b/g;
export function isDerived(values) {
  return values.every((v) => {
    const rest = v.replace(/var\(--[a-z0-9-]+\)/g, "").replace(FORMULA, "");
    return !/[#"'\d]/.test(rest) && !/\b(black|white|system-ui|sans-serif|serif|ease|linear)\b/.test(rest);
  });
}

/** Map of Lumos custom properties in base.css → { values, themedProp }. */
export function parseLumos(css) {
  const props = new Map();
  for (const block of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const themedProp = /theme-/.test(block[1]) && !/\[class\*=/.test(block[1]);
    for (const decl of block[2].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
      const entry = props.get(decl[1]) ?? { values: [], themedProp };
      entry.values.push(decl[2].trim());
      entry.themedProp ||= themedProp;
      props.set(decl[1], entry);
    }
  }
  return props;
}

function themeSelectors(css) {
  const found = {};
  for (const block of css.matchAll(/([^{}]+)\{[^{}]*--background:/g)) {
    const selector = block[1].replace(/\/\*[\s\S]*?\*\//g, "").trim();
    if (selector.includes(":root")) found.Light = selector;
    else if (selector.startsWith(".theme-dark")) found.Dark = selector;
    else if (selector.startsWith(".theme-brand")) found.Brand = selector;
  }
  return found;
}

export const exportName = (dir) => basename(dir);
