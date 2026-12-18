// Q25/Q45: zero third-party request. Scans the built site for anything that would make the
// browser load a resource from another origin. Plain links (<a href>) are navigation, not requests.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname, relative } from "node:path";

const URL_RE = /(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?[^\s"'`)<>]*/gi;
// Links that do not load anything: navigation and metadata read by crawlers, not by the browser.
const NON_LOADING_LINK = /\brel=["']?(?:canonical|alternate|me|author|license|sitemap)\b/i;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* files(full);
    else yield full;
  }
}

const origin = (u) => {
  try {
    return new URL(u.startsWith("//") ? `https:${u}` : u).origin;
  } catch {
    return null;
  }
};

/** Returns [{ file, url, context }] for every external resource load in dist. */
export function findExternal(dist, { allowed = [], afterConsent = [] } = {}) {
  const ok = new Set([...allowed, ...afterConsent].map(origin).filter(Boolean));
  const found = [];
  const report = (file, url, context) => {
    const o = origin(url);
    if (o && !ok.has(o)) found.push({ file: relative(dist, file), url, context });
  };

  for (const file of files(dist)) {
    const ext = extname(file);
    if (![".html", ".css", ".js", ".mjs", ".svg", ".webmanifest"].includes(ext)) continue;
    const text = readFileSync(file, "utf8");
    if (ext === ".html" || ext === ".svg") {
      for (const tag of text.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)) {
        const [, name, attrs] = tag;
        if (name.toLowerCase() === "a") continue;
        if (name.toLowerCase() === "link" && NON_LOADING_LINK.test(attrs)) continue;
        if (name.toLowerCase() === "meta") continue; // og:image, twitter: read by other sites, not loaded here.
        for (const attr of attrs.matchAll(/\b(src|srcset|href|poster|data|action|formaction|xlink:href|imagesrcset)\s*=\s*["']([^"']+)["']/gi))
          for (const url of attr[2].match(URL_RE) ?? []) report(file, url, `<${name} ${attr[1]}>`);
        for (const url of (attrs.match(/style\s*=\s*["'][^"']*["']/i)?.[0] ?? "").match(URL_RE) ?? []) report(file, url, "style");
      }
      for (const block of text.matchAll(/<(script|style)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
        if (/application\/ld\+json/i.test(block[0])) continue; // JSON-LD is data for crawlers.
        for (const url of block[2].match(URL_RE) ?? []) report(file, url, `<${block[1]}> inline`);
      }
    } else {
      for (const url of text.match(URL_RE) ?? []) {
        if (/^https?:\/\/(www\.)?w3\.org\//.test(url)) continue; // XML namespaces, never fetched.
        report(file, url, ext);
      }
    }
  }
  return found;
}
