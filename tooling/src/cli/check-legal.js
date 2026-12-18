import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { checkLegal, checkRgaa } from "../legal.js";

export async function run([file = "site.config.json"]) {
  const config = JSON.parse(readFileSync(file, "utf8"));
  if (config.template) {
    console.warn("site.config.json : Template, contrôle des informations légales ignoré. Passe « template » à false pour un Site client.");
    return 0;
  }
  const errors = checkLegal(config);
  const auditFile = "accessibility/rgaa-audit.json";
  if (existsSync(auditFile)) errors.push(...checkRgaa(JSON.parse(readFileSync(auditFile, "utf8"))));
  else errors.push(`${auditFile} manquant.`);
  if (!errors.length) return 0;
  console.error(`site.config.json incomplet (${errors.length}) :`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  return 1;
}
