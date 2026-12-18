// Refonte : inventaire des anciennes URL et vérification qu'aucune n'est perdue.
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

export const USER_AGENT = "site-tooling-migrate";
// https://developers.cloudflare.com/workers/static-assets/redirects/
export const LIMITS = { static: 2000, dynamic: 100 };
const PERMANENT = [301, 308];

/** Path + sorted query of a same-origin URL, or null. Fragments dropped, trailing slash kept. */
export function normalizePath(href, origin) {
  let url;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.origin !== new URL(origin).origin || !/^https?:$/.test(url.protocol)) return null;
  url.searchParams.sort();
  return url.pathname + url.search;
}

export function parseRobots(text) {
  const sitemaps = [];
  const disallow = [];
  let applies = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const [key, ...rest] = line.split(":");
    const value = rest.join(":").trim();
    const k = key.trim().toLowerCase();
    if (k === "sitemap") sitemaps.push(value);
    else if (k === "user-agent") applies = value === "*";
    else if (k === "disallow" && applies && value) disallow.push(value);
  }
  return { sitemaps, disallow };
}

// shortcut: Disallow treated as a plain prefix (no * or $), enough for usual robots.txt files.
export const isAllowed = (path, disallow) => !disallow.some((prefix) => path.startsWith(prefix));

export function parseSitemap(xml) {
  const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) =>
    m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"),
  );
  return { isIndex: /<sitemapindex[\s>]/.test(xml), locs };
}

const get = (url, init = {}) =>
  fetch(url, { ...init, headers: { "user-agent": USER_AGENT, ...init.headers }, signal: AbortSignal.timeout(20000) });

async function sitemapUrls(origin, robotsSitemaps) {
  const queue = [...new Set([...robotsSitemaps, "/sitemap.xml"].map((s) => new URL(s, origin).href))];
  const seen = new Set();
  const pages = [];
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    const res = await get(url).catch(() => null);
    if (!res?.ok) continue;
    const { isIndex, locs } = parseSitemap(await res.text());
    (isIndex ? queue : pages).push(...locs);
  }
  return pages;
}

