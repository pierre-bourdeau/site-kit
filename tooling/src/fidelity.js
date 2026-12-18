// Design fidelity: compares the geometry of Figma layers with the rendered HTML at the
// Reference Breakpoints (Desktop 1440, Mobile 320). Blocking: ±tolerance px per box.
// Visual report (Figma PNG, screenshot, diff): informative only.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const WIDTHS = [1440, 320];

/**
 * Correspondence file, one per page, written by Claude while building the page
 * (tests/fidelity/<page>.json). Layers are matched by Figma node id, never by name.
 *
 * @typedef {object} FidelitySpec
 * @property {string} page        Path of the page on the site, e.g. "/" or "/contact".
 * @property {string} figmaFile   Figma file key (from the figma.com/design/<key>/… URL).
 * @property {{ "1440"?: string, "320"?: string }} frames  Node id of the frame per width.
 * @property {{ node: string, selector: string, widths?: number[] }[]} elements
 *   A Figma layer and the CSS selector of its HTML element. `widths` limits the check to
 *   some frames (default: every width in `frames`). An element present on one side only
 *   is simply not listed.
 */

/** @returns {string[]} French error messages, empty when the spec is valid. */
export function validateSpec(spec, file = "spec") {
  const errors = [];
  const nodeId = /^I?\d+[:-]\d+(;\d+:\d+)*$/;
  if (typeof spec?.page !== "string" || !spec.page.startsWith("/"))
    errors.push(`${file} : « page » doit être un chemin qui commence par / (ex. "/contact").`);
  if (typeof spec?.figmaFile !== "string" || !spec.figmaFile)
    errors.push(`${file} : « figmaFile » manquant (la clé du fichier Figma).`);
  const frames = spec?.frames ?? {};
  const widths = Object.keys(frames).map(Number);
  if (!widths.length) errors.push(`${file} : « frames » doit donner au moins une frame (1440 ou 320).`);
  for (const w of widths) {
    if (!WIDTHS.includes(w)) errors.push(`${file} : largeur ${w} inconnue, seules 1440 et 320 sont des Breakpoints de référence.`);
    if (!nodeId.test(frames[w])) errors.push(`${file} : identifiant de frame « ${frames[w]} » invalide pour ${w}.`);
  }
  if (!Array.isArray(spec?.elements) || !spec.elements.length)
    errors.push(`${file} : « elements » doit lister au moins un calque.`);
  for (const [i, el] of (spec?.elements ?? []).entries()) {
    const where = `${file} : elements[${i}]`;
    if (!nodeId.test(el?.node ?? "")) errors.push(`${where} : identifiant de calque « ${el?.node} » invalide.`);
    if (typeof el?.selector !== "string" || !el.selector) errors.push(`${where} : « selector » manquant.`);
    for (const w of el?.widths ?? [])
      if (!widths.includes(w)) errors.push(`${where} : largeur ${w} sans frame correspondante dans « frames ».`);
  }
  return errors;
}

/** Node box relative to its frame's top-left corner. */
export const relativeBox = (box, frame) => ({
  x: box.x - frame.x,
  y: box.y - frame.y,
  width: box.width,
  height: box.height,
});

/** Compares two boxes; ok when every delta is within the tolerance. */
export function compareBoxes(expected, actual, tolerance = 1) {
  const deltas = {};
  for (const k of ["x", "y", "width", "height"]) deltas[k] = +(actual[k] - expected[k]).toFixed(2);
  return { ok: Object.values(deltas).every((d) => Math.abs(d) <= tolerance), deltas };
}

export function loadSpecs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ file: join(dir, f), spec: JSON.parse(readFileSync(join(dir, f), "utf8")) }));
}

/** Figma REST client with a disk cache keyed by file version. */
export function figmaClient({
  token = process.env.FIGMA_TOKEN,
  base = process.env.FIGMA_API_BASE ?? "https://api.figma.com",
  cacheDir = ".fidelity-cache",
} = {}) {
  if (!token) throw new Error("FIGMA_TOKEN manquant : crée un jeton personnel Figma (lecture seule, file_content:read).");
  const get = async (path, binary = false) => {
    // Rendered images come back as absolute (pre-signed) URLs: no token sent there.
    const res = await fetch(path.startsWith("http") ? path : base + path, binary ? {} : { headers: { "X-Figma-Token": token } });
    if (res.status === 429) throw new Error(`Figma limite les requêtes (429) sur ${path} : réessaie plus tard.`);
    if (!res.ok) throw new Error(`Figma ${res.status} sur ${path}`);
    return binary ? Buffer.from(await res.arrayBuffer()) : res.json();
  };
  const cached = async (name, load) => {
    const file = join(cacheDir, name);
    if (existsSync(file)) return readFileSync(file);
    const data = await load();
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(file, data);
    return data;
  };
  const hash = (s) => createHash("sha1").update(s).digest("hex").slice(0, 12);
  return {
    // depth=1 keeps the answer small: only the version is needed here.
    version: async (key) => (await get(`/v1/files/${key}?depth=1`)).version,
    nodes: async (key, ids, version) =>
      JSON.parse(
        await cached(`${key}-${version}-${hash(ids.join(","))}.json`, async () =>
          JSON.stringify(
            await get(`/v1/files/${key}/nodes?ids=${encodeURIComponent(ids.join(","))}&version=${version}&depth=1`),
          ),
        ),
      ).nodes,
    image: async (key, id, version) =>
      cached(`${key}-${version}-${hash(id)}.png`, async () => {
        const { images } = await get(
          `/v1/images/${key}?ids=${encodeURIComponent(id)}&scale=1&format=png&version=${version}`,
        );
        if (!images?.[id]) throw new Error(`Figma n'a pas pu rendre la frame ${id}.`);
        return get(images[id], true);
      }),
  };
}

