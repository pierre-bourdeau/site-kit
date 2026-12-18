import { test } from "node:test";
import assert from "node:assert/strict";
import { generate, fluid, isDerived, cssName } from "../src/tokens.js";
import { findExternal } from "../src/external.js";
import { checkLegal, checkRgaa } from "../src/legal.js";

const fixture = (p) => new URL(`./fixtures/${p}`, import.meta.url).pathname;
const BASE = `:root { --space-4-min: 20; --space-4-max: 24; --site-width: calc(100% - var(--x) * 2); --h1: clamp(var(--a) / 16 * 1rem, var(--b) * 100vw, var(--c) / 16 * 1rem); }
:root, .theme-light { --background: #fff; --text: #000; }
.theme-dark, .theme-light .theme-invert { --background: #000; --text: #fff; }`;

test("fluid clamp matches both Formats", () => {
  assert.equal(fluid(16, 16), "1rem");
  assert.equal(fluid(32, 40), "clamp(2rem, 1.8571rem + 0.7143vw, 2.5rem)");
});

test("css names are kebab-case and accent-free", () => assert.equal(cssName("Typography", "Size/Body - Small"), "--typography-size-body-small"));

test("formulas are mechanics, literal values are design decisions", () => {
  assert.equal(isDerived(["clamp(var(--a) / 16 * 1rem, var(--b) * 100vw, var(--c) / 16 * 1rem)"]), true);
  assert.equal(isDerived(["var(--light-100)"]), true);
  assert.equal(isDerived(["calc(100% - var(--x) * 2)"]), false);
  assert.equal(isDerived(["#fff"]), false);
});

test("generates themes, aliases and fluid sizes, and asks instead of inventing", () => {
  const mapping = { lumos: { "--space-4-min": "Spacing/M@Mobile", "--space-4-max": "Spacing/M@Desktop", "--text": "Color/Text", "--site-width": { keep: "mechanics" } } };
  const r = generate({ tokensDir: fixture("kit"), baseCss: BASE, mapping });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.themes, ["Light", "Dark"]);
  assert.match(r.css, /--color-text: var\(--primitives-color-ink\);/);
  assert.match(r.css, /--color-text: #fafafa80;/);
  assert.match(r.css, /--spacing-m: clamp\(2rem/);
  assert.match(r.css, /--space-4-min: 32;/);
  assert.equal(r.questions.length, 1);
  assert.match(r.questions[0], /^--background /);
});

test("refuses unknown references and stray root files", () => {
  const r = generate({ tokensDir: fixture("kit"), baseCss: BASE, mapping: { lumos: { "--text": "Color/Nope" } } });
  assert.ok(r.errors.some((e) => e.includes("Color/Nope")));
});

test("finds third-party loads, ignores links, JSON-LD and allowed origins", () => {
  const found = findExternal(fixture("dist"), { allowed: ["https://media.client.fr"] });
  assert.deepEqual(found.map((f) => f.url).sort(), ["//cdn.example.com/b.png", "https://fonts.googleapis.com/css?family=X"]);
});

test("legal check lists every missing field and validates the SIRET", () => {
  const errors = checkLegal({ lang: "fr", url: "https://client.fr", company: { siret: "123", address: {} }, host: {} });
  assert.ok(errors.some((e) => e.includes("company.siret doit contenir 14 chiffres")));
  assert.ok(errors.some((e) => e.includes("publicationDirector")));
});

test("RGAA checklist must be complete", () => {
  assert.equal(checkRgaa({ criteria: { "1.1": "C" }, auditDate: "2026-12-18", pagesAudited: ["/"] }).length, 0);
  assert.equal(checkRgaa({ criteria: { "1.1": null, "1.2": "OK" }, auditDate: null, pagesAudited: [] }).length, 4);
});