async function crawl(origin, disallow, maxPages, concurrency = 4) {
  const found = new Set(["/"]);
  const queue = ["/"];
  let visited = 0;
  const worker = async () => {
    while (queue.length && visited < maxPages) {
      const path = queue.shift();
      visited++;
      const res = await get(new URL(path, origin)).catch(() => null);
      if (!res?.ok || !res.headers.get("content-type")?.includes("text/html")) continue;
      for (const m of (await res.text()).matchAll(/<a\s[^>]*href\s*=\s*["']([^"']+)["']/gi)) {
        const p = normalizePath(m[1].replace(/&amp;/g, "&"), res.url);
        if (p && !found.has(p) && isAllowed(p, disallow)) {
          found.add(p);
          queue.push(p);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return [...found];
}

// https://github.com/internetarchive/wayback/blob/master/wayback-cdx-server/README.md
export const cdxUrl = (host) =>
  `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(host)}/*&output=json&fl=original,statuscode,mimetype&collapse=urlkey&filter=statuscode:200&filter=mimetype:text/html`;

async function waybackPaths(origin) {
  const res = await get(cdxUrl(new URL(origin).host)).catch(() => null);
  if (!res?.ok) return [];
  const rows = await res.json().catch(() => []);
  // Archived URLs may be http:// or www-less: compare on path only.
  return rows.slice(1).map(([original]) => {
    try {
      const u = new URL(original);
      u.searchParams.sort();
      return u.pathname + u.search;
    } catch {
      return null;
    }
  });
}

/** First column of a Search Console Pages export. */
export function parseGscCsv(text, origin) {
  return text
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.match(/^"?([^",]+)"?/)?.[1])
    .filter(Boolean)
    .map((url) => normalizePath(url, origin));
}

export async function statusNow(origin, path) {
  const url = new URL(path, origin);
  let res = await get(url, { method: "HEAD", redirect: "manual" }).catch(() => null);
  if (!res || res.status === 405 || res.status === 501)
    res = await get(url, { redirect: "manual" }).catch(() => null);
  return res?.status ?? "erreur";
}

export async function inventory({ origin, maxPages = 2000, gsc, wayback = true, log = () => {} }) {
  const sources = new Map();
  const add = (paths, source) => {
    for (const p of paths) if (p) sources.set(p, (sources.get(p) ?? new Set()).add(source));
  };
  const robotsRes = await get(new URL("/robots.txt", origin)).catch(() => null);
  const robots = parseRobots(robotsRes?.ok ? await robotsRes.text() : "");
  add((await sitemapUrls(origin, robots.sitemaps)).map((u) => normalizePath(u, origin)), "sitemap");
  log(`sitemap : ${sources.size} URL`);
  add(await crawl(origin, robots.disallow, maxPages), "crawl");
  log(`crawl : ${sources.size} URL au total`);
  if (wayback) add(await waybackPaths(origin), "wayback");
  log(`wayback : ${sources.size} URL au total`);
  if (gsc) add(parseGscCsv(gsc, origin), "gsc");
  const rows = [];
  for (const [path, s] of [...sources].sort(([a], [b]) => a.localeCompare(b)))
    rows.push({ path, sources: [...s].join("+"), status_now: await statusNow(origin, path) });
  return rows;
}

const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export const toCsv = (rows) =>
  ["path,sources,status_now", ...rows.map((r) => [r.path, r.sources, r.status_now].map(csvCell).join(","))].join("\n") + "\n";

export function readCsvPaths(text) {
  return text
    .split(/\r?\n/)
    .slice(1)
    .map((line) => (line.startsWith('"') ? line.match(/^"((?:[^"]|"")*)"/)?.[1].replace(/""/g, '"') : line.split(",")[0]))
    .filter(Boolean);
}

/** Cloudflare / Netlify `_redirects`. Status defaults to 302, as on Cloudflare. */
export function parseRedirects(text) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((line, i) => {
      const [from, to, status] = line.split(/\s+/);
      return { line: i + 1, from, to, status: status ? Number(status) : 302, dynamic: /\*|:[A-Za-z]/.test(from) };
    });
}

export function matchRule(rule, path) {
  const names = [];
  const pattern = rule.from
    .split(/(\*|:[A-Za-z]\w*)/)
    .map((part) => {
      if (part === "*") return names.push("splat"), "(.*)";
      if (/^:[A-Za-z]/.test(part)) return names.push(part.slice(1)), "([^/]+)";
      return part.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("");
  // shortcut: matches on the path without its query string, like the redirect source in most rules.
  const m = path.split("?")[0].match(new RegExp(`^${pattern}$`));
  if (!m) return null;
  return names.reduce((to, name, i) => to.replaceAll(`:${name}`, m[i + 1]), rule.to);
}

export function existsInDist(dist, path) {
  let p;
  try {
    p = decodeURIComponent(path.split("?")[0]);
  } catch {
    return false;
  }
  const isFile = (f) => existsSync(f) && statSync(f).isFile();
  return [join(dist, p), join(dist, p, "index.html"), join(dist, `${p.replace(/\/$/, "")}.html`)].some(isFile);
}

/** Returns { problems, limitErrors, plan } where plan lists { path, expect, location }. */
export function verify({ paths, rules, dist }) {
  const problems = [];
  const plan = [];
  const statics = rules.filter((r) => !r.dynamic).length;
  const dynamics = rules.length - statics;
  const limitErrors = [];
  if (statics > LIMITS.static) limitErrors.push(`${statics} redirections statiques (limite Cloudflare ${LIMITS.static}).`);
  if (dynamics > LIMITS.dynamic) limitErrors.push(`${dynamics} redirections dynamiques (limite Cloudflare ${LIMITS.dynamic}).`);

  for (const path of paths) {
    if (existsInDist(dist, path)) {
      plan.push({ path, expect: 200 });
      continue;
    }
    const rule = rules.find((r) => matchRule(r, path) !== null);
    if (!rule) {
      problems.push(`${path} : orpheline (ni page, ni redirection).`);
      continue;
    }
    const to = matchRule(rule, path);
    if (!PERMANENT.includes(rule.status)) {
      problems.push(`${path} → ${to} : statut ${rule.status} (ligne ${rule.line}), une redirection de refonte doit être 301.`);
      continue;
    }
    if (/^https?:/.test(to)) {
      plan.push({ path, expect: rule.status, location: to });
      continue;
    }
    if (!existsInDist(dist, to)) {
      const chained = rules.some((r) => matchRule(r, to) !== null);
      problems.push(
        chained
          ? `${path} → ${to} : redirection en chaîne (ligne ${rule.line}), pointe directement vers la page finale.`
          : `${path} → ${to} : la cible n'existe pas dans le build (ligne ${rule.line}).`,
      );
      continue;
    }
    plan.push({ path, expect: rule.status, location: to });
  }
  return { problems, limitErrors, plan };
}

/** Requests the running preview for every planned path. */
export async function verifyLive(base, plan) {
  const problems = [];
  for (const { path, expect, location } of plan) {
    const res = await fetch(new URL(path, base), { redirect: "manual" }).catch(() => null);
    if (!res) problems.push(`${path} : pas de réponse de ${base}.`);
    else if (res.status !== expect) problems.push(`${path} : statut ${res.status}, attendu ${expect}.`);
    else if (location) {
      const got = new URL(res.headers.get("location") ?? "", base).href;
      if (got !== new URL(location, base).href) problems.push(`${path} : Location ${got}, attendu ${location}.`);
    }
  }
  return problems;
}
