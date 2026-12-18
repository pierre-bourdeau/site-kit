import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { inventory, toCsv, readCsvPaths, parseRedirects, verify, verifyLive } from "../migrate.js";

export async function run([sub, ...args]) {
  if (sub === "inventory") {
    const { values } = parseArgs({
      args,
      options: {
        old: { type: "string" },
        out: { type: "string", default: "migration/old-urls.csv" },
        gsc: { type: "string" },
        "max-pages": { type: "string", default: "2000" },
      },
    });
    if (!values.old) {
      console.error("Usage : site-tooling migrate inventory --old https://ancien-site.fr [--out fichier.csv] [--gsc export.csv]");
      return 2;
    }
    const rows = await inventory({
      origin: values.old,
      maxPages: Number(values["max-pages"]),
      gsc: values.gsc ? readFileSync(values.gsc, "utf8") : undefined,
      log: (m) => console.log(m),
    });
    mkdirSync(dirname(values.out), { recursive: true });
    writeFileSync(values.out, toCsv(rows));
    console.log(`${rows.length} anciennes URL écrites dans ${values.out}.`);
    return 0;
  }

  if (sub === "verify") {
    const { values } = parseArgs({
      args,
      options: {
        csv: { type: "string", default: "migration/old-urls.csv" },
        redirects: { type: "string", default: "public/_redirects" },
        dist: { type: "string", default: "dist" },
        base: { type: "string" },
      },
    });
    const paths = readCsvPaths(readFileSync(values.csv, "utf8"));
    const rules = existsSync(values.redirects) ? parseRedirects(readFileSync(values.redirects, "utf8")) : [];
    const { problems, limitErrors, plan } = verify({ paths, rules, dist: values.dist });
    if (values.base) problems.push(...(await verifyLive(values.base, plan)));
    const all = [...limitErrors, ...problems];
    if (all.length) {
      console.error(`${all.length} problème(s) de migration sur ${paths.length} anciennes URL :`);
      for (const p of all) console.error(`  ✗ ${p}`);
      return 1;
    }
    console.log(`Migration OK : ${paths.length} anciennes URL couvertes.`);
    return 0;
  }

  console.error("Usage : site-tooling migrate <inventory|verify> [options]");
  return 2;
}
