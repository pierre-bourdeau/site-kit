import { readFileSync, existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { findExternal } from "../external.js";

export async function run(args) {
  const { values } = parseArgs({
    args,
    options: { dist: { type: "string", default: "dist" }, config: { type: "string", default: "site.config.json" } },
  });
  const config = existsSync(values.config) ? JSON.parse(readFileSync(values.config, "utf8")) : {};
  // The site itself and its own media subdomain (R2, Q36) are first party.
  const allowed = [config.url, config.media?.origin].filter(Boolean);
  const found = findExternal(values.dist, { allowed, afterConsent: config.externalAfterConsent ?? [] });
  if (!found.length) {
    console.log("Aucune requête tierce dans le site construit.");
    return 0;
  }
  console.error(`${found.length} requête(s) tierce(s) : interdit sans consentement (règle RGPD du Template).`);
  for (const f of found) console.error(`  ✗ ${f.file} — ${f.context} — ${f.url}`);
  return 1;
}
