import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { execSync } from "node:child_process";

const hook = (name) => new URL(`../${name}`, import.meta.url).pathname;
const run = (name, input) => spawnSync("node", [hook(name)], { input: JSON.stringify(input), encoding: "utf8" });

const site = mkdtempSync(join(tmpdir(), "site kit "));
writeFileSync(join(site, "astro.config.mjs"), "export default {}\n");
mkdirSync(join(site, "src/components"), { recursive: true });
const edit = (path, input) => run("guard-edit.mjs", { tool_name: "Edit", tool_input: { file_path: join(site, path), ...input } });

test("blocks edits to generated files", () => {
  const r = edit("src/styles/tokens.css", { new_string: "a{}" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /npm run tokens/);
  assert.equal(edit("dist/index.html", { new_string: "x" }).status, 2);
  assert.equal(edit("tests/fixtures/tokens/nectar/Color/Light.tokens.json", { new_string: "x" }).status, 2);
});

test("blocks hard-coded values in styles", () => {
  const r = edit("src/components/Hero.astro", { new_string: '<style is:global>.hero_wrap { color: #af6e5a; padding: 24px; }</style>' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /#af6e5a/);
  assert.match(r.stderr, /24px/);
  assert.equal(edit("src/styles/x.css", { content: ".a { background: rgb(0 0 0); }" }).status, 2);
  assert.equal(run("guard-edit.mjs", { tool_name: "MultiEdit", tool_input: { file_path: join(site, "src/a.css"), edits: [{ new_string: ".a{margin:3px}" }] } }).status, 2);
});

test("allows tokens, hairlines, anchors and files outside a site", () => {
  assert.equal(edit("src/components/Hero.astro", { new_string: '<a href="#main">x</a><style is:global>.a { padding: var(--space-4); border: 1px solid var(--border); }</style>' }).status, 0);
  assert.equal(edit("src/styles/base.css", { new_string: "--x: #fff;" }).status, 0);
  assert.equal(edit("src/pages/index.astro", { new_string: "<p>Prix : 24px</p>" }).status, 0);
  assert.equal(run("guard-edit.mjs", { tool_input: { file_path: join(tmpdir(), "other.css"), content: "a{color:#000}" } }).status, 0);
});

test("lint hook is silent outside a site or without linters", () => {
  writeFileSync(join(site, "src/a.css"), ".a{}\n");
  assert.equal(run("lint-after-edit.mjs", { tool_input: { file_path: join(site, "src/a.css") } }).status, 0);
  assert.equal(run("lint-after-edit.mjs", { tool_input: { file_path: join(tmpdir(), "nope.css") } }).status, 0);
});

test("stop hook: runs npm run check only when the site has changes, never loops", () => {
  writeFileSync(join(site, "package.json"), JSON.stringify({ scripts: { check: "echo boom && exit 1" } }));
  assert.equal(run("stop-check.mjs", { cwd: site, stop_hook_active: true }).status, 0);
  execSync("git init -q", { cwd: site });
  const r = run("stop-check.mjs", { cwd: site, stop_hook_active: false });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /npm run check/);
  writeFileSync(join(site, "package.json"), JSON.stringify({ scripts: { check: "exit 0" } }));
  assert.equal(run("stop-check.mjs", { cwd: site, stop_hook_active: false }).status, 0);
  assert.equal(run("stop-check.mjs", { cwd: tmpdir(), stop_hook_active: false }).status, 0);
});
