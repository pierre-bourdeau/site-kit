import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  normalizePath, parseRobots, parseSitemap, parseRedirects, matchRule, verify, inventory, toCsv, readCsvPaths, cdxUrl,
} from "../src/migrate.js";

test("normalizePath drops fragments, sorts query, keeps trailing slash, rejects other origins", () => {
  const o = "https://old.fr";
  assert.equal(normalizePath("/a/?b=2&a=1#x", o), "/a/?a=1&b=2");
  assert.equal(normalizePath("/a", o), "/a");
  assert.equal(normalizePath("https://other.fr/a", o), null);
  assert.equal(normalizePath("mailto:x@y.fr", o), null);
});

test("parseRobots and parseSitemap", () => {
  const r = parseRobots("User-agent: Googlebot\nDisallow: /g\nUser-agent: *\nDisallow: /admin\nSitemap: https://old.fr/s.xml");
  assert.deepEqual(r, { sitemaps: ["https://old.fr/s.xml"], disallow: ["/admin"] });
  assert.deepEqual(parseSitemap("<sitemapindex><sitemap><loc>https://o/a.xml</loc></sitemap></sitemapindex>"), {
    isIndex: true, locs: ["https://o/a.xml"],
  });
});

test("cdx query uses prefix match and the documented filters", () => {
  assert.match(cdxUrl("old.fr"), /url=old\.fr\/\*&output=json&fl=original,statuscode,mimetype&collapse=urlkey&filter=statuscode:200&filter=mimetype:text\/html/);
});

test("parseRedirects: default 302, splat and placeholder detection", () => {
  const rules = parseRedirects("# c\n/old /new 301\n/blog/* /news/:splat 301\n/p/:id /produits/:id\n");
  assert.equal(rules.length, 3);
  assert.equal(rules[2].status, 302);
  assert.deepEqual(rules.map((r) => r.dynamic), [false, true, true]);
  assert.equal(matchRule(rules[1], "/blog/a/b"), "/news/a/b");
  assert.equal(matchRule(rules[2], "/p/42"), "/produits/42");
  assert.equal(matchRule(rules[2], "/p/42/x"), null);
  assert.equal(matchRule(rules[0], "/old?x=1"), "/new");
});

test("verify finds orphans, temporary, chained and missing-target redirects", () => {
  const dist = mkdtempSync(join(tmpdir(), "dist-"));
  for (const f of ["index.html", "contact/index.html", "news/a.html"]) {
    mkdirSync(join(dist, f, ".."), { recursive: true });
    writeFileSync(join(dist, f), "<html></html>");
  }
  const rules = parseRedirects("/blog/* /news/:splat 301\n/tmp /contact/\n/a /b 301\n/b /contact/ 301\n/gone /nowhere 301\n");
  const { problems, plan } = verify({ paths: ["/", "/contact/", "/blog/a", "/tmp", "/a", "/gone", "/lost"], rules, dist });
  assert.equal(problems.length, 4, problems.join("\n"));
  assert.ok(problems.some((p) => p.startsWith("/lost") && p.includes("orpheline")));
  assert.ok(problems.some((p) => p.startsWith("/tmp") && p.includes("302")));
  assert.ok(problems.some((p) => p.startsWith("/a ") && p.includes("chaîne")));
  assert.ok(problems.some((p) => p.startsWith("/gone") && p.includes("n'existe pas")));
  assert.deepEqual(plan.find((p) => p.path === "/blog/a"), { path: "/blog/a", expect: 301, location: "/news/a" });
});

test("verify enforces Cloudflare limits", () => {
  const rules = parseRedirects(Array.from({ length: 101 }, (_, i) => `/d${i}/* /x/:splat 301`).join("\n"));
  assert.equal(verify({ paths: [], rules, dist: tmpdir() }).limitErrors.length, 1);
});

test("inventory merges robots sitemaps, crawl and CSV round-trip (local server)", async () => {
  const pages = {
    "/robots.txt": ["text/plain", "User-agent: *\nDisallow: /private\nSitemap: /sitemap-index.xml"],
    "/sitemap-index.xml": ["application/xml", "<sitemapindex><sitemap><loc>BASE/s1.xml</loc></sitemap></sitemapindex>"],
    "/s1.xml": ["application/xml", "<urlset><url><loc>BASE/from-sitemap</loc></url></urlset>"],
    "/": ["text/html", '<a href="/a/?b=1&amp;a=2#top">a</a><a href="/private/x">p</a><a href="https://elsewhere.fr/">e</a>'],
    "/a/": ["text/html", "<a href='/'>home</a>"],
  };
  const server = createServer((req, res) => {
    const page = pages[req.url.split("?")[0]];
    if (!page) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": page[0] }).end(req.method === "HEAD" ? undefined : page[1].replaceAll("BASE", base));
  });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const rows = await inventory({ origin: base, wayback: false, gsc: "URL,Raison\nhttps://x/ignored\n" + base + "/from-gsc\n" });
    const byPath = Object.fromEntries(rows.map((r) => [r.path, r]));
    assert.deepEqual(Object.keys(byPath).sort(), ["/", "/a/?a=2&b=1", "/from-gsc", "/from-sitemap"]);
    assert.equal(byPath["/from-sitemap"].sources, "sitemap");
    assert.equal(byPath["/from-sitemap"].status_now, 404);
    assert.equal(byPath["/"].status_now, 200);
    assert.deepEqual(readCsvPaths(toCsv(rows)).sort(), Object.keys(byPath).sort());
  } finally {
    server.close();
  }
});