/** Runs every spec against the site. Returns { failures, results }. */
export async function runFidelity({ base, pagesDir = "tests/fidelity", out = "fidelity-report", tolerance = 1, figma, chromium }) {
  const failures = [];
  const results = [];
  const specs = loadSpecs(pagesDir);
  if (!specs.length) failures.push(`Aucun fichier de correspondance dans ${pagesDir}/ : rien n'a été comparé.`);
  for (const { file, spec } of specs) {
    const errors = validateSpec(spec, file);
    if (errors.length) {
      failures.push(...errors);
      continue;
    }
    const version = await figma.version(spec.figmaFile);
    const ids = [...new Set([...Object.values(spec.frames), ...spec.elements.map((e) => e.node)])];
    const nodes = await figma.nodes(spec.figmaFile, ids, version);
    const box = (id) => nodes?.[id]?.document?.absoluteBoundingBox;
    const browser = await chromium.launch();
    try {
      for (const [w, frameId] of Object.entries(spec.frames)) {
        const width = Number(w);
        const frame = box(frameId);
        if (!frame) {
          failures.push(`${spec.page} @${width} : frame Figma ${frameId} introuvable (supprimée ou mauvais fichier ?).`);
          continue;
        }
        const page = await browser.newPage({ viewport: { width, height: Math.round(frame.height) } });
        await page.goto(new URL(spec.page, base).href, { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);
        const rows = [];
        for (const el of spec.elements.filter((e) => !e.widths || e.widths.includes(width))) {
          const node = box(el.node);
          if (!node) {
            failures.push(`${spec.page} @${width} : calque Figma ${el.node} introuvable (${el.selector}).`);
            continue;
          }
          const found = await page.$$eval(el.selector, (els) =>
            els.map((e) => {
              const r = e.getBoundingClientRect();
              return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
            }),
          );
          if (found.length !== 1) {
            failures.push(`${spec.page} @${width} : « ${el.selector} » trouve ${found.length} élément(s), il en faut exactement 1.`);
            continue;
          }
          const expected = relativeBox(node, frame);
          const { ok, deltas } = compareBoxes(expected, found[0], tolerance);
          rows.push({ ...el, expected, actual: found[0], deltas, ok });
          if (!ok)
            failures.push(
              `${spec.page} @${width} : ${el.selector} (calque ${el.node}) décalé de ${Object.entries(deltas)
                .filter(([, d]) => Math.abs(d) > tolerance)
                .map(([k, d]) => `${k} ${d > 0 ? "+" : ""}${d}px`)
                .join(", ")}.`,
            );
        }
        const shot = await page.screenshot({ fullPage: true });
        await page.close();
        results.push({ page: spec.page, width, rows, shot, figmaPng: await safe(() => figma.image(spec.figmaFile, frameId, version)) });
      }
    } finally {
      await browser.close();
    }
  }
  if (results.length) await writeReport(results, out);
  return { failures, results };
}

const safe = async (fn) => {
  try {
    return await fn();
  } catch {
    return null; // The visual report is informative: a missing image never blocks.
  }
};

async function writeReport(results, out) {
  const { PNG } = await import("pngjs");
  const { default: pixelmatch } = await import("pixelmatch");
  mkdirSync(out, { recursive: true });
  const sections = [];
  for (const [i, r] of results.entries()) {
    const name = `${i}-${r.page.replace(/\W+/g, "_") || "home"}-${r.width}`;
    writeFileSync(join(out, `${name}-site.png`), r.shot);
    let diffNote = "Image Figma indisponible.";
    if (r.figmaPng) {
      writeFileSync(join(out, `${name}-figma.png`), r.figmaPng);
      const a = PNG.sync.read(r.figmaPng);
      const b = PNG.sync.read(r.shot);
      const width = Math.min(a.width, b.width);
      const height = Math.min(a.height, b.height);
      const crop = (img) => {
        const c = new PNG({ width, height });
        PNG.bitblt(img, c, 0, 0, width, height, 0, 0);
        return c;
      };
      const diff = new PNG({ width, height });
      const n = pixelmatch(crop(a).data, crop(b).data, diff.data, width, height, { threshold: 0.1 });
      writeFileSync(join(out, `${name}-diff.png`), PNG.sync.write(diff));
      diffNote = `${((100 * n) / (width * height)).toFixed(2)} % de pixels différents (zone commune ${width}×${height}).`;
    }
    const rows = r.rows
      .map(
        (row) =>
          `<tr class="${row.ok ? "ok" : "ko"}"><td>${esc(row.selector)}</td><td>${row.node}</td><td>${Object.entries(row.deltas)
            .map(([k, d]) => `${k} ${d}`)
            .join(" · ")}</td></tr>`,
      )
      .join("");
    sections.push(`<section><h2>${esc(r.page)} @${r.width}</h2><p>${diffNote}</p>
<table><tr><th>Sélecteur</th><th>Calque</th><th>Écarts (px)</th></tr>${rows}</table>
<div class="imgs"><figure><figcaption>Figma</figcaption><img src="${name}-figma.png" alt=""></figure>
<figure><figcaption>Site</figcaption><img src="${name}-site.png" alt=""></figure>
<figure><figcaption>Différences</figcaption><img src="${name}-diff.png" alt=""></figure></div></section>`);
  }
  writeFileSync(
    join(out, "index.html"),
    `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Fidélité au design</title>
<style>body{font:14px system-ui;margin:2rem}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:.25rem .5rem}
.ko{background:#fdd}.imgs{display:grid;grid-template-columns:repeat(3,1fr);gap:1rem;align-items:start}img{width:100%;border:1px solid #ccc}</style>
<h1>Fidélité au design</h1>${sections.join("")}</html>`,
  );
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
