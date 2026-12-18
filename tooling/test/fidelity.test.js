import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { compareBoxes, relativeBox, validateSpec, figmaClient, runFidelity } from "../src/fidelity.js";
import { runOverflow } from "../src/overflow.js";

test("relativeBox: position par rapport au coin de la frame", () => {
  assert.deepEqual(relativeBox({ x: 1020, y: 2030, width: 100, height: 40 }, { x: 1000, y: 2000 }), {
    x: 20,
    y: 30,
    width: 100,
    height: 40,
  });
});

test("compareBoxes: tolérance ±1px incluse, au-delà en échec", () => {
  const e = { x: 20, y: 30, width: 100, height: 40 };
  assert.equal(compareBoxes(e, { x: 21, y: 29, width: 100.5, height: 40 }).ok, true);
  const r = compareBoxes(e, { x: 21.5, y: 30, width: 100, height: 40 });
  assert.equal(r.ok, false);
  assert.equal(r.deltas.x, 1.5);
  assert.equal(compareBoxes(e, { x: 22, y: 30, width: 100, height: 40 }, 2).ok, true);
});

test("validateSpec: messages clairs", () => {
  const ok = { page: "/", figmaFile: "abc", frames: { 1440: "1:2" }, elements: [{ node: "3:4", selector: ".a" }] };
  assert.deepEqual(validateSpec(ok), []);
  const bad = validateSpec({ page: "home", frames: { 768: "x" }, elements: [{ node: "?", widths: [320] }] });
  assert.ok(bad.some((e) => e.includes("« page »")));
  assert.ok(bad.some((e) => e.includes("figmaFile")));
  assert.ok(bad.some((e) => e.includes("largeur 768")));
  assert.ok(bad.some((e) => e.includes("« selector » manquant")));
  assert.ok(bad.some((e) => e.includes("largeur 320 sans frame")));
});

const html = `<!doctype html><html><body style="margin:0">
<div class="hero_title" style="position:absolute;left:20px;top:30px;width:100px;height:40px;background:#000"></div>
<div class="hero_text" style="position:absolute;left:20px;top:100px;width:200px;height:20px"></div>
</body></html>`;

function serve(handler) {
  return new Promise((resolve) => {
    const server = createServer(handler).listen(0, () => resolve({ server, url: `http://localhost:${server.address().port}` }));
  });
}

async function chromiumOrSkip(t) {
  try {
    const { chromium } = await import("playwright");
    const b = await chromium.launch();
    await b.close();
    return chromium;
  } catch {
    t.skip("Chromium de Playwright non installé (npx playwright install chromium).");
    return null;
  }
}

test("runFidelity: API Figma simulée, cache par version, écarts détectés", async (t) => {
  const chromium = await chromiumOrSkip(t);
  if (!chromium) return;
  const png = PNG.sync.write(new PNG({ width: 1440, height: 500 }));
  let nodeCalls = 0;
  const figma = await serve((req, res) => {
    const u = new URL(req.url, "http://x");
    if (u.pathname === "/img.png") return res.end(png);
    if (req.headers["x-figma-token"] !== "test") return res.writeHead(403).end();
    res.setHeader("content-type", "application/json");
    if (u.pathname === "/v1/files/KEY") return res.end(JSON.stringify({ version: "7" }));
    if (u.pathname === "/v1/files/KEY/nodes") {
      nodeCalls++;
      const doc = (x, y, width, height) => ({ document: { absoluteBoundingBox: { x, y, width, height } } });
      return res.end(
        JSON.stringify({
          version: "7",
          nodes: { "1:1": doc(1000, 2000, 1440, 500), "1:2": doc(1020, 2030, 100, 40), "1:3": doc(1020, 2105, 200, 20) },
        }),
      );
    }
    if (u.pathname === "/v1/images/KEY") return res.end(JSON.stringify({ err: null, images: { "1:1": `${figmaUrl}/img.png` } }));
    res.writeHead(404).end();
  });
  const figmaUrl = figma.url;
  const site = await serve((req, res) => res.end(html));
  const dir = mkdtempSync(join(tmpdir(), "fidelity-"));
  mkdirSync(join(dir, "pages"));
  writeFileSync(
    join(dir, "pages/home.json"),
    JSON.stringify({
      page: "/",
      figmaFile: "KEY",
      frames: { 1440: "1:1" },
      elements: [
        { node: "1:2", selector: ".hero_title" },
        { node: "1:3", selector: ".hero_text" },
        { node: "9:9", selector: ".hero_title" },
      ],
    }),
  );
  try {
    const client = figmaClient({ token: "test", base: figmaUrl, cacheDir: join(dir, "cache") });
    const opts = { base: site.url, pagesDir: join(dir, "pages"), out: join(dir, "report"), figma: client, chromium };
    const { failures } = await runFidelity(opts);
    assert.ok(failures.some((f) => f.includes(".hero_text") && f.includes("y -5px")), failures.join("\n"));
    assert.ok(failures.some((f) => f.includes("calque Figma 9:9 introuvable")));
    assert.ok(!failures.some((f) => f.includes(".hero_title (calque 1:2)")));
    assert.ok(existsSync(join(dir, "report/index.html")));
    await runFidelity(opts);
    assert.equal(nodeCalls, 1, "la seconde passe lit le cache");
  } finally {
    figma.server.close();
    site.server.close();
  }
});

test("runOverflow: détecte un débordement horizontal", async (t) => {
  const chromium = await chromiumOrSkip(t);
  if (!chromium) return;
  const site = await serve((req, res) =>
    res.end(req.url === "/wide" ? `<body style="margin:0"><div style="width:400px;height:10px"></div>` : `<body style="margin:0">ok`),
  );
  try {
    const failures = await runOverflow({ base: site.url, paths: ["/", "/wide"], widths: [320, 1440], chromium });
    assert.deepEqual(failures, ["/wide @320 : débordement horizontal de 80px."]);
  } finally {
    site.server.close();
  }
});
